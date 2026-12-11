const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const { generarBorradorCarta, generarSlugUnico } = require('../agents/orchestrator');
const { costearConPrecio, calcularPuntoEquilibrio } = require('../tools/finanzasTool');
const { generarMenuPDF } = require('../tools/pdfTool');
const QRCode = require('qrcode');

/**
 * Asistente "Monta tu cocina" — pasos 1 (Identidad) y 2 (Menú).
 * Los pasos 3–5 (Equipo, Lanzamiento, Panel) se montan sobre este mismo flujo.
 */

const TIPOS_COCINA = [
  'Tacos', 'Hamburguesas', 'Pizza', 'Sushi y poke', 'Alitas y pollo',
  'Comida corrida', 'Antojitos', 'Mariscos', 'Saludable', 'Postres y café',
];

const COLORES_MARCA = ['#D94E1F', '#B91C1C', '#C2410C', '#A16207', '#15803D', '#0F766E', '#1D4ED8', '#7C3AED', '#1C1917'];

const PASOS = [
  { n: 1, key: 'identidad', label: 'Identidad', hint: 'Nombre, comida y marca' },
  { n: 2, key: 'menu', label: 'Menú', hint: 'Platillos y precios' },
  { n: 3, key: 'equipo', label: 'Equipo', hint: 'Compu e impresora' },
  { n: 4, key: 'lanzar', label: 'Lanzamiento', hint: 'Tienda, QR y WhatsApp' },
  { n: 5, key: 'panel', label: 'Operación', hint: 'Caja, cocina y gastos' },
];

function limpiarTexto(v, max = 160) {
  return String(v ?? '').trim().slice(0, max);
}

function iniciales(nombre) {
  return String(nombre || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .split(/\s+/).filter((w) => w.length > 2 || /^[A-Z]/.test(w))
    .slice(0, 2).map((w) => w[0]).join('').toUpperCase() || 'FC';
}

function validarIdentidad(body) {
  const errores = {};
  const data = {
    name: limpiarTexto(body.name, 120),
    cuisine_type: limpiarTexto(body.cuisine_type, 80),
    concept: limpiarTexto(body.concept, 400),
    city: limpiarTexto(body.city, 120) || 'Guadalajara, Jal.',
    whatsapp: String(body.whatsapp || '').replace(/\D/g, '').slice(-10),
    brand_color: /^#[0-9a-fA-F]{6}$/.test(body.brand_color || '') ? body.brand_color.toUpperCase() : '#D94E1F',
    brand_initials: limpiarTexto(body.brand_initials, 3).toUpperCase(),
    slogan: limpiarTexto(body.slogan, 200),
    fixed_costs_monthly: Math.max(0, Number(body.fixed_costs_monthly) || 0),
  };
  if (data.name.length < 2) errores.name = 'Escribe el nombre de tu cocina.';
  if (!data.cuisine_type) errores.cuisine_type = 'Elige qué tipo de comida vendes.';
  if (data.whatsapp.length !== 10) errores.whatsapp = 'El WhatsApp debe tener 10 dígitos.';
  if (!data.brand_initials) data.brand_initials = iniciales(data.name);
  if (!data.concept) data.concept = data.cuisine_type;
  return { data, errores };
}

async function cargarNegocio(slug) {
  const r = await pool.query('SELECT * FROM businesses WHERE slug = $1', [slug]);
  return r.rows[0] || null;
}

async function cargarPlatillos(businessId) {
  const r = await pool.query('SELECT * FROM menu_items WHERE business_id = $1 ORDER BY category, id', [businessId]);
  return r.rows;
}

function vistaBase(extra) {
  return { pasos: PASOS, tiposCocina: TIPOS_COCINA, coloresMarca: COLORES_MARCA, ...extra };
}

// ───────────── Paso 1: Identidad ─────────────

router.get('/montar', (req, res) => {
  res.render('montar-identidad', vistaBase({
    title: 'Monta tu cocina · Identidad | FogónAI',
    business: null,
    pasoActual: 1,
  }));
});

router.get('/montar/:slug', (req, res) => res.redirect(`/montar/${req.params.slug}/identidad`));

router.get('/montar/:slug/identidad', async (req, res, next) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.redirect('/montar');
    res.render('montar-identidad', vistaBase({
      title: `${business.name} · Identidad | FogónAI`,
      business,
      pasoActual: 1,
    }));
  } catch (err) { next(err); }
});

router.post('/api/montar/identidad', async (req, res) => {
  try {
    const { data, errores } = validarIdentidad(req.body);
    if (Object.keys(errores).length) return res.status(422).json({ ok: false, errores });

    const slug = await generarSlugUnico(data.name);
    const r = await pool.query(
      `INSERT INTO businesses (slug, name, concept, slogan, city, whatsapp, fixed_costs_monthly,
         cuisine_type, brand_color, brand_initials, wizard_step)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,2) RETURNING slug`,
      [slug, data.name, data.concept, data.slogan, data.city, data.whatsapp, data.fixed_costs_monthly,
        data.cuisine_type, data.brand_color, data.brand_initials]
    );
    res.json({ ok: true, slug: r.rows[0].slug, next: `/montar/${r.rows[0].slug}/menu` });
  } catch (err) {
    console.error('[Montar] identidad', err);
    res.status(500).json({ ok: false, message: 'No pudimos guardar tu cocina. Intenta de nuevo.' });
  }
});

router.put('/api/montar/:slug/identidad', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const body = { ...req.body };
    if (body.fixed_costs_monthly === undefined) body.fixed_costs_monthly = business.fixed_costs_monthly;
    const { data, errores } = validarIdentidad(body);
    if (Object.keys(errores).length) return res.status(422).json({ ok: false, errores });

    await pool.query(
      `UPDATE businesses SET name=$1, concept=$2, slogan=$3, city=$4, whatsapp=$5, fixed_costs_monthly=$6,
         cuisine_type=$7, brand_color=$8, brand_initials=$9, wizard_step=$10 WHERE id=$11`,
      [data.name, data.concept, data.slogan, data.city, data.whatsapp, data.fixed_costs_monthly,
        data.cuisine_type, data.brand_color, data.brand_initials, Math.max(2, Number(business.wizard_step) || 1), business.id]
    );
    res.json({ ok: true, slug: business.slug, next: `/montar/${business.slug}/menu` });
  } catch (err) {
    console.error('[Montar] identidad PUT', err);
    res.status(500).json({ ok: false, message: 'No pudimos guardar los cambios.' });
  }
});

// ───────────── Paso 2: Menú ─────────────

router.get('/montar/:slug/menu', async (req, res, next) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.redirect('/montar');
    const menuItems = await cargarPlatillos(business.id);
    res.render('montar-menu', vistaBase({
      title: `${business.name} · Menú | FogónAI`,
      business,
      menuItems,
      pasoActual: 2,
    }));
  } catch (err) { next(err); }
});

// SSE: los agentes arman el borrador de la carta
router.get('/api/montar/:slug/menu/borrador', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  const emit = (event, payload) => res.write(`event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`);

  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) {
      emit('error_msg', { message: 'Cocina no encontrada.' });
      return res.end();
    }
    const { menuItems, breakEven } = await generarBorradorCarta(business, emit, {
      reemplazar: req.query.reemplazar === '1',
    });
    emit('complete', { menuItems, breakEven });
  } catch (err) {
    console.error('[Montar] borrador', err);
    emit('error_msg', { message: err.message || 'Los agentes no pudieron armar el borrador.' });
  }
  res.end();
});

// Costeo en vivo (determinista, finanzasTool) para la vista previa del editor
router.post('/api/montar/costeo', (req, res) => {
  res.json(costearConPrecio({
    ingredientCost: req.body.ingredient_cost,
    packagingCost: req.body.packaging_cost,
    priceDirect: req.body.price_direct,
  }));
});

function datosPlatillo(body) {
  const name = limpiarTexto(body.name, 160);
  if (name.length < 2) return { error: 'El platillo necesita un nombre.' };
  const costeo = costearConPrecio({
    ingredientCost: body.ingredient_cost,
    packagingCost: body.packaging_cost ?? 8,
    priceDirect: body.price_direct,
  });
  return {
    name,
    category: limpiarTexto(body.category, 80) || 'Especialidades',
    description: limpiarTexto(body.description, 300),
    costeo,
  };
}

router.post('/api/montar/:slug/items', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const d = datosPlatillo(req.body);
    if (d.error) return res.status(422).json({ ok: false, message: d.error });
    const c = d.costeo;
    const r = await pool.query(
      `INSERT INTO menu_items (business_id, name, category, description, ingredients_json,
         ingredient_cost, packaging_cost, waste_cost, total_cost, price_direct, price_delivery, margin_pct, net_profit, is_available)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE) RETURNING *`,
      [business.id, d.name, d.category, d.description,
        JSON.stringify([{ name: 'Insumos capturados por el cocinero', cost: c.ingredientCost }]),
        c.ingredientCost, c.packagingCost, c.wasteCost, c.totalCost, c.priceDirect, c.priceDelivery, c.marginPct, c.netProfit]
    );
    res.json({ ok: true, item: r.rows[0] });
  } catch (err) {
    console.error('[Montar] crear platillo', err);
    res.status(500).json({ ok: false, message: 'No se pudo guardar el platillo.' });
  }
});

router.put('/api/montar/:slug/items/:itemId', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const actual = (await pool.query('SELECT * FROM menu_items WHERE id = $1 AND business_id = $2',
      [Number(req.params.itemId), business.id])).rows[0];
    if (!actual) return res.status(404).json({ ok: false, message: 'Platillo no encontrado.' });

    const d = datosPlatillo(req.body);
    if (d.error) return res.status(422).json({ ok: false, message: d.error });
    const c = d.costeo;
    // Si el costo de insumos cambió a mano, el desglose del agente deja de aplicar
    const ingredientes = Number(actual.ingredient_cost) === c.ingredientCost
      ? (typeof actual.ingredients_json === 'string' ? actual.ingredients_json : JSON.stringify(actual.ingredients_json || []))
      : JSON.stringify([{ name: 'Insumos capturados por el cocinero', cost: c.ingredientCost }]);

    const r = await pool.query(
      `UPDATE menu_items SET name=$1, category=$2, description=$3, ingredients_json=$4, ingredient_cost=$5,
         packaging_cost=$6, waste_cost=$7, total_cost=$8, price_direct=$9, price_delivery=$10, margin_pct=$11, net_profit=$12
       WHERE id=$13 RETURNING *`,
      [d.name, d.category, d.description, ingredientes, c.ingredientCost, c.packagingCost, c.wasteCost,
        c.totalCost, c.priceDirect, c.priceDelivery, c.marginPct, c.netProfit, actual.id]
    );
    res.json({ ok: true, item: r.rows[0] });
  } catch (err) {
    console.error('[Montar] editar platillo', err);
    res.status(500).json({ ok: false, message: 'No se pudo actualizar el platillo.' });
  }
});

router.delete('/api/montar/:slug/items/:itemId', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const r = await pool.query('DELETE FROM menu_items WHERE id = $1 AND business_id = $2',
      [Number(req.params.itemId), business.id]);
    res.json({ ok: r.rowCount > 0 });
  } catch (err) {
    console.error('[Montar] borrar platillo', err);
    res.status(500).json({ ok: false, message: 'No se pudo borrar el platillo.' });
  }
});

// Confirmar menú: regenera el PDF con la carta final y avanza al paso 3
router.post('/api/montar/:slug/menu/confirmar', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const items = await cargarPlatillos(business.id);
    if (items.length < 1) return res.status(422).json({ ok: false, message: 'Agrega al menos un platillo.' });

    const pdfPath = await generarMenuPDF(business, items);
    await pool.query('UPDATE businesses SET menu_pdf_path = $1, wizard_step = $2 WHERE id = $3',
      [pdfPath, Math.max(3, Number(business.wizard_step) || 1), business.id]);
    const breakEven = calcularPuntoEquilibrio(business.fixed_costs_monthly, items);
    res.json({ ok: true, pdfUrl: pdfPath, breakEven, next: `/montar/${business.slug}/equipo` });
  } catch (err) {
    console.error('[Montar] confirmar menú', err);
    res.status(500).json({ ok: false, message: 'No se pudo generar tu menú PDF.' });
  }
});

// ───────────── Paso 3: Equipo ─────────────

const EQUIPO = [
  { key: 'compu', label: 'Computadora o laptop', detalle: 'Cualquier equipo con Chrome o Edge actualizado. Será tu caja y tu comandero.', requerido: true },
  { key: 'internet', label: 'Internet estable', detalle: 'Wi-Fi o datos. Los pedidos de la tienda llegan en tiempo real.', requerido: true },
  { key: 'celular', label: 'Celular con WhatsApp', detalle: 'Con el número que registraste, para recibir y confirmar pedidos.', requerido: true },
  { key: 'impresora', label: 'Impresora térmica de tickets', detalle: 'USB o Bluetooth, compatible con ESC/POS, de 58 u 80 mm.', requerido: false },
  { key: 'papel', label: 'Rollos de papel térmico', detalle: 'Del mismo ancho que tu impresora. Ten al menos 2 de repuesto.', requerido: false },
];

function leerEquipo(business) {
  let e = business.equipment_json;
  if (typeof e === 'string') {
    try { e = JSON.parse(e || '{}'); } catch { e = {}; }
  }
  e = e && typeof e === 'object' ? e : {};
  return {
    items: e.items && typeof e.items === 'object' ? e.items : {},
    ancho: e.ancho === 58 ? 58 : 80,
    sinImpresora: !!e.sinImpresora,
    prueba: e.prueba || null,
  };
}

async function guardarEquipo(businessId, equipo) {
  await pool.query('UPDATE businesses SET equipment_json = $1 WHERE id = $2', [JSON.stringify(equipo), businessId]);
}

function faltantesEquipo(equipo) {
  const faltan = EQUIPO.filter((it) => it.requerido && !equipo.items[it.key]).map((it) => it.label);
  if (!equipo.sinImpresora && !(equipo.prueba && equipo.prueba.ok)) faltan.push('Ticket de prueba impreso');
  return faltan;
}

router.get('/montar/:slug/equipo', async (req, res, next) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.redirect('/montar');
    if (Number(business.wizard_step) < 3) return res.redirect(`/montar/${business.slug}/menu`);
    const menuItems = await cargarPlatillos(business.id);
    res.render('montar-equipo', vistaBase({
      title: `${business.name} · Equipo | FogónAI`,
      business,
      pasoActual: 3,
      equipoLista: EQUIPO,
      equipo: leerEquipo(business),
      muestra: menuItems.filter((i) => i.is_available !== false).slice(0, 3),
    }));
  } catch (err) { next(err); }
});

router.put('/api/montar/:slug/equipo', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const equipo = leerEquipo(business);
    const items = {};
    EQUIPO.forEach((it) => { items[it.key] = !!(req.body.items && req.body.items[it.key]); });
    equipo.items = items;
    equipo.ancho = Number(req.body.ancho) === 58 ? 58 : 80;
    equipo.sinImpresora = !!req.body.sinImpresora;
    await guardarEquipo(business.id, equipo);
    res.json({ ok: true, equipo, faltan: faltantesEquipo(equipo) });
  } catch (err) {
    console.error('[Montar] equipo', err);
    res.status(500).json({ ok: false, message: 'No se pudo guardar tu checklist.' });
  }
});

router.post('/api/montar/:slug/equipo/prueba', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const equipo = leerEquipo(business);
    const modo = ['escpos_serial', 'print_80mm', 'print_58mm'].includes(req.body.modo) ? req.body.modo : 'print_80mm';
    equipo.prueba = { ok: !!req.body.ok, modo, ancho: equipo.ancho, fecha: new Date().toISOString() };
    if (equipo.prueba.ok) {
      equipo.sinImpresora = false;
      equipo.items.impresora = true;
      equipo.items.papel = true;
    }
    await guardarEquipo(business.id, equipo);
    res.json({ ok: true, equipo, faltan: faltantesEquipo(equipo) });
  } catch (err) {
    console.error('[Montar] prueba impresión', err);
    res.status(500).json({ ok: false, message: 'No se pudo registrar la prueba.' });
  }
});

router.post('/api/montar/:slug/equipo/confirmar', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const faltan = faltantesEquipo(leerEquipo(business));
    if (faltan.length) return res.status(422).json({ ok: false, faltan, message: `Falta: ${faltan.join(', ')}.` });
    await pool.query('UPDATE businesses SET wizard_step = $1 WHERE id = $2',
      [Math.max(4, Number(business.wizard_step) || 1), business.id]);
    res.json({ ok: true, next: `/montar/${business.slug}/lanzar` });
  } catch (err) {
    console.error('[Montar] confirmar equipo', err);
    res.status(500).json({ ok: false, message: 'No se pudo continuar.' });
  }
});

// ───────────── Paso 4: Lanzamiento ─────────────

function urlPublica(req, path) {
  const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  return `${base}${path}`;
}

function colorQR(business) {
  return /^#[0-9a-fA-F]{6}$/.test(business.brand_color || '') ? business.brand_color : '#1C1917';
}

function mensajeCompartir(business, url) {
  const lineas = [
    `🔥 ¡Ya abrimos *${business.name}*!`,
    business.slogan || business.concept || '',
    '',
    `Pide directo aquí, sin comisiones de apps: ${url}`,
    business.city ? `📍 ${business.city}` : '',
  ].filter((l, i, a) => l !== '' || (i > 0 && a[i - 1] !== ''));
  return lineas.join('\n').trim();
}

router.get('/montar/:slug/lanzar', async (req, res, next) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.redirect('/montar');
    if (Number(business.wizard_step) < 4) return res.redirect(`/montar/${business.slug}/equipo`);
    const items = await cargarPlatillos(business.id);
    if (!business.menu_pdf_path && items.length) {
      business.menu_pdf_path = await generarMenuPDF(business, items);
      await pool.query('UPDATE businesses SET menu_pdf_path = $1 WHERE id = $2', [business.menu_pdf_path, business.id]);
    }
    const tiendaUrl = urlPublica(req, `/tienda/${business.slug}`);
    const qrSvg = await QRCode.toString(tiendaUrl, {
      type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: colorQR(business), light: '#FFFFFF' },
    });
    const texto = mensajeCompartir(business, tiendaUrl);
    res.render('montar-lanzar', vistaBase({
      title: `${business.name} · Lanzamiento | FogónAI`,
      business,
      pasoActual: 4,
      tiendaUrl,
      qrSvg,
      mensaje: texto,
      waUrl: `https://wa.me/?text=${encodeURIComponent(texto)}`,
      disponibles: items.filter((i) => i.is_available !== false && i.is_available !== 0).length,
    }));
  } catch (err) { next(err); }
});

router.get('/api/montar/:slug/qr.:formato(png|svg)', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    const url = urlPublica(req, `/tienda/${business.slug}`);
    const opciones = { margin: 2, errorCorrectionLevel: 'M', color: { dark: colorQR(business), light: '#FFFFFF' } };
    const archivo = `qr-${business.slug}.${req.params.formato}`;
    const descargar = req.query.descargar !== '0';
    if (descargar) res.setHeader('Content-Disposition', `attachment; filename="${archivo}"`);
    if (req.params.formato === 'svg') {
      res.type('image/svg+xml').send(await QRCode.toString(url, { ...opciones, type: 'svg' }));
    } else {
      res.type('image/png').send(await QRCode.toBuffer(url, { ...opciones, type: 'png', width: 1024 }));
    }
  } catch (err) {
    console.error('[Montar] QR', err);
    res.status(500).json({ ok: false, message: 'No se pudo generar el QR.' });
  }
});

router.post('/api/montar/:slug/lanzar/confirmar', async (req, res) => {
  try {
    const business = await cargarNegocio(req.params.slug);
    if (!business) return res.status(404).json({ ok: false, message: 'Cocina no encontrada.' });
    if (Number(business.wizard_step) < 4) return res.status(422).json({ ok: false, message: 'Primero termina el paso de equipo.' });
    const items = await cargarPlatillos(business.id);
    if (!items.length) return res.status(422).json({ ok: false, message: 'Tu tienda no tiene platillos. Regresa al menú.' });
    await pool.query('UPDATE businesses SET wizard_step = $1 WHERE id = $2',
      [Math.max(5, Number(business.wizard_step) || 1), business.id]);
    res.json({ ok: true, next: `/panel/${business.slug}?bienvenida=1` });
  } catch (err) {
    console.error('[Montar] confirmar lanzamiento', err);
    res.status(500).json({ ok: false, message: 'No se pudo continuar.' });
  }
});

module.exports = router;
