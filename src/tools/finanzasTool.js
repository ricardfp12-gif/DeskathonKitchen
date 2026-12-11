/**
 * finanzasTool.js — Cálculos deterministas de escandallo, empaque, merma,
 * sobreprecio delivery (+28%) y punto de equilibrio en MXN.
 */

const MERMA_PCT = 0.08;          // 8% merma operativa estándar en cocina
const MARGEN_OBJETIVO = 0.65;    // 65% margen bruto objetivo en canal directo
const DELIVERY_SURCHARGE = 0.28; // +28% para cubrir comisión apps (Uber Eats/Rappi/DiDi)

function redondearPrecioMXN(valor) {
  // Redondeo comercial limpio a múltiplos de $5 MXN (ej. 135, 140, 145)
  return Math.max(25, Math.ceil(valor / 5) * 5);
}

function calcularCosteoPlatillo(ingredients = [], packagingCost = 8) {
  const ingredientCost = ingredients.reduce((acc, ing) => {
    const c = Number(ing.cost || 0);
    return acc + (Number.isFinite(c) ? c : 0);
  }, 0);

  const wasteCost = Number((ingredientCost * MERMA_PCT).toFixed(2));
  const pkgCost = Number(Number(packagingCost || 8).toFixed(2));
  const totalCost = Number((ingredientCost + wasteCost + pkgCost).toFixed(2));

  // Precio directo: totalCost / (1 - MARGEN_OBJETIVO)
  const rawDirect = totalCost / (1 - MARGEN_OBJETIVO);
  const priceDirect = redondearPrecioMXN(rawDirect);

  // Precio delivery: +28% sobre precio directo
  const priceDelivery = redondearPrecioMXN(priceDirect * (1 + DELIVERY_SURCHARGE));

  const netProfit = Number((priceDirect - totalCost).toFixed(2));
  const marginPct = priceDirect > 0 ? Number(((netProfit / priceDirect) * 100).toFixed(1)) : 0;

  return {
    ingredientCost: Number(ingredientCost.toFixed(2)),
    packagingCost: pkgCost,
    wasteCost,
    totalCost,
    priceDirect,
    priceDelivery,
    netProfit,
    marginPct,
  };
}

function calcularPuntoEquilibrio(gastosFijosMensuales, menuItems = []) {
  const fixed = Number(gastosFijosMensuales || 0);
  if (!menuItems.length || fixed <= 0) {
    return {
      fixedCostsMonthly: fixed,
      avgMarginPct: 65,
      avgTicketEstimate: 160,
      breakEvenSalesMonthly: fixed > 0 ? Math.ceil(fixed / 0.65) : 0,
      breakEvenSalesDaily: fixed > 0 ? Math.ceil(fixed / 0.65 / 26) : 0,
      breakEvenOrdersDaily: fixed > 0 ? Math.ceil(fixed / 0.65 / 26 / 160) : 0,
    };
  }

  const avgMargin =
    menuItems.reduce((acc, it) => acc + Number(it.margin_pct || 60), 0) / menuItems.length;
  const avgPrice =
    menuItems.reduce((acc, it) => acc + Number(it.price_direct || 100), 0) / menuItems.length;

  // Ticket promedio estimado: 1.45 platillos/bebidas por orden
  const avgTicketEstimate = Math.round(avgPrice * 1.45);
  const marginRatio = Math.max(0.2, avgMargin / 100);

  const breakEvenSalesMonthly = Math.ceil(fixed / marginRatio);
  const breakEvenSalesDaily = Math.ceil(breakEvenSalesMonthly / 26); // 26 días operativos/mes
  const breakEvenOrdersDaily = Math.max(1, Math.ceil(breakEvenSalesDaily / avgTicketEstimate));

  return {
    fixedCostsMonthly: fixed,
    avgMarginPct: Number(avgMargin.toFixed(1)),
    avgTicketEstimate,
    breakEvenSalesMonthly,
    breakEvenSalesDaily,
    breakEvenOrdersDaily,
  };
}

/**
 * Costeo con precio capturado por el cocinero. Si no hay precio, usa el sugerido
 * (margen objetivo 65%). Devuelve también el precio sugerido para comparar.
 */
function costearConPrecio({ ingredientCost = 0, packagingCost = 8, priceDirect = 0 } = {}) {
  const ing = Math.max(0, Number(ingredientCost) || 0);
  const pkg = Math.max(0, Number(packagingCost) || 0);
  const wasteCost = Number((ing * MERMA_PCT).toFixed(2));
  const totalCost = Number((ing + wasteCost + pkg).toFixed(2));
  const suggestedPrice = redondearPrecioMXN(totalCost / (1 - MARGEN_OBJETIVO));
  const precio = Number(priceDirect) > 0 ? Number(Number(priceDirect).toFixed(2)) : suggestedPrice;
  const priceDelivery = redondearPrecioMXN(precio * (1 + DELIVERY_SURCHARGE));
  const netProfit = Number((precio - totalCost).toFixed(2));
  const marginPct = precio > 0 ? Number(((netProfit / precio) * 100).toFixed(1)) : 0;
  let salud = 'sano';
  if (marginPct < 45) salud = 'riesgo';
  else if (marginPct < 60) salud = 'justo';

  return {
    ingredientCost: Number(ing.toFixed(2)),
    packagingCost: Number(pkg.toFixed(2)),
    wasteCost,
    totalCost,
    priceDirect: precio,
    priceDelivery,
    netProfit,
    marginPct,
    suggestedPrice,
    salud,
  };
}

module.exports = {
  calcularCosteoPlatillo,
  costearConPrecio,
  calcularPuntoEquilibrio,
  DELIVERY_SURCHARGE,
  MERMA_PCT,
};
