import { createClient } from "@supabase/supabase-js";

// Crea o actualiza en Stripe el producto y el precio de un plan. Body: { plan: "pro" }. Solo administradores:
// la sesión del admin llega en Authorization (Bearer) y con ella se lee y guarda el plan (seguridad por fila).

/** {a: {b: [1]}} → a[b][0]=1 (formato de la API de Stripe). */
function form(value: unknown, prefix = "", out = new URLSearchParams()) {
  if (value === undefined || value === null) return out;
  if (typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) form(item, prefix ? `${prefix}[${key}]` : key, out);
  } else {
    out.append(prefix, String(value));
  }
  return out;
}

async function stripe(path: string, params: Record<string, unknown>) {
  const response = await fetch(`https://api.stripe.com/v1${path}`, {
    method: "POST",
    cache: "no-store",
    headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: form(params),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body?.error?.message ?? `Stripe respondió ${response.status}`);
  return body as { id: string };
}

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(request: Request) {
  const token = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) return fail(401, "Inicia sesión.");
  const db = createClient(process.env.PB_SUPABASE_URL ?? "", process.env.PB_SUPABASE_PUBLISHABLE_KEY ?? "", {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: user } = await db.auth.getUser(token);
  if (!user.user) return fail(401, "Tu sesión expiró. Vuelve a entrar.");
  const { data: me } = await db.from("profiles").select("is_admin").eq("id", user.user.id).maybeSingle();
  if (!me?.is_admin) return fail(403, "Solo administradores.");
  if (!process.env.STRIPE_SECRET_KEY) return fail(503, "Falta la llave de Stripe en el admin (STRIPE_SECRET_KEY en Vercel).");

  const body = await request.json().catch(() => ({}));
  const { data: plan } = await db.from("plans").select("*").eq("id", String(body.plan ?? "")).maybeSingle();
  if (!plan) return fail(404, "Ese plan no existe.");
  if (plan.id === "free" || Number(plan.price_mxn) <= 0) return fail(400, "El plan gratis no va en Stripe.");

  try {
    const name = `Akos ${plan.name}`;
    let productId: string = plan.stripe_product_id;
    if (!productId) {
      productId = (await stripe("/products", { name, active: plan.active, metadata: { plan_id: plan.id } })).id;
    } else {
      await stripe(`/products/${productId}`, { name, active: plan.active });
    }
    let priceId: string = plan.stripe_price_id;
    if (!priceId) {
      priceId = (
        await stripe("/prices", {
          product: productId,
          currency: "mxn",
          unit_amount: Math.round(Number(plan.price_mxn) * 100),
          recurring: { interval: plan.billing_interval === "year" ? "year" : "month" },
          metadata: { plan_id: plan.id },
        })
      ).id;
      await stripe(`/products/${productId}`, { default_price: priceId });
      // Los precios anteriores dejan de ofrecerse; las suscripciones hechas con ellos siguen igual.
      const list = await fetch(`https://api.stripe.com/v1/prices?product=${productId}&active=true&limit=100`, {
        cache: "no-store",
        headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` },
      }).then((r) => (r.ok ? r.json() : { data: [] }));
      for (const old of (list.data ?? []) as { id: string }[]) {
        if (old.id !== priceId) await stripe(`/prices/${old.id}`, { active: false }).catch(() => null);
      }
    }
    const { error } = await db
      .from("plans")
      .update({ stripe_product_id: productId, stripe_price_id: priceId, stripe_synced_at: new Date().toISOString() })
      .eq("id", plan.id);
    if (error) return fail(500, error.message);
    return Response.json({ product: productId, price: priceId });
  } catch (error) {
    return fail(502, `Stripe: ${error instanceof Error ? error.message : String(error)}`);
  }
}
