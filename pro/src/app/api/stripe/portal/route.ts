import { ownedPro } from "@/lib/billing";
import { adminClient, caller, fail, siteUrl } from "@/lib/server";
import { stripe, stripeConfigured } from "@/lib/stripe";

/** Abre el portal de Stripe del profesional (cambiar tarjeta, facturas, cancelar). Responde { url }. */
export async function POST(request: Request) {
  if (!stripeConfigured()) return fail(503, "Los pagos todavía no están configurados.");
  const me = await caller(request);
  if (!me) return fail(401, "Inicia sesión.");
  const pro = await ownedPro(me.user.id);
  if (!pro) return fail(403, "Primero crea tu perfil profesional.");

  const { data } = await adminClient().from("billing").select("stripe_customer_id").eq("pro_id", pro.id).maybeSingle();
  if (!data?.stripe_customer_id) return fail(404, "Todavía no tienes una suscripción.");
  const response = await stripe("/billing_portal/sessions", { customer: data.stripe_customer_id, return_url: `${siteUrl(request)}/pago?estado=portal` });
  if (!response.ok) {
    console.error("Stripe no abrió el portal:", response.status, await response.text());
    return fail(502, "No se pudo abrir el portal de pagos.");
  }
  return Response.json({ url: (await response.json()).url });
}
