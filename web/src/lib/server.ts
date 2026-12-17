import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

// Server-only helpers for the API routes. Nothing here may be imported from a client component.

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

let admin: SupabaseClient | undefined;

/** Bypasses RLS: only after checking who is calling and what they may touch. */
export function adminClient(): SupabaseClient {
  const url = process.env.PB_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Faltan PB_SUPABASE_URL o SUPABASE_SECRET_KEY.");
  return (admin ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }));
}

/** Client that acts as the caller (their token), so RLS and auth.uid() apply exactly as in the apps. */
export function userClient(token: string): SupabaseClient {
  return createClient(process.env.PB_SUPABASE_URL!, process.env.PB_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

/**
 * The signed-in caller of an API route, from the "Authorization: Bearer <token>" header that the web
 * panel and the mobile apps send. The token is verified with Supabase Auth, never just decoded.
 */
export async function caller(request: Request): Promise<{ user: User; db: SupabaseClient } | null> {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (!token || !process.env.PB_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return null;
  const { data, error } = await adminClient().auth.getUser(token);
  if (error || !data.user) return null;
  return { user: data.user, db: userClient(token) };
}

export const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Address of this site for return links (Stripe), from SITE_URL or the request itself. */
export function siteUrl(request: Request) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  const url = new URL(request.url);
  return `${url.protocol}//${url.host}`;
}

/** Scheduled routes (Vercel Cron, the Supabase database webhook) send the shared CRON_SECRET. */
export function isCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  return request.headers.get("authorization") === `Bearer ${secret}` || request.headers.get("x-cron-secret") === secret;
}
