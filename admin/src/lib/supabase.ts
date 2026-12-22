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

/** Sube una imagen al bucket público `media`, en la carpeta del administrador, y devuelve su ruta. */
export async function uploadImage(file: File, prefix: string, maxMb = 5) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Sube una imagen JPG, PNG o WebP.");
  if (file.size > maxMb * 1024 * 1024) throw new Error(`La imagen pesa más de ${maxMb} MB.`);
  const { data } = await supabase().auth.getUser();
  if (!data.user) throw new Error("Vuelve a entrar.");
  const extension = file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${data.user.id}/${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await supabase().storage.from("media").upload(path, file, { contentType: file.type });
  if (error) throw new Error(dbError(error));
  return path;
}

/** Borra una imagen propia del bucket (si falla solo queda huérfana). */
export async function removeImage(path: string | null | undefined) {
  if (!path || /^https?:\/\//.test(path)) return;
  await supabase().storage.from("media").remove([path]);
}
