import { ownedPro, stripeCustomer } from "@/lib/billing";
import { adminClient, caller, fail, siteUrl } from "@/lib/server";
import { stripe, stripeConfigured } from "@/lib/stripe";

/**
 * Abre Stripe Checkout para el plan de pago de un profesional. Body: { plan: "pro" }. Responde { url }.
 * El precio es el de Stripe (plans.stripe_price_id) o, si no está sincronizado, price_mxn y billing_interval de la tabla.
 */
export async function POST(request: Request) {
  if (!stripeConfigured()) return fail(503, "Los pagos todavía no están configurados.");
  const me = await caller(request);
  if (!me) return fail(401, "Inicia sesión para suscribirte.");
  const body = await request.json().catch(() => ({}));

  const { data: plan } = await adminClient().from("plans").select("*").eq("id", String(body.plan ?? "")).eq("active", true).maybeSingle();
  if (!plan || Number(plan.price_mxn) <= 0) return fail(400, "Ese plan no existe.");
  const pro = await ownedPro(me.user.id);
  if (!pro) return fail(403, "Primero crea tu perfil profesional.");

  const { data: billing } = await adminClient().from("billing").select("status").eq("pro_id", pro.id).maybeSingle();
  if (billing && ["active", "trialing", "past_due"].includes(billing.status)) {
    return fail(409, "Ya tienes una suscripción. Cámbiala desde «Administrar o cancelar plan».");
  }

  const customer = await stripeCustomer(pro.id, pro.email, pro.name);
  const metadata = { pro_id: pro.id, plan: plan.id };
  const back = `${siteUrl(request)}/pago`;
  const response = await stripe("/checkout/sessions", {
    mode: "subscription",
    customer,
    client_reference_id: pro.id,
    // El precio que el administrador sincronizó con Stripe; si todavía no hay, uno al momento con el de la tabla.
    line_items: [
      plan.stripe_price_id
        ? { quantity: 1, price: plan.stripe_price_id }
        : {
            quantity: 1,
            price_data: {
              currency: "mxn",
              unit_amount: Math.round(Number(plan.price_mxn) * 100),
              recurring: { interval: plan.billing_interval === "year" ? "year" : "month" },
              product_data: { name: `Akos ${plan.name} · ${pro.name}` },
            },
          },
    ],
    metadata,
    subscription_data: { metadata },
    success_url: `${back}?estado=listo`,
    cancel_url: `${back}?estado=cancelado`,
    locale: "es",
    allow_promotion_codes: true,
  });
  if (!response.ok) {
    console.error("Stripe rechazó la suscripción:", response.status, await response.text());
    return fail(502, "No se pudo abrir el pago. Intenta de nuevo.");
  }
  return Response.json({ url: (await response.json()).url });
}
