import { applySubscription } from "@/lib/billing";
import { stripe, validStripeSignature } from "@/lib/stripe";

/**
 * Avisos de Stripe sobre suscripciones. Registra this URL in Stripe → Developers → Webhooks with the events
 * checkout.session.completed, customer.subscription.created, customer.subscription.updated and
 * customer.subscription.deleted. The subscription is always re-read from Stripe before changing a plan.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const payload = await request.text();
  if (!secret || !validStripeSignature(payload, request.headers.get("stripe-signature"), secret)) {
    return new Response("Firma no válida", { status: 400 });
  }
  const event = JSON.parse(payload);
  const object = event.data?.object ?? {};

  let subscriptionId: string | undefined;
  if (event.type === "checkout.session.completed" && object.mode === "subscription") subscriptionId = object.subscription;
  if (String(event.type).startsWith("customer.subscription.")) subscriptionId = object.id;
  if (!subscriptionId) return new Response("ok");

  const response = await stripe(`/subscriptions/${subscriptionId}`);
  // 5xx makes Stripe retry later.
  if (!response.ok) return new Response("No se pudo leer la suscripción", { status: response.status === 404 ? 200 : 502 });
  try {
    await applySubscription(await response.json());
  } catch (error) {
    console.error("No se aplicó la suscripción:", error);
    return new Response("Error al guardar", { status: 500 });
  }
  return new Response("ok");
}
