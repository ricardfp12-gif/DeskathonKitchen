const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { generarReporteOperativo } = require('../agents/opsAgent');

// Panel Administrativo: Agotados, Gastos Fijos, Compras de Insumos y Agente Ops
router.get('/admin/:slug', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const bizRes = await pool.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).send('Negocio no encontrado.');
    const business = bizRes.rows[0];

    const [itemsRes, expensesRes, suppliesRes, ordersTodayRes] = await Promise.all([
      pool.query('SELECT * FROM menu_items WHERE business_id = $1 ORDER BY category, id', [
        business.id,
      ]),
      pool.query('SELECT * FROM fixed_expenses WHERE business_id = $1 ORDER BY id DESC', [
        business.id,
      ]),
      pool.query(
        'SELECT * FROM supply_purchases WHERE business_id = $1 ORDER BY purchased_at DESC LIMIT 20',
        [business.id]
      ),
      pool.query(
        `SELECT * FROM orders WHERE business_id = $1 AND created_at::date = CURRENT_DATE`,
        [business.id]
      ),
    ]);

    const opsReport = generarReporteOperativo({
      business,
      menuItems: itemsRes.rows,
      fixedExpenses: expensesRes.rows,
      supplyPurchases: suppliesRes.rows,
      ordersToday: ordersTodayRes.rows,
    });

    res.render('admin', {
      title: `Administración — ${business.name} | FogónAI`,
      business,
      menuItems: itemsRes.rows,
      fixedExpenses: expensesRes.rows,
      supplyPurchases: suppliesRes.rows,
      opsReport,
      activeNav: 'admin',
    });
  } catch (err) {
    next(err);
  }
});

// Switch rápido de Agotado / Disponible
router.patch('/api/admin/:slug/items/:itemId/toggle', async (req, res) => {
  try {
    const { slug, itemId } = req.params;
    const bizRes = await pool.query('SELECT id FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).json({ error: 'Negocio no encontrado.' });

    const upd = await pool.query(
      `UPDATE menu_items SET is_available = NOT is_available
       WHERE id = $1 AND business_id = $2 RETURNING id, name, is_available`,
      [itemId, bizRes.rows[0].id]
    );
    if (upd.rows.length === 0) return res.status(404).json({ error: 'Platillo no encontrado.' });

    return res.json({ ok: true, item: upd.rows[0] });
  } catch (err) {
    console.error('[Toggle Item Error]', err);
    return res.status(500).json({ error: 'Error al cambiar disponibilidad.' });
  }
});

// Agregar gasto fijo mensual
router.post('/admin/:slug/expenses', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const { concept, category, amount_monthly } = req.body;
    const bizRes = await pool.query('SELECT id FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).send('Negocio no encontrado.');

    await pool.query(
      `INSERT INTO fixed_expenses (business_id, concept, category, amount_monthly)
       VALUES ($1,$2,$3,$4)`,
      [bizRes.rows[0].id, concept.trim(), category || 'Operación', Number(amount_monthly || 0)]
    );

    // Sincronizar suma de gastos fijos en businesses
    await pool.query(
      `UPDATE businesses
       SET fixed_costs_monthly = (SELECT COALESCE(SUM(amount_monthly), 0) FROM fixed_expenses WHERE business_id = $1)
       WHERE id = $1`,
      [bizRes.rows[0].id]
    );

    res.redirect(`/admin/${slug}`);
  } catch (err) {
    next(err);
  }
});

// Registrar compra de insumo
router.post('/admin/:slug/supplies', async (req, res, next) => {
  try {
    const { slug } = req.params;
    const { supplier, item_name, quantity_label, amount } = req.body;
    const bizRes = await pool.query('SELECT id FROM businesses WHERE slug = $1', [slug]);
    if (bizRes.rows.length === 0) return res.status(404).send('Negocio no encontrado.');

    await pool.query(
      `INSERT INTO supply_purchases (business_id, supplier, item_name, quantity_label, amount)
       VALUES ($1,$2,$3,$4,$5)`,
      [
        bizRes.rows[0].id,
        (supplier || 'Proveedor local').trim(),
        item_name.trim(),
        (quantity_label || '1 unidad').trim(),
        Number(amount || 0),
      ]
    );

    res.redirect(`/admin/${slug}`);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
