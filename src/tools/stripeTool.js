const Stripe = require('stripe');

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !key.startsWith('sk_')) return null;
  return new Stripe(key);
}

/**
 * Crea una Stripe Checkout Session real en modo prueba (MXN).
 * Si falta STRIPE_SECRET_KEY, devuelve un modo simulación limpio para no bloquear la demo.
 */
async function crearCheckoutStripe({ business, order, items, successUrl, cancelUrl }) {
  const stripe = getStripeClient();

  if (!stripe) {
    return {
      mode: 'simulated',
      sessionId: `sim_cs_${order.folio}_${Date.now()}`,
      url: `${successUrl}&simulado=1`,
      message: 'STRIPE_SECRET_KEY no configurada; usando confirmación de prueba local.',
    };
  }

  const lineItems = items.map((it) => ({
    price_data: {
      currency: 'mxn',
      product_data: {
        name: `${it.item_name} — ${business.name}`,
      },
      unit_amount: Math.round(Number(it.unit_price) * 100),
    },
    quantity: Number(it.quantity),
  }));

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    payment_method_types: ['card'],
    line_items: lineItems,
    metadata: {
      business_slug: business.slug,
      order_id: String(order.id),
      folio: order.folio,
    },
    success_url: successUrl,
    cancel_url: cancelUrl,
  });

  return {
    mode: 'live_test',
    sessionId: session.id,
    url: session.url,
  };
}

module.exports = { crearCheckoutStripe };
