import { createHash } from "node:crypto";
import { adminClient, fail, UUID } from "@/lib/server";

/**
 * Traducción automática de lo que escriben las personas (Google Cloud Translation), para las apps.
 * POST { lang: "en", items: [{ kind: "pro", id }, …] } → { items: { "pro:<id>": { about: "…" } } }.
 * Solo traduce textos que existen en la base (se piden por id, no por texto), así nadie puede gastar la cuota
 * con textos propios. Cada texto se traduce una vez por idioma y se guarda en public.translations.
 * Sin GOOGLE_TRANSLATE_API_KEY o sin la tabla responde vacío y las apps muestran el original.
 */

const LANGS = ["es", "en"];
const MAX_ITEMS = 80;

const KINDS = {
  pro: { table: "pros", fields: ["headline", "about"], visible: (q: Query) => q.eq("active", true).eq("suspended", false) },
  service: { table: "services", fields: ["name", "description"], visible: (q: Query) => q.eq("active", true) },
  promo: { table: "promos", fields: ["title", "body"], visible: (q: Query) => q.eq("status", "aprobada") },
  banner: { table: "banners", fields: ["title", "body"], visible: (q: Query) => q.eq("active", true) },
  review: { table: "reviews", fields: ["comment", "reply"], visible: (q: Query) => q.eq("hidden", false) },
} as const;

type Kind = keyof typeof KINDS;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Query = any;

const sha = (text: string) => createHash("sha256").update(text).digest("hex");

/** Google v2: hasta 128 textos por petición; se cortan en grupos de 100 o ~25 000 caracteres. */
async function google(texts: string[], target: string, key: string) {
  const out: { text: string; source: string }[] = [];
  let group: string[] = [];
  let size = 0;
  const flush = async () => {
    if (group.length === 0) return;
    const response = await fetch(`https://translation.googleapis.com/language/translate/v2?key=${encodeURIComponent(key)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ q: group, target, format: "text" }),
    });
    if (!response.ok) throw new Error(`Google respondió ${response.status}`);
    const json = (await response.json()) as { data: { translations: { translatedText: string; detectedSourceLanguage?: string }[] } };
    for (const row of json.data.translations) out.push({ text: row.translatedText, source: (row.detectedSourceLanguage ?? "").slice(0, 10) });
    group = [];
    size = 0;
  };
  for (const text of texts) {
    if (group.length >= 100 || size + text.length > 25000) await flush();
    group.push(text);
    size += text.length;
  }
  await flush();
  return out;
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { lang?: string; items?: { kind?: string; id?: string }[] } | null;
  const lang = body?.lang ?? "";
  if (!LANGS.includes(lang)) return fail(400, "Idioma no válido.");
  const items = (Array.isArray(body?.items) ? body.items : [])
    .filter((item): item is { kind: Kind; id: string } => !!item && typeof item.kind === "string" && item.kind in KINDS && typeof item.id === "string" && UUID.test(item.id))
    .slice(0, MAX_ITEMS);
  const key = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (items.length === 0 || !key) return Response.json({ items: {} });

  try {
    const db = adminClient();
    // 1. Los textos originales, por tipo.
    const sources: { ref: string; field: string; text: string; hash: string }[] = [];
    for (const kind of Object.keys(KINDS) as Kind[]) {
      const ids = [...new Set(items.filter((item) => item.kind === kind).map((item) => item.id))];
      if (ids.length === 0) continue;
      const spec = KINDS[kind];
      const { data, error } = await spec.visible(db.from(spec.table).select(["id", ...spec.fields].join(",")).in("id", ids));
      if (error) throw new Error(error.message);
      for (const row of (data ?? []) as Record<string, string>[]) {
        for (const field of spec.fields) {
          const text = (row[field] ?? "").trim();
          if (text.length >= 2) sources.push({ ref: `${kind}:${row.id}`, field, text, hash: sha(text) });
        }
      }
    }
    if (sources.length === 0) return Response.json({ items: {} });

    // 2. Las que ya están guardadas.
    const hashes = [...new Set(sources.map((s) => s.hash))];
    const { data: cached, error } = await db.from("translations").select("hash, text").eq("lang", lang).in("hash", hashes);
    if (error) throw new Error(error.message);
    const known = new Map<string, string | null>(((cached ?? []) as { hash: string; text: string | null }[]).map((row) => [row.hash, row.text]));

    // 3. Las que faltan: a Google y a la tabla.
    const missing = [...new Map(sources.filter((s) => !known.has(s.hash)).map((s) => [s.hash, s.text])).entries()];
    if (missing.length > 0) {
      const done = await google(
        missing.map(([, text]) => text),
        lang,
        key,
      );
      const rows = missing.map(([hash, text], i) => {
        const result = done[i];
        const same = !result || result.source === lang || result.text.trim() === text;
        return { hash, lang, source_lang: result?.source ?? "", text: same ? null : result.text.slice(0, 6000) };
      });
      for (const row of rows) known.set(row.hash, row.text);
      await db.from("translations").upsert(rows, { onConflict: "hash,lang", ignoreDuplicates: true });
    }

    // 4. Solo lo que sí cambió de idioma.
    const out: Record<string, Record<string, string>> = {};
    for (const s of sources) {
      const text = known.get(s.hash);
      if (text) (out[s.ref] ??= {})[s.field] = text;
    }
    return Response.json({ items: out }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    console.error("traducir:", error instanceof Error ? error.message : error);
    return Response.json({ items: {} });
  }
}
