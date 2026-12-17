import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.PB_SUPABASE_URL;
const key = process.env.PB_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

/** Public Akos site (professional profiles open there). */
export const WEB_URL = (process.env.PB_WEB_URL || "").replace(/\/$/, "");

let browser: SupabaseClient | undefined;

/**
 * Browser client with the admin's session. Nothing here uses a secret key: every admin read and write is allowed
 * by profiles.is_admin through the row-level security in schema.sql.
 */
export function supabase(): SupabaseClient {
  return (browser ??= createBrowserClient(url || "https://sin-configurar.supabase.co", key || "sin-configurar"));
}

export function mediaUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${url}/storage/v1/object/public/media/${path}`;
}

export function dbError(error: { message: string; code?: string } | null | undefined) {
  if (!error) return "";
  if (/row-level security|permission denied/i.test(error.message)) return "No tienes permiso para hacer esto.";
  if (/fetch|network/i.test(error.message)) return "No se pudo conectar con el servidor. Revisa tu conexión.";
  if (/duplicate key/i.test(error.message)) return "Eso ya existe.";
  return error.message;
}

/** Runs a query and throws its error in Spanish (for ActionButton). */
export async function must<T extends { error: { message: string } | null }>(query: PromiseLike<T>): Promise<T> {
  const result = await query;
  if (result.error) throw new Error(dbError(result.error));
  return result;
}
