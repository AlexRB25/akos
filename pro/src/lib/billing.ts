import { adminClient } from "./server";
import { stripe } from "./stripe";

// Solo servidor: qué profesional paga y cómo una suscripción de Stripe se vuelve su plan.

/** El perfil profesional del usuario, con su correo para Stripe. */
export async function ownedPro(userId: string) {
  const db = adminClient();
  const { data } = await db.from("pros").select("id, name").eq("owner_id", userId).maybeSingle();
  if (!data) return null;
  const { data: owner } = await db.from("profiles").select("email").eq("id", userId).single();
  return { id: data.id as string, name: data.name as string, email: (owner?.email as string) ?? "" };
}

/** Cliente de Stripe del profesional; se crea la primera vez que paga. */
export async function stripeCustomer(proId: string, email: string, name: string) {
  const db = adminClient();
  const { data } = await db.from("billing").select("stripe_customer_id").eq("pro_id", proId).maybeSingle();
  if (data?.stripe_customer_id) return data.stripe_customer_id as string;
  const response = await stripe("/customers", { email: email || undefined, name: name || undefined, metadata: { pro_id: proId } });
  if (!response.ok) throw new Error(`Stripe no creó el cliente: ${await response.text()}`);
  const customer = await response.json();
  await db.from("billing").upsert({ pro_id: proId, stripe_customer_id: customer.id, updated_at: new Date().toISOString() });
  return customer.id as string;
}

type StripeSubscription = {
  id: string;
  status: string;
  current_period_end?: number;
  items?: { data: { current_period_end?: number }[] };
  metadata: Record<string, string>;
};

/**
 * Aplica una suscripción como la reporta Stripe: active, trialing o past_due → el plan de su metadata hasta el fin del
 * periodo pagado (más dos días por renovaciones tardías); cualquier otro estado → plan gratis.
 */
export async function applySubscription(subscription: StripeSubscription) {
  const proId = subscription.metadata.pro_id;
  const plan = subscription.metadata.plan;
  if (!proId || !plan) return;

  const db = adminClient();
  const active = ["active", "trialing", "past_due"].includes(subscription.status);
  // Las versiones nuevas de la API guardan el periodo en cada elemento.
  const periodEnd = subscription.current_period_end ?? subscription.items?.data[0]?.current_period_end;
  const until = periodEnd ? new Date((periodEnd + 2 * 86400) * 1000).toISOString() : null;
  const values = active ? { plan, plan_until: until } : { plan: "free", plan_until: null };
  const { error } = await db.from("pros").update(values).eq("id", proId);
  if (error) throw new Error(error.message);
  await db
    .from("billing")
    .update({ stripe_subscription_id: subscription.id, status: subscription.status, updated_at: new Date().toISOString() })
    .eq("pro_id", proId);
}
