const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { ejecutarPipelineNegocio } = require('../agents/orchestrator');
const { armarResumen } = require('./panel.routes');

/**
 * Integración Deska (Community Panel + acciones para otros agentes).
 * - GET  /deska                       panel compacto embebible (iframe)
 * - GET  /deska/manifest.json         manifiesto: panel + acciones disponibles
 * - POST /api/acciones/crear-cocina   corre los 4 agentes y devuelve todo armado
 * - GET  /api/acciones/resumen/:slug  ventas de hoy, meta y alertas del Agente Ops
 * - POST /api/acciones/agotado        marca un platillo como agotado / disponible
 * Mismas reglas que la app: cero chat, cálculos en finanzasTool, MXN.
 */

const baseUrlDe = (req) => (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');

// Permite embeber en Deska y que otros orígenes llamen las acciones.
router.use(['/deska', '/api/acciones'], (req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

router.get('/deska/manifest.json', (req, res) => {
  const base = baseUrlDe(req);
  res.json({
    name: 'FogónAI — Dark Kitchen OS',
    description: 'Monta y opera una dark kitchen en México: menú costeado, tienda con QR de WhatsApp, caja, cocina y alertas.',
    language: 'es-MX',
    currency: 'MXN',
    panel: { url: `${base}/deska`, height: 640 },
    actions: [
      {
        id: 'crear_cocina',
        title: 'Crear dark kitchen completa',
        method: 'POST',
        url: `${base}/api/acciones/crear-cocina`,
        input: {
          name: 'string (requerido) — nombre del negocio',
          concept: 'string (requerido) — qué comida vende',
          city: 'string — ciudad',
          whatsapp: 'string — 10 dígitos',
          fixedCostsMonthly: 'number — gastos fijos mensuales MXN',
        },
        output: 'urls de panel, tienda, caja, cocina, menú PDF, QR y WhatsApp + traza de herramientas ejecutadas',
      },
      {
        id: 'resumen_operativo',
        title: 'Resumen operativo del día',
        method: 'GET',
        url: `${base}/api/acciones/resumen/{slug}`,
        output: 'ventas de hoy, punto de equilibrio, pedidos pendientes y alertas del Agente Ops',
      },
      {
        id: 'marcar_agotado',
        title: 'Marcar platillo agotado o disponible',
        method: 'POST',
        url: `${base}/api/acciones/agotado`,
        input: { slug: 'string', item: 'string — nombre (o parte) del platillo', disponible: 'boolean' },
      },
    ],
  });
});

router.get('/deska', async (req, res, next) => {
  try {
    const r = await pool.query(`SELECT slug, name, city FROM businesses WHERE wizard_step >= 5
       ORDER BY (SELECT COUNT(*) FROM orders o WHERE o.business_id = businesses.id) DESC, created_at DESC LIMIT 12`);
    res.render('deska', { title: 'FogónAI · Panel Deska', businesses: r.rows });
  } catch (err) { next(err); }
});

router.post('/api/acciones/crear-cocina', async (req, res) => {
  const { name, concept, city, whatsapp, fixedCostsMonthly } = req.body || {};
  if (!name || !concept) return res.status(400).json({ ok: false, message: 'name y concept son obligatorios.' });
  const traza = [];
  try {
    const base = baseUrlDe(req);
    const result = await ejecutarPipelineNegocio(
      { name: String(name), concept: String(concept), city: city || 'Guadalajara, Jal.', whatsapp: whatsapp || '', fixedCostsMonthly, baseUrl: base },
      (evento, data) => traza.push({ evento, ...data })
    );
    const s = result.business.slug;
    res.json({
      ok: true,
      slug: s,
      urls: {
        panel: `${base}/panel/${s}`,
        tienda: result.tiendaUrl,
        caja: `${base}/pos/${s}`,
        cocina: `${base}/kds/${s}`,
        menuPdf: `${base}${result.business.menu_pdf_path}`,
        qr: `${base}${result.qrPath}`,
        whatsapp: result.waUrl,
      },
      metaDiaria: result.breakEven,
      platillos: result.menuItems.map((m) => ({ nombre: m.name, precio: Number(m.price_direct), delivery: Number(m.price_delivery), margen: Number(m.margin_pct) })),
      traza,
    });
  } catch (err) {
    console.error('[Deska] crear-cocina', err);
    res.status(500).json({ ok: false, message: 'No se pudo crear la cocina.', traza });
  }
});

router.get('/api/acciones/resumen/:slug', async (req, res) => {
  try {
    const r = await pool.query('SELECT * FROM businesses WHERE slug = $1', [req.params.slug]);
    if (!r.rows[0]) return res.status(404).json({ ok: false, message: 'Negocio no encontrado.' });
    const { reporte, pedidos, pendientesCocina } = await armarResumen(r.rows[0]);
    res.json({ ok: true, negocio: r.rows[0].name, reporte, pedidos, pendientesCocina });
  } catch (err) {
    console.error('[Deska] resumen', err);
    res.status(500).json({ ok: false, message: 'No se pudo leer el resumen.' });
  }
});

router.post('/api/acciones/agotado', async (req, res) => {
  try {
    const { slug, item, disponible } = req.body || {};
    if (!slug || !item) return res.status(400).json({ ok: false, message: 'slug e item son obligatorios.' });
    const b = (await pool.query('SELECT id FROM businesses WHERE slug = $1', [slug])).rows[0];
    if (!b) return res.status(404).json({ ok: false, message: 'Negocio no encontrado.' });
    const items = (await pool.query('SELECT id, name FROM menu_items WHERE business_id = $1', [b.id])).rows;
    const buscado = String(item).toLowerCase();
    const hit = items.find((i) => i.name.toLowerCase() === buscado) || items.find((i) => i.name.toLowerCase().includes(buscado));
    if (!hit) return res.status(404).json({ ok: false, message: `No encontré “${item}” en el menú.` });
    const valor = disponible === true || disponible === 'true';
    await pool.query('UPDATE menu_items SET is_available = $1 WHERE id = $2', [valor, hit.id]);
    res.json({ ok: true, platillo: hit.name, disponible: valor });
  } catch (err) {
    console.error('[Deska] agotado', err);
    res.status(500).json({ ok: false, message: 'No se pudo actualizar el platillo.' });
  }
});

module.exports = router;
