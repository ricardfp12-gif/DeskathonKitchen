const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { crearCheckoutStripe } = require('../tools/stripeTool');
const { generarLinkPedidoWhatsApp } = require('../tools/whatsappTool');

function generarFolio() {
  const num = Math.floor(1000 + Math.random() * 9000);
  return `FG-${num}`;
}

// Tienda pública mobile-first
router.get('/tienda/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const bizRes = await pool.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).send('Tienda no encontrada.');
    const business = bizRes.rows[0];

    const itemsRes = await pool.query(
      'SELECT * FROM menu_items WHERE business_id = $1 ORDER BY category, id',
      [business.id]
    );

    const grouped = {};
    for (const item of itemsRes.rows) {
      const cat = item.category || 'Especialidades';
      if (!grouped[cat]) grouped[cat] = [];
      grouped[cat].push(item);
    }

    // Confirmación de pago Stripe si regresa de checkout
    let paidOrder = null;
    if (req.query.orden) {
      const ordRes = await pool.query(
        'SELECT * FROM orders WHERE id = $1 AND business_id = $2',
        [req.query.orden, business.id]
      );
      if (ordRes.rows.length > 0) {
        paidOrder = ordRes.rows[0];
        if (req.query.pago === 'ok' && paidOrder.payment_status !== 'paid') {
          await pool.query("UPDATE orders SET payment_status = 'paid' WHERE id = $1", [paidOrder.id]);
          paidOrder.payment_status = 'paid';
        }
      }
    }

    res.render('store', {
      title: `${business.name} — Pide en línea`,
      business,
      groupedMenu: grouped,
      menuItems: itemsRes.rows,
      paidOrder,
      stripeStatus: req.query.pago || '',
    });
  } catch (err) {
    next(err);
  }
});

// Crear orden desde Tienda Pública (WhatsApp o Stripe)
router.post('/api/tienda/:slug/order', async (req, res) => {
  const client = await pool.connect();
  try {
    const { slug } = req.params;
    const { customerName, customerPhone, customerAddress, orderType, paymentMethod, notes, cart } =
      req.body;

    if (!Array.isArray(cart) || cart.length === 0) {
      return res.status(400).json({ error: 'Tu carrito está vacío.' });
    }
    if (orderType !== 'pickup' && !(customerAddress || '').trim()) {
      return res.status(400).json({ error: 'Escribe tu dirección para el envío.' });
    }

    const bizRes = await client.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) {
      return res.status(404).json({ error: 'Negocio no encontrado.' });
    }
    const business = bizRes.rows[0];

    // Validar disponibilidad y precios desde DB
    const itemIds = cart.map((c) => Number(c.id));
    const dbItemsRes = await client.query(
      'SELECT * FROM menu_items WHERE business_id = $1 AND id = ANY($2::int[])',
      [business.id, itemIds]
    );
    const dbMap = new Map(dbItemsRes.rows.map((r) => [r.id, r]));

    const validatedItems = [];
    let subtotal = 0;

    for (const c of cart) {
      const dbItem = dbMap.get(Number(c.id));
      if (!dbItem) {
        return res.status(400).json({ error: 'Uno de los productos ya no existe.' });
      }
      if (!dbItem.is_available) {
        return res.status(409).json({
          error: `Lo sentimos, "${dbItem.name}" acaba de marcarse como AGOTADO.`,
        });
      }
      const qty = Math.max(1, Number(c.quantity || 1));
      const unitPrice = Number(dbItem.price_direct);
      const lineTotal = Number((unitPrice * qty).toFixed(2));
      subtotal += lineTotal;
      validatedItems.push({
        menu_item_id: dbItem.id,
        item_name: dbItem.name,
        quantity: qty,
        unit_price: unitPrice,
        line_total: lineTotal,
      });
    }

    await client.query('BEGIN');
    const folio = generarFolio();
    const channel = paymentMethod === 'stripe' ? 'store' : 'whatsapp';
    const payStatus = paymentMethod === 'stripe' ? 'pending' : 'pending';

    const orderRes = await client.query(
      `INSERT INTO orders (
        business_id, folio, customer_name, customer_phone, customer_address,
        order_type, channel, payment_method, payment_status, subtotal, total, status, notes
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'pending',$12) RETURNING *`,
      [
        business.id,
        folio,
        (customerName || 'Cliente Tienda').trim(),
        (customerPhone || '').trim(),
        (customerAddress || '').trim(),
        orderType === 'pickup' ? 'pickup' : 'delivery',
        channel,
        paymentMethod === 'stripe' ? 'stripe' : 'whatsapp',
        payStatus,
        subtotal,
        subtotal,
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

    const baseUrl = process.env.BASE_URL || `${req.protocol}://${req.get('host')}`;

    if (paymentMethod === 'stripe') {
      const checkout = await crearCheckoutStripe({
        business,
        order,
        items: validatedItems,
        successUrl: `${baseUrl}/tienda/${business.slug}?pago=ok&orden=${order.id}`,
        cancelUrl: `${baseUrl}/tienda/${business.slug}?pago=cancelado&orden=${order.id}`,
      });

      await pool.query('UPDATE orders SET stripe_session_id = $1 WHERE id = $2', [
        checkout.sessionId,
        order.id,
      ]);

      return res.json({
        ok: true,
        order,
        checkoutUrl: checkout.url,
        stripeMode: checkout.mode,
      });
    }

    const whatsappUrl = generarLinkPedidoWhatsApp({
      business,
      order,
      items: validatedItems,
    });

    return res.json({
      ok: true,
      order,
      whatsappUrl,
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[Store Order Error]', err);
    return res.status(500).json({ error: 'No se pudo procesar tu pedido.' });
  } finally {
    client.release();
  }
});

module.exports = router;
