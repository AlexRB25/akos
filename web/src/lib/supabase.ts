import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const url = process.env.PB_SUPABASE_URL;
const key = process.env.PB_SUPABASE_PUBLISHABLE_KEY;

export const supabaseConfigured = Boolean(url && key);

let browser: SupabaseClient | undefined;

/** Client for the browser: carries the signed-in user's session, so RLS shows only their rows. */
export function supabase(): SupabaseClient {
  return (browser ??= createBrowserClient(url || "https://sin-configurar.supabase.co", key || "sin-configurar"));
}

/** Public URL of a file in the `media` bucket (fotos de perfil, portadas y trabajos). */
export function mediaUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${url}/storage/v1/object/public/media/${path}`;
}

/** Uploads an image to the user's folder of the public `media` bucket and returns its path. */
export async function uploadMedia(userId: string, file: File) {
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await supabase().storage.from("media").upload(path, file, { contentType: file.type });
  return { path, error };
}

/** Message of a Supabase error for the user: the messages raised by schema.sql are already in Spanish. */
export function dbError(error: { message: string; code?: string } | null | undefined) {
  if (!error) return "";
  if (/row-level security|permission denied/i.test(error.message)) return "No tienes permiso para hacer esto.";
  if (/fetch|network/i.test(error.message)) return "No se pudo conectar con el servidor. Revisa tu conexión.";
  if (/duplicate key/i.test(error.message)) return "Eso ya existe.";
  return error.message;
}

/** Supabase auth error codes → message for the user (same wording as the mobile app). */
export function authErrorMessage(error: { code?: string; message: string }): string {
  switch (error.code) {
    case "invalid_credentials":
      return "Correo o contraseña incorrectos.";
    case "user_already_exists":
    case "email_exists":
      return "Ya existe una cuenta con ese correo.";
    case "weak_password":
      return "La contraseña es demasiado débil. Usa al menos 8 caracteres.";
    case "email_not_confirmed":
      return "Confirma tu correo con el enlace que te enviamos antes de entrar.";
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return "Demasiados intentos. Espera un momento y vuelve a probar.";
    case "email_address_invalid":
      return "Ese correo no parece válido.";
    default:
      if (/fetch|network/i.test(error.message)) return "No se pudo conectar con el servidor. Revisa tu conexión.";
      return `Algo salió mal: ${error.message}`;
  }
}

/** Calls one of our API routes with the user's session token (the routes also accept it from the mobile app). */
export async function api<T = unknown>(path: string, body?: unknown, method?: "POST" | "DELETE"): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const response = await fetch(path, {
    method: method ?? (body === undefined ? "GET" : "POST"),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error || "Algo salió mal. Intenta de nuevo.");
  return json as T;
}
