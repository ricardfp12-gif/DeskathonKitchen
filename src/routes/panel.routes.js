const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { generarReporteOperativo } = require('../agents/opsAgent');

/**
 * Paso 5 del asistente — Operación. `/panel/:slug` es la pantalla diaria del negocio:
 * ventas de hoy contra el punto de equilibrio, accesos a Caja/Cocina/Gastos,
 * primeros pasos medidos con datos reales, alertas del Agente Ops y escandallo.
 */

const ETIQUETA_CANAL = { pos: 'Caja', store: 'Tienda en línea', whatsapp: 'WhatsApp' };
const ETIQUETA_ESTADO = {
  pending: 'En espera', preparing: 'En preparación', ready: 'Listo',
  delivered: 'Entregado', completed: 'Entregado', cancelled: 'Cancelado',
};

async function armarResumen(business) {
  const [itemsRes, expensesRes, suppliesRes, ordersTodayRes, historicoRes] = await Promise.all([
    pool.query('SELECT * FROM menu_items WHERE business_id = $1 ORDER BY category, id', [business.id]),
    pool.query('SELECT * FROM fixed_expenses WHERE business_id = $1 ORDER BY id DESC', [business.id]),
    pool.query('SELECT * FROM supply_purchases WHERE business_id = $1 ORDER BY purchased_at DESC LIMIT 20', [business.id]),
    pool.query('SELECT * FROM orders WHERE business_id = $1 AND created_at::date = CURRENT_DATE ORDER BY id DESC', [business.id]),
    pool.query(
      `SELECT channel, COUNT(*) AS n FROM orders WHERE business_id = $1 AND status != 'cancelled' GROUP BY channel`,
      [business.id]
    ),
  ]);

  const reporte = generarReporteOperativo({
    business,
    menuItems: itemsRes.rows,
    fixedExpenses: expensesRes.rows,
    supplyPurchases: suppliesRes.rows,
    ordersToday: ordersTodayRes.rows,
  });

  const porCanal = {};
  historicoRes.rows.forEach((r) => { porCanal[r.channel] = Number(r.n) || 0; });
  const totalHistorico = Object.values(porCanal).reduce((a, b) => a + b, 0);

  const primerosPasos = [
    { key: 'caja', label: 'Cobra tu primera venta en Caja', hecho: (porCanal.pos || 0) > 0, href: `/pos/${business.slug}` },
    { key: 'linea', label: 'Recibe tu primer pedido en línea', hecho: (porCanal.store || 0) + (porCanal.whatsapp || 0) > 0, href: `/montar/${business.slug}/lanzar` },
    { key: 'gasto', label: 'Registra tus gastos fijos (renta, luz, gas)', hecho: expensesRes.rows.length > 0, href: `/admin/${business.slug}#gastos` },
    { key: 'insumo', label: 'Anota tu primera compra de insumos', hecho: suppliesRes.rows.length > 0, href: `/admin/${business.slug}#insumos` },
  ];

  const pedidos = ordersTodayRes.rows.slice(0, 8).map((o) => ({
    id: o.id,
    folio: o.folio,
    cliente: o.customer_name,
    canal: ETIQUETA_CANAL[o.channel] || o.channel,
    estado: ETIQUETA_ESTADO[o.status] || o.status,
    status: o.status,
    total: Number(o.total) || 0,
    hora: o.created_at,
  }));

  return {
    menuItems: itemsRes.rows,
    reporte,
    primerosPasos,
    pedidos,
    totalHistorico,
    pendientesCocina: ordersTodayRes.rows.filter((o) => ['pending', 'preparing'].includes(o.status)).length,
  };
}

router.get('/panel/:slug', async (req, res, next) => {
  try {
    const r = await pool.query('SELECT * FROM businesses WHERE slug = $1', [req.params.slug]);
    const business = r.rows[0];
    if (!business) return res.status(404).send('Negocio no encontrado.');
    // Si el asistente quedó a medias, se retoma donde iba.
    const paso = Number(business.wizard_step) || 5;
    const rutas = { 1: 'identidad', 2: 'menu', 3: 'equipo', 4: 'lanzar' };
    if (paso < 5 && rutas[paso]) return res.redirect(`/montar/${business.slug}/${rutas[paso]}`);

    const resumen = await armarResumen(business);
    res.render('panel', {
      title: `${business.name} — Panel | FogónAI`,
      business,
      ...resumen,
      bienvenida: req.query.bienvenida === '1',
      activeNav: 'panel',
    });
  } catch (err) { next(err); }
});

router.get('/api/panel/:slug/resumen', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM businesses WHERE slug = $1', [req.params.slug]);
    if (!r.rows[0]) return res.status(404).json({ ok: false, message: 'Negocio no encontrado.' });
    const { reporte, primerosPasos, pedidos, pendientesCocina } = await armarResumen(r.rows[0]);
    res.json({ ok: true, reporte, primerosPasos, pedidos, pendientesCocina });
  } catch (err) {
    console.error('[Panel] resumen', err);
    res.status(500).json({ ok: false, message: 'No se pudo actualizar el panel.' });
  }
});

// Compatibilidad: el antiguo Centro de Mando y el paso 5 del riel apuntan al panel.
router.get('/dashboard/:slug', (req, res) => res.redirect(301, `/panel/${req.params.slug}`));
router.get('/montar/:slug/panel', (req, res) => res.redirect(`/panel/${req.params.slug}`));

router.armarResumen = armarResumen;
module.exports = router;
