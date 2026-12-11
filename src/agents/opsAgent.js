const { calcularPuntoEquilibrio } = require('../tools/finanzasTool');

/**
 * opsAgent.js — Agente Analista Operativo
 * Evalúa punto de equilibrio, ventas del día, compras de insumos, productos agotados
 * y genera alertas accionables (sin interfaz de chat).
 */
function generarReporteOperativo({ business, menuItems, fixedExpenses, supplyPurchases, ordersToday }) {
  const totalFixedMonthly = fixedExpenses.length
    ? fixedExpenses.reduce((acc, e) => acc + Number(e.amount_monthly || 0), 0)
    : Number(business.fixed_costs_monthly || 0);

  const breakEven = calcularPuntoEquilibrio(totalFixedMonthly, menuItems);

  const validOrders = ordersToday.filter((o) => o.status !== 'cancelled');
  const salesToday = validOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
  const ordersCountToday = validOrders.length;

  const suppliesTotal = supplyPurchases.reduce((acc, s) => acc + Number(s.amount || 0), 0);
  const outOfStockItems = menuItems.filter((m) => !m.is_available);
  const lowMarginItems = menuItems.filter((m) => Number(m.margin_pct) < 55);

  const progressPct =
    breakEven.breakEvenSalesDaily > 0
      ? Math.min(100, Math.round((salesToday / breakEven.breakEvenSalesDaily) * 100))
      : 100;

  const alerts = [];

  if (outOfStockItems.length > 0) {
    alerts.push({
      level: 'danger',
      title: `${outOfStockItems.length} producto(s) agotado(s) en carta`,
      detail: `Actualmente bloqueados en tienda y POS: ${outOfStockItems.map((i) => i.name).join(', ')}. Reabastece para no perder ticket.`,
    });
  }

  if (breakEven.breakEvenSalesDaily > 0 && salesToday < breakEven.breakEvenSalesDaily) {
    const faltante = Math.max(0, breakEven.breakEvenSalesDaily - salesToday);
    alerts.push({
      level: 'warning',
      title: `Faltan $${faltante.toLocaleString('es-MX')} MXN para tu punto de equilibrio hoy`,
      detail: `Llevas ${ordersCountToday} pedido(s) ($${salesToday.toLocaleString('es-MX')} MXN). Meta diaria: $${breakEven.breakEvenSalesDaily.toLocaleString('es-MX')} MXN (~${breakEven.breakEvenOrdersDaily} pedidos).`,
    });
  } else if (salesToday >= breakEven.breakEvenSalesDaily && salesToday > 0) {
    alerts.push({
      level: 'success',
      title: '¡Punto de equilibrio diario superado!',
      detail: `Tus ventas de hoy ($${salesToday.toLocaleString('es-MX')} MXN) ya cubren la cuota diaria de gastos fijos.`,
    });
  }

  if (lowMarginItems.length > 0) {
    alerts.push({
      level: 'warning',
      title: `${lowMarginItems.length} platillo(s) con margen menor al 55%`,
      detail: `Revisa costos de insumo o ajusta precio en: ${lowMarginItems.map((i) => `${i.name} (${i.margin_pct}%)`).join(', ')}.`,
    });
  }

  if (suppliesTotal > salesToday && salesToday > 0) {
    alerts.push({
      level: 'info',
      title: 'Compras de insumos superiores a la venta del día',
      detail: `Has registrado $${suppliesTotal.toLocaleString('es-MX')} MXN en insumos. Verifica que corresponda a stock semanal y controla la merma.`,
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      level: 'success',
      title: 'Operación estable y carta completa',
      detail: 'Todos los platillos están disponibles con márgenes saludables.',
    });
  }

  return {
    totalFixedMonthly,
    breakEven,
    salesToday: Number(salesToday.toFixed(2)),
    ordersCountToday,
    suppliesTotal: Number(suppliesTotal.toFixed(2)),
    outOfStockCount: outOfStockItems.length,
    progressPct,
    alerts,
  };
}

module.exports = { generarReporteOperativo };
