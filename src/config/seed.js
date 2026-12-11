const { pool, initDB } = require('./db');
const { calcularCosteoPlatillo } = require('../tools/finanzasTool');
const { generarMenuPDF } = require('../tools/pdfTool');

async function seedDemoBusiness() {
  await initDB();

  const slug = 'brazas-del-barrio';
  const existing = await pool.query('SELECT id FROM businesses WHERE slug = $1', [slug]);
  if (existing.rows.length > 0) {
    console.log(`[Seed] El negocio demo "${slug}" ya existe.`);
    return existing.rows[0].id;
  }

  const businessRes = await pool.query(
    `INSERT INTO businesses (slug, name, concept, slogan, description, city, whatsapp, fixed_costs_monthly, prep_time_avg)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [
      slug,
      'Brazas del Barrio',
      'Hamburguesas al carbón, papas con queso y malteadas artesanales',
      'Fuego real, carne jugosa y sabor de barrio.',
      'Dark kitchen especializada en hamburguesas smash al carbón, papas sazonadas y bebidas frías listas para entrega rápida.',
      'Guadalajara, Jal.',
      process.env.DEMO_WHATSAPP || '3312345678',
      28000,
      14,
    ]
  );

  const business = businessRes.rows[0];

  const rawItems = [
    {
      name: 'Clásica del Barrio',
      category: 'Hamburguesas',
      description: 'Doble carne smash 180g al carbón, queso cheddar fundido, cebolla caramelizada y salsa secreta en pan brioche.',
      ingredients: [
        { name: 'Carne res 80/20 (180g)', cost: 28 },
        { name: 'Pan brioche artesanal', cost: 11 },
        { name: 'Queso cheddar y aderezo', cost: 9 },
        { name: 'Vegetales y cebolla', cost: 5 },
      ],
      packagingCost: 9,
    },
    {
      name: 'Brava Jalapeño Crunch',
      category: 'Hamburguesas',
      description: 'Carne al carbón 180g, queso monterrey jack, aros de jalapeño empanizados, tocino ahumado y alioli de chipotle.',
      ingredients: [
        { name: 'Carne res 80/20 (180g)', cost: 28 },
        { name: 'Tocino ahumado', cost: 12 },
        { name: 'Pan brioche y queso', cost: 18 },
        { name: 'Jalapeño crunch y chipotle', cost: 7 },
      ],
      packagingCost: 9,
    },
    {
      name: 'Papas Bravas con Queso',
      category: 'Acompañamientos',
      description: 'Papas gajo crujientes bañadas en salsa de queso cheddar tibio, trocitos de tocino y cebollín.',
      ingredients: [
        { name: 'Papa corte gajo (250g)', cost: 14 },
        { name: 'Salsa queso cheddar', cost: 9 },
        { name: 'Tocino picado y sazonador', cost: 8 },
      ],
      packagingCost: 7,
    },
    {
      name: 'Malteada de Mazapán',
      category: 'Bebidas',
      description: 'Helado de vainilla cremoso licuado con mazapán tradicional, leche entera y crema batida.',
      ingredients: [
        { name: 'Helado vainilla (180g)', cost: 15 },
        { name: 'Leche y mazapán', cost: 9 },
        { name: 'Crema batida', cost: 4 },
      ],
      packagingCost: 8,
    },
    {
      name: 'Agua Fresca de Horchata 500ml',
      category: 'Bebidas',
      description: 'Horchata casera con arroz, canela y un toque de vainilla bien fría.',
      ingredients: [
        { name: 'Base arroz, canela y azúcar', cost: 7 },
        { name: 'Hielo purificado', cost: 2 },
      ],
      packagingCost: 5,
    },
  ];

  const insertedItems = [];
  for (const item of rawItems) {
    const costeo = calcularCosteoPlatillo(item.ingredients, item.packagingCost);
    const res = await pool.query(
      `INSERT INTO menu_items (
        business_id, name, category, description, ingredients_json,
        ingredient_cost, packaging_cost, waste_cost, total_cost,
        price_direct, price_delivery, margin_pct, net_profit, is_available
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,TRUE) RETURNING *`,
      [
        business.id,
        item.name,
        item.category,
        item.description,
        JSON.stringify(item.ingredients),
        costeo.ingredientCost,
        costeo.packagingCost,
        costeo.wasteCost,
        costeo.totalCost,
        costeo.priceDirect,
        costeo.priceDelivery,
        costeo.marginPct,
        costeo.netProfit,
      ]
    );
    insertedItems.push(res.rows[0]);
  }

  // Gastos fijos demo
  const fixedDefaults = [
    ['Renta de cocina oculta', 'Renta', 12000],
    ['Luz comercial y gas LP', 'Servicios', 4500],
    ['Nómina base (1 cocinero)', 'Personal', 10000],
    ['Internet y sistema', 'Operación', 1500],
  ];
  for (const [concept, category, amount] of fixedDefaults) {
    await pool.query(
      `INSERT INTO fixed_expenses (business_id, concept, category, amount_monthly) VALUES ($1,$2,$3,$4)`,
      [business.id, concept, category, amount]
    );
  }

  // Compras de insumos demo
  await pool.query(
    `INSERT INTO supply_purchases (business_id, supplier, item_name, quantity_label, amount)
     VALUES ($1, 'Carnicería El Toro', 'Carne molida 80/20', '10 kg', 1650),
            ($1, 'Panadería Central', 'Pan brioche', '60 piezas', 660)`,
    [business.id]
  );

  // Generar PDF
  const pdfPath = await generarMenuPDF(business, insertedItems);
  await pool.query('UPDATE businesses SET menu_pdf_path = $1 WHERE id = $2', [pdfPath, business.id]);

  console.log(`[Seed] Negocio demo creado: /panel/${slug}`);
  return business.id;
}

/**
 * Para que quien abra la demo vea la cocina viva: si hoy el negocio demo no
 * tiene pedidos, crea 4 (Caja, Tienda y WhatsApp) en distintos estados del KDS.
 * Idempotente: solo actúa una vez por día.
 */
async function asegurarPedidosDelDia(businessId) {
  const hoy = await pool.query(
    'SELECT COUNT(*) AS n FROM orders WHERE business_id = $1 AND created_at::date = CURRENT_DATE', [businessId]);
  if (Number(hoy.rows[0].n) > 0) return;
  const items = (await pool.query('SELECT * FROM menu_items WHERE business_id = $1 ORDER BY id', [businessId])).rows;
  if (items.length < 3) return;
  const pedidos = [
    ['Mostrador', 'pos', 'cash', 'paid', 'delivered', 'counter', '', [[0, 2], [items.length - 1, 2]]],
    ['Lupita R.', 'store', 'card', 'paid', 'ready', 'delivery', 'Av. Chapultepec 120, Americana', [[1, 1], [2, 1]]],
    ['Jorge M.', 'whatsapp', 'whatsapp', 'pending', 'preparing', 'pickup', '', [[0, 1], [2, 2]]],
    ['Fer T.', 'store', 'card', 'paid', 'pending', 'delivery', 'Calle Morelos 45, Centro', [[1, 2], [items.length - 1, 1]]],
  ];
  for (const [cliente, canal, pago, estadoPago, estado, tipo, dir, lineas] of pedidos) {
    const det = lineas.map(([i, q]) => ({ it: items[i], q }));
    const total = det.reduce((s, d) => s + Number(d.it.price_direct) * d.q, 0);
    const folio = `${canal === 'pos' ? 'POS' : 'FG'}-${Math.floor(1000 + Math.random() * 9000)}`;
    const o = await pool.query(
      `INSERT INTO orders (business_id, folio, customer_name, order_type, channel, payment_method, payment_status,
        subtotal, total, status, customer_address) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10) RETURNING id`,
      [businessId, folio, cliente, tipo, canal, pago, estadoPago, total, estado, dir]);
    for (const d of det) {
      await pool.query(
        `INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, line_total) VALUES ($1,$2,$3,$4,$5,$6)`,
        [o.rows[0].id, d.it.id, d.it.name, d.q, d.it.price_direct, Number(d.it.price_direct) * d.q]);
    }
  }
  console.log('[Seed] Pedidos de ejemplo del día creados para la demo.');
}

async function prepararDemo() {
  const id = await seedDemoBusiness();
  await asegurarPedidosDelDia(id);
}

if (require.main === module) {
  prepararDemo()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('[Seed] Error:', err);
      process.exit(1);
    });
}

module.exports = { seedDemoBusiness, prepararDemo, asegurarPedidosDelDia };
