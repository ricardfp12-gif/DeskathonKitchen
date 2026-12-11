const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { generarLinkAvisoListoWhatsApp } = require('../tools/whatsappTool');

// Vista Comandero KDS
router.get('/kds/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const bizRes = await pool.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).send('Negocio no encontrado.');
    const business = bizRes.rows[0];

    res.render('kds', {
      title: `Comandero KDS — ${business.name} | FogónAI`,
      business,
      activeNav: 'kds',
    });
  } catch (err) {
    next(err);
  }
});

// API: Listar comandas activas con sus ítems
router.get('/api/kds/:slug/orders', async (req, res) => {
  try {
    const { slug } = req.params;
    const bizRes = await pool.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).json({ error: 'Negocio no encontrado.' });
    const business = bizRes.rows[0];

    const ordersRes = await pool.query(
      `SELECT * FROM orders
       WHERE business_id = $1 AND status IN ('pending', 'preparing', 'ready')
       ORDER BY created_at ASC`,
      [business.id]
    );

    const orderIds = ordersRes.rows.map((o) => o.id);
    let itemsMap = new Map();

    if (orderIds.length > 0) {
      const itemsRes = await pool.query(
        'SELECT * FROM order_items WHERE order_id = ANY($1::int[]) ORDER BY id ASC',
        [orderIds]
      );
      for (const it of itemsRes.rows) {
        if (!itemsMap.has(it.order_id)) itemsMap.set(it.order_id, []);
        itemsMap.get(it.order_id).push(it);
      }
    }

    const enriched = ordersRes.rows.map((o) => ({
      ...o,
      items: itemsMap.get(o.id) || [],
      whatsappReadyUrl: generarLinkAvisoListoWhatsApp({ business, order: o }),
    }));

    return res.json({ ok: true, orders: enriched, serverTime: new Date().toISOString() });
  } catch (err) {
    console.error('[KDS Orders Error]', err);
    return res.status(500).json({ error: 'Error al cargar comandas.' });
  }
});

// API: Cambiar estado de una comanda
router.patch('/api/kds/:slug/orders/:orderId/status', async (req, res) => {
  try {
    const { slug, orderId } = req.params;
    const { status } = req.body;
    const allowed = ['pending', 'preparing', 'ready', 'delivered', 'cancelled'];
    if (!allowed.includes(status)) {
      return res.status(400).json({ error: 'Estado inválido.' });
    }

    const bizRes = await pool.query('SELECT id FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).json({ error: 'Negocio no encontrado.' });

    const upd = await pool.query(
      `UPDATE orders SET status = $1, updated_at = NOW()
       WHERE id = $2 AND business_id = $3 RETURNING *`,
      [status, orderId, bizRes.rows[0].id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Orden no encontrada.' });

    return res.json({ ok: true, order: upd.rows[0] });
  } catch (err) {
    console.error('[KDS Status Error]', err);
    return res.status(500).json({ error: 'No se pudo actualizar la comanda.' });
  }
});

module.exports = router;
