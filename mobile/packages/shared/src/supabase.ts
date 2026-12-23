import AsyncStorage from "@react-native-async-storage/async-storage";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { AppState } from "react-native";

import { t } from "./i18n";

/** Cuál de las dos apps corre: decide qué avisos push recibe este teléfono. */
export type AppKind = "usuario" | "profesional";

type Config = {
  url?: string;
  key?: string;
  webUrl?: string;
  proUrl?: string;
  app: AppKind;
};

let config: Config = { app: "usuario" };
let client: SupabaseClient | undefined;

/** Lo llama cada app una vez con sus EXPO_PUBLIC_* (Expo solo los incrusta en el código de la app). */
export function configure(next: Config) {
  config = next;
}

export const appKind = () => config.app;
export const supabaseConfigured = () => Boolean(config.url && config.key);
/** Sitio web de usuarios de Akos: términos, privacidad y su API (borrar cuenta). */
export const webUrl = () => (config.webUrl || "http://localhost:3000").replace(/\/$/, "");
/** Sitio web de profesionales: panel, pago del plan Pro y su API (borrar cuenta). */
export const proUrl = () => (config.proUrl || "http://localhost:3002").replace(/\/$/, "");
/** El sitio de esta app: a él van la API y el enlace para cambiar la contraseña. */
export const siteUrl = () => (config.app === "profesional" ? proUrl() : webUrl());

export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(config.url || "https://sin-configurar.supabase.co", config.key || "sin-configurar", {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });
    const created = client;
    // Renueva la sesión solo mientras la app está al frente.
    AppState.addEventListener("change", (state) => {
      if (state === "active") created.auth.startAutoRefresh();
      else created.auth.stopAutoRefresh();
    });
  }
  return client;
}

/** URL pública de un archivo del bucket `media`. */
export function mediaUrl(path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${config.url}/storage/v1/object/public/media/${path}`;
}

/** Sube una foto a la carpeta del usuario en el bucket público `media` y devuelve su ruta. */
export async function uploadMedia(userId: string, uri: string, mimeType = "image/jpeg") {
  const body = await (await fetch(uri)).arrayBuffer();
  const type = ["image/jpeg", "image/png", "image/webp"].includes(mimeType) ? mimeType : "image/jpeg";
  const extension = type.split("/")[1].replace("jpeg", "jpg");
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await supabase().storage.from("media").upload(path, body, { contentType: type });
  return { path, error };
}

/** Sube un documento privado (identificación, cédula…) al bucket `docs`, en la carpeta del usuario. */
export async function uploadDoc(userId: string, uri: string, mimeType = "image/jpeg") {
  const body = await (await fetch(uri)).arrayBuffer();
  const type = ["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(mimeType) ? mimeType : "image/jpeg";
  const extension = type.split("/")[1].replace("jpeg", "jpg");
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const { error } = await supabase().storage.from("docs").upload(path, body, { contentType: type });
  return { path, error };
}

/** Enlace temporal (1 h) para ver un documento privado propio. */
export async function docUrl(path: string) {
  const { data } = await supabase().storage.from("docs").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

export async function removeDoc(path: string) {
  await supabase().storage.from("docs").remove([path]);
}

/** Borra un archivo propio del bucket (si falla no importa: solo queda huérfano). */
export async function removeMedia(path: string | null | undefined) {
  if (!path || /^https?:\/\//.test(path)) return;
  await supabase().storage.from("media").remove([path]);
}

/** Mensaje de un error de Supabase para el usuario: los de schema.sql ya vienen en español. */
export function dbError(error: { message: string; code?: string } | null | undefined) {
  if (!error) return "";
  if (/row-level security|permission denied/i.test(error.message)) return t("No tienes permiso para hacer esto.");
  if (/fetch|network/i.test(error.message)) return t("No se pudo conectar con el servidor. Revisa tu conexión.");
  if (/duplicate key/i.test(error.message)) return t("Eso ya existe.");
  return error.message;
}

/** Códigos de error de Supabase Auth → mensaje para el usuario. */
export function authErrorMessage(error: { code?: string; message: string }): string {
  switch (error.code) {
    case "invalid_credentials":
      return t("Correo o contraseña incorrectos.");
    case "user_already_exists":
    case "email_exists":
      return t("Ya existe una cuenta con ese correo.");
    case "weak_password":
      return t("La contraseña es demasiado débil. Usa al menos 8 caracteres.");
    case "email_not_confirmed":
      return t("Confirma tu correo con el enlace que te enviamos antes de entrar.");
    case "over_email_send_rate_limit":
    case "over_request_rate_limit":
      return t("Demasiados intentos. Espera un momento y vuelve a probar.");
    case "email_address_invalid":
      return t("Ese correo no parece válido.");
    default:
      if (/fetch|network/i.test(error.message)) return t("No se pudo conectar con el servidor. Revisa tu conexión.");
      return t("Algo salió mal: {error}", { error: error.message });
  }
}

/** Llama a una ruta de la API del sitio de esta app con el token de la sesión. Lanza el mensaje del servidor. */
export async function api<T = unknown>(path: string, body?: unknown, method?: "POST" | "DELETE"): Promise<T> {
  const { data } = await supabase().auth.getSession();
  let response: Response;
  try {
    response = await fetch(`${siteUrl()}${path}`, {
      method: method ?? (body === undefined ? "GET" : "POST"),
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${data.session?.access_token ?? ""}`,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error(t("No se pudo conectar con el servidor. Revisa tu conexión."));
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.error || t("Algo salió mal. Intenta de nuevo."));
  return json as T;
}
