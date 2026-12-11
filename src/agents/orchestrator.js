const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const { limpiarTelefonoMX } = require('../tools/whatsappTool');
const { GoogleGenAI } = require('@google/genai');
const { pool } = require('../config/db');
const { calcularCosteoPlatillo, calcularPuntoEquilibrio } = require('../tools/finanzasTool');
const { generarMenuPDF } = require('../tools/pdfTool');

function slugify(text) {
  return String(text || 'mi-cocina')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 50);
}

async function generarSlugUnico(name) {
  const base = slugify(name) || 'cocina';
  const res = await pool.query('SELECT slug FROM businesses WHERE slug = $1', [base]);
  if (res.rows.length === 0) return base;
  return `${base}-${Math.floor(100 + Math.random() * 900)}`;
}

/**
 * Fallback estructurado inteligente si falta GEMINI_API_KEY o falla la red.
 */
function generarPropuestaFallback(name, concept) {
  const c = String(concept || '').toLowerCase();

  if (c.includes('taco') || c.includes('asada') || c.includes('birria') || c.includes('pastor')) {
    return {
      slogan: 'Sabor de comal y fuego lento directo a tu mesa.',
      description: `Cocina mexicana especializada en ${concept}. Preparado al momento con tortillas recién calientes y salsas de la casa.`,
      prep_time_avg: 12,
      items: [
        {
          name: 'Orden de 4 Tacos Especiales',
          category: 'Tacos',
          description: 'Cuatro tacos bien servidos en tortilla de maíz, cebolla, cilantro, limones y salsas de la casa.',
          ingredients: [
            { name: 'Proteína preparada (220g)', cost: 34 },
            { name: 'Tortillas de maíz (8 pzas)', cost: 6 },
            { name: 'Salsas, cilantro, cebolla y limón', cost: 7 },
          ],
          packagingCost: 8,
        },
        {
          name: 'Gringa / Quesadilla Gigante',
          category: 'Especialidades',
          description: 'Tortilla de harina grande dorada a la plancha con queso fundido y carne al gusto.',
          ingredients: [
            { name: 'Proteína (160g)', cost: 26 },
            { name: 'Queso chihuahua/asada (90g)', cost: 14 },
            { name: 'Tortilla harina gigante y salsa', cost: 8 },
          ],
          packagingCost: 9,
        },
        {
          name: 'Volcán Dorado con Queso',
          category: 'Tacos',
          description: 'Tostada crujiente al carbón cubierta con costra de queso, carne jugosa y guacamole.',
          ingredients: [
            { name: 'Proteína (100g)', cost: 16 },
            { name: 'Queso y guacamole', cost: 11 },
            { name: 'Tostada artesanal', cost: 4 },
          ],
          packagingCost: 7,
        },
        {
          name: 'Consomé / Frijoles Charros',
          category: 'Acompañamientos',
          description: 'Receta casera bien caliente con tocino, chorizo y chiles toreados.',
          ingredients: [
            { name: 'Base frijol/caldo (350ml)', cost: 11 },
            { name: 'Tocino, chorizo y guarnición', cost: 10 },
          ],
          packagingCost: 7,
        },
        {
          name: 'Agua Fresca de Jamaica 500ml',
          category: 'Bebidas',
          description: 'Infusión natural de flor de jamaica con toque de canela, bien fría.',
          ingredients: [
            { name: 'Flor de jamaica y azúcar', cost: 7 },
            { name: 'Hielo purificado', cost: 2 },
          ],
          packagingCost: 5,
        },
        {
          name: 'Refresco de Vidrio 355ml',
          category: 'Bebidas',
          description: 'Bien frío para acompañar tus tacos.',
          ingredients: [{ name: 'Refresco 355ml', cost: 14 }],
          packagingCost: 2,
        },
      ],
    };
  }

  if (c.includes('pizza') || c.includes('pasta') || c.includes('italiana')) {
    return {
      slogan: 'Masa fermentada 24 horas y horno bien caliente.',
      description: `Cocina artesanal enfocada en ${concept}. Ingredientes frescos y entrega rápida sin perder lo crujiente.`,
      prep_time_avg: 18,
      items: [
        {
          name: 'Pizza Pepperoni Clásica (30cm)',
          category: 'Pizzas',
          description: 'Salsa de tomate San Marzano, mozzarella fresco y pepperoni crujiente.',
          ingredients: [
            { name: 'Bola de masa artesanal (260g)', cost: 11 },
            { name: 'Queso mozzarella (140g)', cost: 24 },
            { name: 'Pepperoni y salsa tomate', cost: 18 },
          ],
          packagingCost: 14,
        },
        {
          name: 'Pizza 4 Quesos y Miel Picante (30cm)',
          category: 'Pizzas',
          description: 'Mozzarella, parmesano, gorgonzola y queso de cabra con toque de miel de chile.',
          ingredients: [
            { name: 'Masa artesanal (260g)', cost: 11 },
            { name: 'Mix 4 quesos (160g)', cost: 34 },
            { name: 'Salsa y miel picante', cost: 9 },
          ],
          packagingCost: 14,
        },
        {
          name: 'Pasta Alfredo con Pollo',
          category: 'Pastas',
          description: 'Fettuccine al dente en salsa cremosa de parmesano con pechuga a la plancha.',
          ingredients: [
            { name: 'Pasta y crema parmesano', cost: 22 },
            { name: 'Pechuga de pollo (150g)', cost: 21 },
          ],
          packagingCost: 10,
        },
        {
          name: 'Dedos de Queso con Marinara (6 pzas)',
          category: 'Entradas',
          description: 'Empanizados al momento, acompañados de salsa marinara caliente.',
          ingredients: [
            { name: 'Bastones de mozzarella', cost: 20 },
            { name: 'Empanizado y salsa', cost: 7 },
          ],
          packagingCost: 7,
        },
        {
          name: 'Limonada Mineral con Hierbabuena',
          category: 'Bebidas',
          description: 'Refrescante y preparada al momento con limón natural.',
          ingredients: [
            { name: 'Limón, jarabe y agua mineral', cost: 11 },
            { name: 'Hielo y hierbabuena', cost: 3 },
          ],
          packagingCost: 6,
        },
      ],
    };
  }

  // Fallback general (hamburguesas, snacks, cocina urbana, etc.)
  return {
    slogan: `Cocina real de ${name}, hecha al momento.`,
    description: `Dark kitchen especializada en ${concept}. Porciones generosas, empaque seguro para delivery y sabor constante.`,
    prep_time_avg: 15,
    items: [
      {
        name: `Especial de la Casa (${name})`,
        category: 'Platos Fuertes',
        description: `Nuestra receta insignia de ${concept}, preparada al momento con ingredientes frescos y salsa especial.`,
        ingredients: [
          { name: 'Proteína principal (180g)', cost: 32 },
          { name: 'Base / pan / guarnición', cost: 14 },
          { name: 'Queso, vegetales y aderezo', cost: 11 },
        ],
        packagingCost: 10,
      },
      {
        name: 'Combo Clásico con Guarnición',
        category: 'Platos Fuertes',
        description: 'Versión clásica acompañada de guarnición crujiente de la casa y aderezo.',
        ingredients: [
          { name: 'Proteína principal (160g)', cost: 28 },
          { name: 'Guarnición crujiente (180g)', cost: 13 },
          { name: 'Aderezos y complemento', cost: 9 },
        ],
        packagingCost: 11,
      },
      {
        name: 'Versión Picante / Brava',
        category: 'Platos Fuertes',
        description: 'Toque ahumado y picante balanceado para los que buscan sabor intenso.',
        ingredients: [
          { name: 'Proteína principal (180g)', cost: 32 },
          { name: 'Salsa brava y toppings', cost: 13 },
          { name: 'Complementos', cost: 8 },
        ],
        packagingCost: 10,
      },
      {
        name: 'Papas Sazonadas con Queso',
        category: 'Acompañamientos',
        description: 'Porción generosa de papas crujientes con sazonador de la casa y salsa de queso.',
        ingredients: [
          { name: 'Papa corte gajo (250g)', cost: 14 },
          { name: 'Salsa de queso y especias', cost: 10 },
        ],
        packagingCost: 7,
      },
      {
        name: 'Agua Fresca del Día 500ml',
        category: 'Bebidas',
        description: 'Preparada diariamente con fruta natural y hielo purificado.',
        ingredients: [
          { name: 'Fruta natural y azúcar', cost: 8 },
          { name: 'Hielo purificado', cost: 2 },
        ],
        packagingCost: 5,
      },
      {
        name: 'Postre de la Casa',
        category: 'Postres',
        description: 'Cierre dulce artesanal ideal para compartir o acompañar tu orden.',
        ingredients: [
          { name: 'Base postre artesanal', cost: 16 },
          { name: 'Topping', cost: 6 },
        ],
        packagingCost: 6,
      },
    ],
  };
}

/**
 * Llama a Gemini API para diseñar la carta y branding; cae al fallback si no hay API key.
 */
async function generarPropuestaConGemini(name, concept, city) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim().length < 10) {
    return { source: 'fallback_local', data: generarPropuestaFallback(name, concept) };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const prompt = `Eres un chef consultor y estratega de dark kitchens en México.
Crea una propuesta de carta rentable para el negocio "${name}" en "${city}", cuyo concepto es: "${concept}".
Responde ÚNICAMENTE con un JSON válido (sin markdown, sin backticks) con esta estructura exacta:
{
  "slogan": "eslogan corto y apetitoso en español de México",
  "description": "descripción comercial de 2 líneas",
  "prep_time_avg": 15,
  "items": [
    {
      "name": "Nombre del platillo",
      "category": "Categoría (ej. Platos Fuertes, Acompañamientos, Bebidas)",
      "description": "Descripción apetitosa de 1 línea",
      "ingredients": [
        { "name": "Ingrediente con gramaje", "cost": 25 }
      ],
      "packagingCost": 9
    }
  ]
}
Genera exactamente 6 items (3 platos fuertes, 1 acompañamiento, 2 bebidas o postres).
Los costos en "ingredients" y "packagingCost" deben ser costos reales de insumos en pesos mexicanos (MXN) para cocina en México.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt,
    });

    const rawText = (response.text || '').trim().replace(/^```json\s*/i, '').replace(/```$/i, '');
    const parsed = JSON.parse(rawText);

    if (!parsed.items || !Array.isArray(parsed.items) || parsed.items.length < 3) {
      throw new Error('Respuesta incompleta de Gemini');
    }

    return { source: 'gemini_api', data: parsed };
  } catch (err) {
    console.warn('[Orchestrator] Fallback activado:', err.message);
    return { source: 'fallback_local', data: generarPropuestaFallback(name, concept) };
  }
}

/**
 * Persiste platillos ya costeados por finanzasTool.
 */
async function insertarPlatillosCosteados(businessId, costedItems) {
  const insertedItems = [];
  for (const item of costedItems) {
    const r = await pool.query(
      `INSERT INTO menu_items (
        business_id, name, category, description, ingredients_json,
        ingredient_cost, packaging_cost, waste_cost, total_cost,
        price_direct, price_delivery, margin_pct, net_profit, is_available
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE) RETURNING *`,
      [
        businessId,
        item.name,
        item.category || 'Especialidades',
        item.description || '',
        JSON.stringify(item.ingredients || []),
        item.costeo.ingredientCost,
        item.costeo.packagingCost,
        item.costeo.wasteCost,
        item.costeo.totalCost,
        item.costeo.priceDirect,
        item.costeo.priceDelivery,
        item.costeo.marginPct,
        item.costeo.netProfit,
      ]
    );
    insertedItems.push(r.rows[0]);
  }
  return insertedItems;
}

/**
 * Asistente paso 2: los agentes arman un borrador de carta sobre un negocio
 * ya creado en el paso 1. El cocinero después lo edita a mano.
 */
async function generarBorradorCarta(business, emit, { reemplazar = false } = {}) {
  const concepto = [business.cuisine_type, business.concept].filter(Boolean).join(': ');

  emit('step', {
    agent: 'Agente Costeador',
    status: 'running',
    message: 'Proponiendo platillos y costeando insumos + 8% merma + empaque...',
  });
  const propuesta = await generarPropuestaConGemini(business.name, concepto, business.city);
  const costedItems = propuesta.data.items.map((it) => ({
    ...it,
    costeo: calcularCosteoPlatillo(it.ingredients, it.packagingCost),
  }));

  if (reemplazar) {
    await pool.query('DELETE FROM menu_items WHERE business_id = $1', [business.id]);
  }
  const insertedItems = await insertarPlatillosCosteados(business.id, costedItems);
  emit('step', {
    agent: 'Agente Costeador',
    status: 'done',
    message: `${insertedItems.length} platillos costeados (${propuesta.source === 'gemini_api' ? 'Gemini' : 'motor local'} + finanzasTool).`,
  });

  emit('step', {
    agent: 'Agente Director de Marca',
    status: 'running',
    message: 'Escribiendo eslogan y descripción de tu tienda...',
  });
  const slogan = business.slogan || propuesta.data.slogan || '';
  const description = business.description || propuesta.data.description || '';
  const prep = Number(propuesta.data.prep_time_avg || business.prep_time_avg || 15);
  await pool.query(
    'UPDATE businesses SET slogan = $1, description = $2, prep_time_avg = $3 WHERE id = $4',
    [slogan, description, prep, business.id]
  );
  emit('step', {
    agent: 'Agente Director de Marca',
    status: 'done',
    message: slogan ? `Eslogan: “${slogan}”` : 'Descripción comercial lista.',
  });

  emit('step', {
    agent: 'Agente Analista Operativo',
    status: 'running',
    message: 'Calculando tu meta diaria de ventas...',
  });
  const todos = (await pool.query('SELECT * FROM menu_items WHERE business_id = $1 ORDER BY category, id', [business.id])).rows;
  const breakEven = calcularPuntoEquilibrio(business.fixed_costs_monthly, todos);
  emit('step', {
    agent: 'Agente Analista Operativo',
    status: 'done',
    message:
      Number(business.fixed_costs_monthly) > 0
        ? `Meta: $${breakEven.breakEvenSalesDaily.toLocaleString('es-MX')} MXN/día (~${breakEven.breakEvenOrdersDaily} pedidos).`
        : `Margen promedio de tu carta: ${breakEven.avgMarginPct}%.`,
  });

  return { menuItems: todos, breakEven };
}

/**
 * Pipeline completo de los 4 agentes con emisión de eventos SSE en tiempo real.
 * Además de `step` (estado de cada agente) emite `tool`: cada llamada real a una
 * herramienta (función, archivo, tabla o API) para que el usuario vea el trabajo.
 */
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

async function ejecutarPipelineNegocio(input, emit) {
  const { name, concept, city, whatsapp, fixedCostsMonthly, baseUrl } = input;
  const fixedNum = Math.max(0, Number(fixedCostsMonthly || 25000));
  const tool = async (agent, toolName, detail, extra = {}) => {
    emit('tool', { agent, tool: toolName, detail, ...extra });
    await pausa(Number(process.env.AGENT_TRACE_MS) || 140); // ritmo legible en pantalla; el trabajo ya ocurrió
  };
  const mx = (n) => `$${Number(n).toLocaleString('es-MX', { maximumFractionDigits: 2 })}`;

  // AGENTE 1: Costeador
  const A1 = 'Agente Costeador';
  emit('step', { agent: A1, status: 'running', message: 'Diseñando carta y ejecutando escandallo (insumos + 8% merma + empaque + delivery +28%)...' });

  const propuesta = await generarPropuestaConGemini(name, concept, city);
  await tool(A1, propuesta.source === 'gemini_api' ? 'gemini-2.5-flash.generateContent' : 'motorLocal.proponerCarta',
    `${propuesta.data.items.length} platillos propuestos para “${concept}”`);
  const slug = await generarSlugUnico(name);

  const costedItems = [];
  for (const it of propuesta.data.items) {
    const costeo = calcularCosteoPlatillo(it.ingredients, it.packagingCost);
    costedItems.push({ ...it, costeo });
    await tool(A1, 'finanzasTool.calcularCosteoPlatillo',
      `${it.name}: costo ${mx(costeo.totalCost)} → precio ${mx(costeo.priceDirect)} · delivery ${mx(costeo.priceDelivery)} · margen ${costeo.marginPct}%`,
      { insumos: [
        ...(it.ingredients || []).map((g) => ({ nombre: g.name, costo: Number(g.cost) || 0 })),
        { nombre: 'Merma 8%', costo: costeo.wasteCost },
        { nombre: 'Empaque', costo: costeo.packagingCost },
      ] });
  }
  emit('step', { agent: A1, status: 'done',
    message: `Carta costeada: ${costedItems.length} productos (${propuesta.source === 'gemini_api' ? 'Gemini' : 'motor local'} + finanzasTool).` });

  // AGENTE 2: Ingeniero de Tienda y Pagos
  const A2 = 'Agente Ingeniero de Tienda y Pagos';
  emit('step', { agent: A2, status: 'running', message: `Creando tu tienda /tienda/${slug}, caja, cocina y enlaces de WhatsApp...` });

  const bizRes = await pool.query(
    `INSERT INTO businesses (slug, name, concept, slogan, description, city, whatsapp, fixed_costs_monthly, prep_time_avg)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [slug, name.trim(), concept.trim(), propuesta.data.slogan || '', propuesta.data.description || '',
      (city || '').trim() || 'Guadalajara, Jal.', (whatsapp || '').trim(), fixedNum, Number(propuesta.data.prep_time_avg || 15)]
  );
  const business = bizRes.rows[0];
  await tool(A2, 'db.insert(businesses)', `Negocio #${business.id} “${business.name}” guardado`);

  const insertedItems = await insertarPlatillosCosteados(business.id, costedItems);
  await tool(A2, 'db.insert(menu_items)', `${insertedItems.length} platillos publicados con precio directo y delivery`);

  if (fixedNum > 0) {
    const splits = [
      ['Renta de local / dark kitchen', 'Renta', Math.round(fixedNum * 0.42)],
      ['Luz comercial, agua y gas LP', 'Servicios', Math.round(fixedNum * 0.16)],
      ['Nómina base de cocina', 'Personal', Math.round(fixedNum * 0.34)],
      ['Internet, empaques base y varios', 'Operación', fixedNum - Math.round(fixedNum * 0.42) - Math.round(fixedNum * 0.16) - Math.round(fixedNum * 0.34)],
    ];
    for (const [expConcept, category, amount] of splits) {
      if (amount > 0) {
        await pool.query(`INSERT INTO fixed_expenses (business_id, concept, category, amount_monthly) VALUES ($1,$2,$3,$4)`,
          [business.id, expConcept, category, amount]);
      }
    }
    await tool(A2, 'db.insert(fixed_expenses)', `Gastos fijos de ${mx(fixedNum)}/mes repartidos en renta, servicios, nómina y operación`);
  }

  const tiendaUrl = `${(baseUrl || '').replace(/\/+$/, '')}/tienda/${slug}`;
  const qrDir = path.join(__dirname, '..', '..', 'public', 'qr');
  if (!fs.existsSync(qrDir)) fs.mkdirSync(qrDir, { recursive: true });
  const qrPath = `/qr/${slug}.png`;
  await QRCode.toFile(path.join(qrDir, `${slug}.png`), tiendaUrl, { width: 768, margin: 2, color: { dark: '#1C1917', light: '#FFFFFF' } });
  await tool(A2, 'qrcode.toFile', `QR de pedidos → ${qrPath} (abre ${tiendaUrl})`);

  const waTel = limpiarTelefonoMX(whatsapp);
  const waUrl = `https://wa.me/${waTel}?text=${encodeURIComponent(`Hola ${business.name}, quiero hacer un pedido`)}`;
  await tool(A2, 'whatsappTool.wa.me', waTel ? `Los pedidos llegarán al WhatsApp +${waTel}` : 'Sin número: el cliente elige el contacto al compartir');
  await tool(A2, 'stripeTool', process.env.STRIPE_SECRET_KEY ? 'Cobro con tarjeta activo (Stripe Test Mode)' : 'Cobro con tarjeta en modo simulación (falta STRIPE_SECRET_KEY)');

  emit('step', { agent: A2, status: 'done', message: `Tienda /tienda/${slug} en línea con QR, WhatsApp, Caja y Cocina conectadas.` });

  // AGENTE 3: Director de Marca y PDF
  const A3 = 'Agente Director de Marca y PDF';
  emit('step', { agent: A3, status: 'running', message: 'Diseñando el menú PDF imprimible...' });
  const pdfPath = await generarMenuPDF(business, insertedItems);
  await pool.query('UPDATE businesses SET menu_pdf_path = $1 WHERE id = $2', [pdfPath, business.id]);
  business.menu_pdf_path = pdfPath;
  let kb = '';
  try { kb = ` (${Math.round(fs.statSync(path.join(__dirname, '..', '..', 'public', pdfPath)).size / 1024)} KB)`; } catch (_) { /* tamaño opcional */ }
  await tool(A3, 'pdfTool.generarMenuPDF', `Archivo escrito: ${pdfPath}${kb}`);
  if (propuesta.data.slogan) await tool(A3, 'marca.eslogan', `“${propuesta.data.slogan}”`);
  emit('step', { agent: A3, status: 'done', message: 'Menú PDF listo para descargar e imprimir.' });

  // AGENTE 4: Analista Operativo
  const A4 = 'Agente Analista Operativo';
  emit('step', { agent: A4, status: 'running', message: 'Calculando punto de equilibrio y meta diaria...' });
  const breakEven = calcularPuntoEquilibrio(fixedNum, insertedItems);
  await tool(A4, 'finanzasTool.calcularPuntoEquilibrio',
    `Margen promedio ${breakEven.avgMarginPct}% · meta ${mx(breakEven.breakEvenSalesDaily)} MXN/día`);
  emit('step', { agent: A4, status: 'done',
    message: `Meta: $${breakEven.breakEvenSalesDaily.toLocaleString('es-MX')} MXN/día (~${breakEven.breakEvenOrdersDaily} pedidos) para cubrir gastos fijos.` });

  return { business, menuItems: insertedItems, breakEven, qrPath, waUrl, tiendaUrl };
}

module.exports = { ejecutarPipelineNegocio, generarBorradorCarta, generarSlugUnico };
