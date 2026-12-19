import { ownedPro } from "@/lib/billing";
import { adminClient, caller, fail } from "@/lib/server";
import { stripe, stripeConfigured } from "@/lib/stripe";

/**
 * Canjea créditos por un mes gratis cuando el profesional paga con Stripe: deja saldo a favor por el precio de un
 * mes de su plan, que Stripe descuenta de la siguiente factura. Sin suscripción el canje es la RPC redeem_credits.
 * Primero descuenta los créditos (la base no deja el saldo en negativo) y, si Stripe falla, los devuelve.
 */
export async function POST(request: Request) {
  if (!stripeConfigured()) return fail(503, "Los pagos todavía no están configurados.");
  const me = await caller(request);
  if (!me) return fail(401, "Inicia sesión para canjear tus créditos.");
  const owned = await ownedPro(me.user.id);
  if (!owned) return fail(403, "Primero crea tu perfil profesional.");

  const db = adminClient();
  const [{ data: pro }, { data: billing }, { data: settings }] = await Promise.all([
    db.from("pros").select("id, credits, plan, plan_until").eq("id", owned.id).single(),
    db.from("billing").select("stripe_customer_id, status").eq("pro_id", owned.id).maybeSingle(),
    db.from("app_settings").select("credits_per_month").eq("id", 1).maybeSingle(),
  ]);
  const cost = Number(settings?.credits_per_month ?? 100);
  if (!pro) return fail(404, "No encontramos tu perfil profesional.");
  if (!billing?.stripe_customer_id || !["active", "trialing", "past_due"].includes(billing.status)) {
    return fail(409, "No tienes una suscripción activa con Stripe; canjea tus créditos por días de prueba.");
  }
  if (Number(pro.credits) < cost) return fail(400, `Necesitas ${cost} créditos para un mes gratis; tienes ${pro.credits}.`);

  const { data: plan } = await db.from("plans").select("name, price_mxn, billing_interval").eq("id", pro.plan).maybeSingle();
  const price = Number(plan?.price_mxn ?? 0);
  if (!plan || price <= 0) return fail(409, "Tu plan no tiene precio; no hay nada que descontar.");
  // Un plan anual vale doce meses: el mes gratis es la doceava parte.
  const amount = Math.round((plan.billing_interval === "year" ? price / 12 : price) * 100);

  const { error: debitError } = await db.from("credit_ledger").insert({ pro_id: pro.id, amount: -cost, reason: "canje", note: "Saldo a favor en Stripe" });
  if (debitError) return fail(400, /credits_check/.test(debitError.message) ? "No te alcanzan los créditos." : "No se pudieron descontar tus créditos.");

  const response = await stripe(`/customers/${billing.stripe_customer_id}/balance_transactions`, {
    amount: -amount,
    currency: "mxn",
    description: `Akos: un mes gratis de ${plan.name} canjeando ${cost} créditos`,
    metadata: { pro_id: pro.id },
  });
  if (!response.ok) {
    console.error("Stripe no aplicó el saldo a favor:", response.status, await response.text());
    await db.from("credit_ledger").insert({ pro_id: pro.id, amount: cost, reason: "admin", note: "Se devolvió: Stripe no aplicó el saldo" });
    return fail(502, "Stripe no pudo aplicar el descuento. Te devolvimos tus créditos; intenta más tarde.");
  }
  return Response.json({ ok: true, amount: amount / 100 });
}
