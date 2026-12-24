import { useState, useSyncExternalStore } from "react";
import { Pressable, Text, View, type StyleProp, type TextStyle } from "react-native";
import { t, useLanguage } from "./i18n";
import { webUrl } from "./supabase";
import { C } from "./ui";

/**
 * Traducción automática de lo que escriben las personas (descripciones, servicios, promociones, carrusel y reseñas).
 * Se pide al servidor por tipo e id (/api/traducir de la web); él usa Google y guarda cada traducción, así que aquí
 * solo se juntan las peticiones de una pantalla en una sola y se recuerdan mientras la app está abierta.
 * Si algo falla se muestra el original.
 */
export type TranslatableKind = "pro" | "service" | "promo" | "banner" | "review";

/** `${lang}|${kind}:${id}` → campos traducidos (vacío = nada que traducir). */
const cache = new Map<string, Record<string, string>>();
const asked = new Set<string>();
const pending = new Map<string, Set<string>>(); // lang → "kind:id"
const listeners = new Set<() => void>();
let version = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

function notify() {
  version++;
  listeners.forEach((listener) => listener());
}

async function flush() {
  timer = undefined;
  const batches = [...pending.entries()];
  pending.clear();
  for (const [lang, refs] of batches) {
    const all = [...refs];
    for (let i = 0; i < all.length; i += 80) {
      const chunk = all.slice(i, i + 80);
      let items: Record<string, Record<string, string>> = {};
      try {
        const response = await fetch(`${webUrl()}/api/traducir`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lang, items: chunk.map((ref) => ({ kind: ref.split(":")[0], id: ref.split(":")[1] })) }),
        });
        if (response.ok) items = ((await response.json()) as { items?: typeof items }).items ?? {};
      } catch {
        // Sin conexión: se queda el original.
      }
      for (const ref of chunk) cache.set(`${lang}|${ref}`, items[ref] ?? {});
    }
  }
  notify();
}

function request(lang: string, kind: TranslatableKind, id: string) {
  const key = `${lang}|${kind}:${id}`;
  if (asked.has(key)) return;
  asked.add(key);
  if (!pending.has(lang)) pending.set(lang, new Set());
  pending.get(lang)!.add(`${kind}:${id}`);
  timer ??= setTimeout(() => void flush(), 60);
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** El texto en el idioma de la app, o null si no hay traducción (o todavía no llega). */
export function useTranslation(kind: TranslatableKind, id: string | undefined, field: string, original: string | null | undefined): string | null {
  const lang = useLanguage();
  useSyncExternalStore(subscribe, () => version);
  if (!id || !original || original.trim().length < 2) return null;
  const key = `${lang}|${kind}:${id}`;
  if (!cache.has(key)) {
    request(lang, kind, id);
    return null;
  }
  return cache.get(key)?.[field] ?? null;
}

/**
 * Texto escrito por alguien, en el idioma de la app. Con `note`, debajo sale «Traducido · Ver original» para
 * ver lo que escribió (en títulos cortos y tarjetas se cambia sin nota).
 */
export function TranslatedText({
  kind,
  id,
  field,
  text,
  style,
  numberOfLines,
  note = false,
}: {
  kind: TranslatableKind;
  id: string | undefined;
  field: string;
  text: string;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
  note?: boolean;
}) {
  const translation = useTranslation(kind, id, field, text);
  const [original, setOriginal] = useState(false);
  const shown = translation && !original ? translation : text;
  return (
    <View style={{ gap: 2 }}>
      <Text style={style} numberOfLines={numberOfLines}>
        {shown}
      </Text>
      {note && translation && (
        <Pressable onPress={() => setOriginal(!original)} hitSlop={6}>
          <Text style={{ color: C.muted, fontSize: 12 }}>
            {original ? t("Original") : t("Traducido")} · <Text style={{ color: C.info, fontWeight: "600" }}>{original ? t("Ver traducción") : t("Ver original")}</Text>
          </Text>
        </Pressable>
      )}
    </View>
  );
}
