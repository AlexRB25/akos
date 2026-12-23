// Idiomas de las apps. El texto en español es la base: t("Guardar") lo busca en el diccionario del idioma
// activo y, si no está, se queda en español. Para agregar un idioma: súmalo a LANGUAGES y registra sus
// diccionarios con addTranslations (uno por app y uno compartido, ver locales/).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";

import { en as sharedEn } from "./locales/en";

export type Language = "es" | "en";
export type LanguagePref = Language | "auto";

/** Idiomas disponibles, con su nombre en ese idioma y el locale para fechas y dinero. */
export const LANGUAGES: { code: Language; name: string; locale: string }[] = [
  { code: "es", name: "Español", locale: "es-MX" },
  { code: "en", name: "English", locale: "en-US" },
];

const STORAGE_KEY = "akos.idioma";
const dictionaries: Partial<Record<Language, Record<string, string>>> = {};
const listeners = new Set<() => void>();

let pref: LanguagePref = "auto";
let current: Language = deviceLanguage();

/** Idioma del dispositivo si lo tenemos; si no, inglés (o español si el teléfono está en español). */
export function deviceLanguage(): Language {
  let tag = "";
  try {
    tag = Intl.DateTimeFormat().resolvedOptions().locale ?? "";
  } catch {
    tag = "";
  }
  const base = tag.toLowerCase().split(/[-_]/)[0];
  if (!base) return "es";
  return (LANGUAGES.find((l) => l.code === base)?.code ?? "en") as Language;
}

function emit() {
  for (const listener of listeners) listener();
}

/** Suma traducciones de un idioma (texto en español → texto traducido). */
export function addTranslations(lang: Language, dict: Record<string, string>) {
  dictionaries[lang] = { ...(dictionaries[lang] ?? {}), ...dict };
}

/** Idioma en uso ahora. */
export const getLanguage = () => current;
/** Lo que eligió el usuario: un idioma o "auto" (el del dispositivo). */
export const getLanguagePref = () => pref;
/** Locale para fechas y dinero del idioma en uso ("es-MX", "en-US"). */
export const locale = () => LANGUAGES.find((l) => l.code === current)?.locale ?? "es-MX";

/** Lee la preferencia guardada. Llamar una vez al arrancar la app. */
export async function initLanguage() {
  try {
    const saved = await AsyncStorage.getItem(STORAGE_KEY);
    if (saved && (saved === "auto" || LANGUAGES.some((l) => l.code === saved))) {
      pref = saved as LanguagePref;
    }
  } catch {
    // Sin almacenamiento: se queda el del dispositivo.
  }
  const next = pref === "auto" ? deviceLanguage() : pref;
  if (next !== current) {
    current = next;
    emit();
  }
}

/** Guarda la preferencia del usuario y cambia el idioma de inmediato. */
export async function setLanguagePref(next: LanguagePref) {
  pref = next;
  current = next === "auto" ? deviceLanguage() : next;
  emit();
  try {
    await AsyncStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Si no se pudo guardar, aplica solo hasta cerrar la app.
  }
}

/**
 * Traduce un texto en español. Las variables van entre llaves: t("Hola, {nombre}", { nombre }).
 * Si el idioma activo no tiene el texto, se usa el español.
 */
export function t(text: string, vars?: Record<string, string | number>) {
  const translated = current === "es" ? text : (dictionaries[current]?.[text] ?? text);
  if (!vars) return translated;
  return translated.replace(/\{(\w+)\}/g, (match, key: string) => (key in vars ? String(vars[key]) : match));
}

/** Para que un componente se vuelva a pintar al cambiar el idioma. Devuelve el idioma en uso. */
export function useLanguage() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
    () => current,
  );
}

/** Nombre traducido de algo que viene de la base con `names` ({ en: "..." }); si no hay, el nombre original. */
export function localName(item: { name: string; names?: Partial<Record<string, string>> | null } | null | undefined) {
  if (!item) return "";
  return (current !== "es" && item.names?.[current]) || item.name;
}

// Diccionarios del código compartido.
addTranslations("en", sharedEn);
