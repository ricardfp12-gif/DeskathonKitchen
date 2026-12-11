const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { streamTicketPDF } = require('../tools/pdfTool');
const { crearCheckoutStripe } = require('../tools/stripeTool');

const mxn = (v) => Number(v).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function generarFolioPOS() {
  return `POS-${Math.floor(1000 + Math.random() * 9000)}`;
}

// Vista Caja POS
router.get('/pos/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const bizRes = await pool.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).send('Negocio no encontrado.');
    const business = bizRes.rows[0];

    const itemsRes = await pool.query(
      'SELECT * FROM menu_items WHERE business_id = $1 ORDER BY category, id',
      [business.id]
    );

    // Corte de caja del día
    const corteRes = await pool.query(
      `SELECT
        COUNT(*)::int AS total_orders,
        COALESCE(SUM(total), 0)::numeric AS grand_total,
        COALESCE(SUM(CASE WHEN payment_method = 'cash' THEN total ELSE 0 END), 0)::numeric AS cash_total,
        COALESCE(SUM(CASE WHEN payment_method = 'transfer' THEN total ELSE 0 END), 0)::numeric AS transfer_total,
        COALESCE(SUM(CASE WHEN payment_method = 'stripe' THEN total ELSE 0 END), 0)::numeric AS stripe_total
       FROM orders
       WHERE business_id = $1 AND status != 'cancelled' AND created_at::date = CURRENT_DATE`,
      [business.id]
    );

    const recentOrdersRes = await pool.query(
      `SELECT * FROM orders WHERE business_id = $1 ORDER BY created_at DESC LIMIT 8`,
      [business.id]
    );

    res.render('pos', {
      title: `Caja POS — ${business.name} | FogónAI`,
      business,
      menuItems: itemsRes.rows,
      corte: corteRes.rows[0],
      recentOrders: recentOrdersRes.rows,
      activeNav: 'pos',
    });
  } catch (err) {
    next(err);
  }
});

// Registrar cobro en POS
router.post('/api/pos/:slug/checkout', async (req, res) => {
  const client = await pool.connect();
  try {
    const { slug } = req.params;
    const { customerName, paymentMethod, cashReceived, notes, cart } = req.body;

    if (!Array.isArray(cart) || cart.length === 0) {
      return res.status(400).json({ error: 'Agrega al menos un platillo a la cuenta.' });
    }

    const bizRes = await client.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).json({ error: 'Negocio no encontrado.' });
    const business = bizRes.rows[0];

    const itemIds = cart.map((c) => Number(c.id));
    const dbItemsRes = await client.query(
      'SELECT * FROM menu_items WHERE business_id = $1 AND id = ANY($2::int[])',
      [business.id, itemIds]
    );
    const dbMap = new Map(dbItemsRes.rows.map((r) => [r.id, r]));

    let total = 0;
    const validatedItems = [];
    for (const c of cart) {
      const dbItem = dbMap.get(Number(c.id));
      if (!dbItem) return res.status(400).json({ error: 'Producto inválido.' });
      if (!dbItem.is_available) {
        return res.status(409).json({ error: `"${dbItem.name}" está marcado como AGOTADO.` });
      }
      const qty = Math.max(1, Number(c.quantity || 1));
      const unitPrice = Number(dbItem.price_direct);
      const lineTotal = Number((unitPrice * qty).toFixed(2));
      total += lineTotal;
      validatedItems.push({
        menu_item_id: dbItem.id,
        item_name: dbItem.name,
        quantity: qty,
        unit_price: unitPrice,
        line_total: lineTotal,
      });
    }

    const method = ['cash', 'transfer', 'stripe'].includes(paymentMethod) ? paymentMethod : 'cash';
    const received = method === 'cash' ? Number(cashReceived || total) : total;
    if (method === 'cash' && received < total) {
      return res.status(400).json({ error: `Efectivo insuficiente: recibido $${mxn(received)} de $${mxn(total)} MXN.` });
    }
    const change = method === 'cash' ? Math.max(0, Number((received - total).toFixed(2))) : 0;

    await client.query('BEGIN');
    const folio = generarFolioPOS();
    const orderRes = await client.query(
      `INSERT INTO orders (
        business_id, folio, customer_name, order_type, channel,
        payment_method, payment_status, subtotal, total, cash_received, change_given, status, notes
      ) VALUES ($1,$2,$3,'counter','pos',$4,$5,$6,$7,$8,$9,'pending',$10) RETURNING *`,
      [
        business.id,
        folio,
        (customerName || 'Cliente Mostrador').trim(),
        method,
        method === 'stripe' ? 'pending' : 'paid',
        total,
        total,
        received,
        change,
        (notes || '').trim(),
      ]
    );
    const order = orderRes.rows[0];

    for (const it of validatedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, line_total)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [order.id, it.menu_item_id, it.item_name, it.quantity, it.unit_price, it.line_total]
      );
    }
    await client.query('COMMIT');

    let checkoutUrl = null;
    if (method === 'stripe') {
      const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;
      const checkout = await crearCheckoutStripe({
        business,
        order,
        items: validatedItems,
        successUrl: `${baseUrl}/pos/${business.slug}?stripe_ok=${order.folio}`,
        cancelUrl: `${baseUrl}/pos/${business.slug}?stripe_cancel=${order.folio}`,
      });
      checkoutUrl = checkout.url;
    }

    return res.json({
      ok: true,
      order,
      items: validatedItems,
      business: {
        name: business.name,
        city: business.city,
        whatsapp: business.whatsapp,
      },
      ticketPdfUrl: `/pos/${business.slug}/ticket/${order.id}.pdf`,
      checkoutUrl,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[POS Checkout Error]', err);
    return res.status(500).json({ error: 'Error al registrar el cobro.' });
  } finally {
    client.release();
  }
});

// Descargar/ver Ticket Térmico 80mm en PDF
router.get('/pos/:slug/ticket/:orderId.pdf', async (req, res, next) => {
  try {
    const { slug, orderId } = req.params;
    const bizRes = await pool.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).send('Negocio no encontrado.');
    const business = bizRes.rows[0];

    const ordRes = await pool.query(
      'SELECT * FROM orders WHERE id = $1 AND business_id = $2',
      [orderId, business.id]
    );
    if (ordRes.rows.length === 0) return res.status(404).send('Orden no encontrada.');

    const itemsRes = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [orderId]);
    streamTicketPDF(res, business, ordRes.rows[0], itemsRes.rows);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
