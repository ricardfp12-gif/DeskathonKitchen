/**
 * whatsappTool.js — Generador de enlaces wa.me formateados para pedidos y avisos de entrega.
 */

const mxn = (v, d = 2) => Number(v).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });

function limpiarTelefonoMX(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `52${digits}`;
  if (digits.startsWith('52')) return digits;
  return digits;
}

function generarLinkPedidoWhatsApp({ business, order, items }) {
  const phone = limpiarTelefonoMX(business.whatsapp);
  const lines = [
    `Hola *${business.name}*, quiero confirmar mi pedido:`,
    `• *Folio:* ${order.folio}`,
    `• *Cliente:* ${order.customer_name}`,
    order.order_type === 'delivery'
      ? `• *Entrega:* ${order.customer_address || 'Por confirmar'}`
      : `• *Modalidad:* Recoger en cocina`,
    '',
    '*Detalle del pedido:*',
    ...items.map(
      (it) => `- ${it.quantity}x ${it.item_name} ($${mxn(it.line_total, 0)} MXN)`
    ),
    '',
    `*Total:* $${mxn(order.total, 2)} MXN`,
    order.notes ? `*Notas:* ${order.notes}` : '',
  ].filter(Boolean);

  const text = encodeURIComponent(lines.join('\n'));
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

function generarLinkAvisoListoWhatsApp({ business, order }) {
  const phone = limpiarTelefonoMX(order.customer_phone);
  const text = encodeURIComponent(
    `¡Hola ${order.customer_name}! Tu pedido *${order.folio}* de *${business.name}* ya está LISTO y recién salido de cocina. Total: $${mxn(order.total, 2)} MXN.`
  );
  return phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`;
}

module.exports = {
  limpiarTelefonoMX,
  generarLinkPedidoWhatsApp,
  generarLinkAvisoListoWhatsApp,
};
