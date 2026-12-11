const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { ejecutarPipelineNegocio } = require('../agents/orchestrator');

function baseUrlDe(req) {
  return (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
}

// Home: Landing + Formulario de 4 campos + negocios existentes
router.get('/', async (req, res, next) => {
  try {
    const businesses = await pool.query(
      'SELECT id, slug, name, concept, city, wizard_step, created_at FROM businesses ORDER BY created_at DESC LIMIT 8'
    );
    res.render('index', {
      title: 'FogónAI — Lanza tu Dark Kitchen con Agentes Autónomos',
      businesses: businesses.rows,
    });
  } catch (err) {
    next(err);
  }
});

// Endpoint SSE: Ejecuta el pipeline de 4 agentes en tiempo real
router.get('/api/onboarding/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  const emit = (event, payload) => {
    res.write(`event: ${event}\n`);
    res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };

  try {
    const { name, concept, city, whatsapp, fixedCostsMonthly } = req.query;
    if (!name || !concept) {
      emit('error_msg', { message: 'El nombre del negocio y el concepto son obligatorios.' });
      return res.end();
    }

    const result = await ejecutarPipelineNegocio(
      { name, concept, city, whatsapp, fixedCostsMonthly, baseUrl: baseUrlDe(req) },
      emit
    );

    emit('complete', {
      slug: result.business.slug,
      dashboardUrl: `/panel/${result.business.slug}`,
      storeUrl: `/tienda/${result.business.slug}`,
      pdfUrl: result.business.menu_pdf_path,
      qrUrl: result.qrPath,
      waUrl: result.waUrl,
      posUrl: `/pos/${result.business.slug}`,
      kdsUrl: `/kds/${result.business.slug}`,
    });
    res.end();
  } catch (err) {
    console.error('[SSE Onboarding Error]', err);
    emit('error_msg', { message: err.message || 'Error al ejecutar los agentes.' });
    res.end();
  }
});

// El antiguo Centro de Mando (/dashboard/:slug) ahora redirige a /panel/:slug (panel.routes.js).

module.exports = router;
