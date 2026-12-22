"use client";

import { ArrowDown, ArrowUp, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActionButton, Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { dateShort, money } from "@/lib/format";
import { dbError, mediaUrl, must, removeImage, supabase, uploadImage } from "@/lib/supabase";
import type { Banner } from "@/lib/types";

type ProLite = { id: string; name: string; city: string };
type Place = { label: string; lat: number; lng: number };

const KIND: Record<Banner["kind"], string> = { oferta: "Oferta", descuento: "Descuento", noticia: "Noticia", anuncio: "Anuncio" };
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
const day = (value: string) => dateShort(`${value}T12:00:00-06:00`);
const live = (b: Banner) => b.active && b.starts_on <= today() && (!b.ends_on || b.ends_on >= today());

/** Busca una ciudad o colonia en OpenStreetMap (sin llave) para el centro de la zona. */
async function searchPlaces(q: string): Promise<Place[]> {
  const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=mx&accept-language=es&q=${encodeURIComponent(q)}`);
  const rows = (await response.json()) as { display_name: string; lat: string; lon: string }[];
  return rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lng: Number(r.lon) }));
}

/** Carrusel del inicio: espacios de ofertas, descuentos y noticias por zona (se pueden vender a negocios). */
export default function Carousel() {
  const [rows, setRows] = useState<Banner[] | null>(null);
  const [pros, setPros] = useState<ProLite[]>([]);
  const [editing, setEditing] = useState<Banner | "new" | null>(null);
  const [zone, setZone] = useState("");

  const load = useCallback(async () => {
    const [b, p] = await Promise.all([
      supabase().from("banners").select("*").order("sort").order("created_at", { ascending: false }),
      supabase().from("pros").select("id, name, city").order("name").limit(5000),
    ]);
    setRows((b.data ?? []) as Banner[]);
    setPros((p.data ?? []) as ProLite[]);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  const zones = useMemo(() => [...new Set((rows ?? []).map((b) => b.zone_name || "Todas las zonas"))].sort(), [rows]);
  const list = (rows ?? []).filter((b) => !zone || (b.zone_name || "Todas las zonas") === zone);

  const move = async (index: number, dir: -1 | 1) => {
    const ordered = [...list];
    const a = ordered[index];
    const b = ordered[index + dir];
    if (!a || !b) return;
    ordered[index] = b;
    ordered[index + dir] = a;
    await Promise.all(ordered.map((x, i) => (x.sort === i + 1 ? null : must(supabase().from("banners").update({ sort: i + 1 }).eq("id", x.id)))));
    await load();
  };

  return (
    <>
      <PageHeader
        title="Carrusel"
        subtitle="Lo primero que ven los usuarios en el inicio de la app: ofertas, descuentos y noticias. Cada espacio se ve en una zona (o en todas) y puedes venderlo a un negocio. Después de estos salen las promociones de los profesionales cercanos."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Nuevo espacio
          </button>
        }
      />
      {zones.length > 1 && (
        <div className="mb-4 flex flex-wrap gap-2">
          <button type="button" className={`chip text-xs ${!zone ? "chip-on" : ""}`} onClick={() => setZone("")}>
            Todas ({rows?.length ?? 0})
          </button>
          {zones.map((z) => (
            <button key={z} type="button" className={`chip text-xs ${zone === z ? "chip-on" : ""}`} onClick={() => setZone(z)}>
              {z}
            </button>
          ))}
        </div>
      )}
      {!rows ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty title="Aún no hay espacios en el carrusel">Ej.: «Hasta 50 % en Belleza esta semana», «Akos llega a Manzanillo».</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((b, i) => {
            const pro = pros.find((p) => p.id === b.pro_id);
            return (
              <section key={b.id} className={`card flex flex-col gap-2 ${live(b) ? "" : "opacity-60"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element -- imágenes del bucket de Supabase */}
                <img src={mediaUrl(b.image_path) ?? ""} alt="" className="aspect-[2/1] w-full rounded-xl object-cover" />
                <div className="flex flex-wrap items-center gap-1 text-xs">
                  <span className="pill pill-brand">{KIND[b.kind]}</span>
                  <span className="pill">
                    <MapPin className="size-3" /> {b.zone_name || "Todas las zonas"}
                    {b.lat != null && ` · ${b.radius_km} km`}
                  </span>
                  {!b.active && <span className="pill">Apagado</span>}
                  {b.ends_on && b.ends_on < today() && <span className="pill pill-bad">Terminó</span>}
                  {b.starts_on > today() && <span className="pill pill-warn">Empieza {day(b.starts_on)}</span>}
                  <span className="pill">{b.clicks} clics</span>
                </div>
                <p className="font-bold">{b.title}</p>
                {b.body && <p className="text-sm text-muted">{b.body}</p>}
                <p className="text-xs text-muted">
                  {b.ends_on ? `${day(b.starts_on)} – ${day(b.ends_on)}` : `Desde ${day(b.starts_on)}, sin fin`}
                  {pro && ` · Lleva a ${pro.name}`}
                  {!pro && b.url && ` · Lleva a ${b.url}`}
                  {b.sponsor && ` · Pagó ${b.sponsor}`}
                  {Number(b.price_mxn) > 0 && ` (${money(b.price_mxn)})`}
                </p>
                <div className="mt-auto flex flex-wrap gap-2">
                  <button type="button" className="btn btn-sm px-2" disabled={i === 0} onClick={() => void move(i, -1)} aria-label="Antes">
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button type="button" className="btn btn-sm px-2" disabled={i === list.length - 1} onClick={() => void move(i, 1)} aria-label="Después">
                    <ArrowDown className="size-3.5" />
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => setEditing(b)}>
                    <Pencil className="size-3.5" /> Editar
                  </button>
                  <ActionButton
                    className="btn btn-sm"
                    onAction={async () => {
                      await must(supabase().from("banners").update({ active: !b.active }).eq("id", b.id));
                      await load();
                    }}
                  >
                    {b.active ? "Apagar" : "Encender"}
                  </ActionButton>
                  <ActionButton
                    className="btn btn-sm btn-danger px-2"
                    confirm={`¿Borrar «${b.title}»?`}
                    onAction={async () => {
                      await must(supabase().from("banners").delete().eq("id", b.id));
                      await removeImage(b.image_path);
                      await load();
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </ActionButton>
                </div>
              </section>
            );
          })}
        </div>
      )}
      {editing && (
        <Editor
          banner={editing === "new" ? null : editing}
          pros={pros}
          nextSort={(rows ?? []).reduce((m, b) => Math.max(m, b.sort), 0) + 1}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Editor({ banner, pros, nextSort, onClose, onSaved }: { banner: Banner | null; pros: ProLite[]; nextSort: number; onClose: () => void; onSaved: () => Promise<void> }) {
  const [kind, setKind] = useState<Banner["kind"]>(banner?.kind ?? "oferta");
  const [title, setTitle] = useState(banner?.title ?? "");
  const [body, setBody] = useState(banner?.body ?? "");
  const [link, setLink] = useState<"pro" | "url" | "nada">(banner?.pro_id ? "pro" : banner?.url ? "url" : "nada");
  const [proId, setProId] = useState(banner?.pro_id ?? "");
  const [proQuery, setProQuery] = useState("");
  const [url, setUrl] = useState(banner?.url ?? "");
  const [everywhere, setEverywhere] = useState(banner ? banner.lat == null : false);
  const [place, setPlace] = useState<Place | null>(banner?.lat != null && banner.lng != null ? { label: banner.zone_name, lat: banner.lat, lng: banner.lng } : null);
  const [zoneName, setZoneName] = useState(banner?.zone_name ?? "");
  const [placeQuery, setPlaceQuery] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  const [radius, setRadius] = useState(Number(banner?.radius_km ?? 25));
  const [sponsor, setSponsor] = useState(banner?.sponsor ?? "");
  const [price, setPrice] = useState(String(banner?.price_mxn ?? ""));
  const [startsOn, setStartsOn] = useState(banner?.starts_on ?? today());
  const [endsOn, setEndsOn] = useState(banner?.ends_on ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(banner ? mediaUrl(banner.image_path) : null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const matches = proQuery.trim()
    ? pros.filter((p) => `${p.name} ${p.city}`.toLowerCase().includes(proQuery.trim().toLowerCase())).slice(0, 8)
    : [];

  async function save() {
    setError("");
    if (title.trim().length < 2) return setError("Escribe un título.");
    if (!banner && !file) return setError("Sube una imagen.");
    if (link === "pro" && !proId) return setError("Elige a qué profesional lleva.");
    if (link === "url" && !/^https?:\/\//.test(url.trim())) return setError("El enlace empieza con https://");
    if (!everywhere && !place) return setError("Busca la zona donde se verá o marca «Todas las zonas».");
    if (endsOn && endsOn < startsOn) return setError("La fecha de fin va después de la de inicio.");
    setBusy(true);
    let uploaded: string | null = null;
    try {
      if (file) uploaded = await uploadImage(file, "carrusel");
      const values = {
        kind,
        title: title.trim(),
        body: body.trim().slice(0, 200),
        pro_id: link === "pro" ? proId : null,
        url: link === "url" ? url.trim() : "",
        zone_name: everywhere ? "" : zoneName.trim().slice(0, 80) || place!.label.split(",")[0],
        lat: everywhere ? null : place!.lat,
        lng: everywhere ? null : place!.lng,
        radius_km: radius,
        sponsor: sponsor.trim().slice(0, 120),
        price_mxn: Number(price) || 0,
        starts_on: startsOn,
        ends_on: endsOn || null,
        ...(uploaded ? { image_path: uploaded } : {}),
      };
      const db = supabase().from("banners");
      const { error: saveError } = banner ? await db.update(values).eq("id", banner.id) : await db.insert({ ...values, sort: nextSort });
      if (saveError) throw new Error(dbError(saveError));
      if (banner && uploaded) await removeImage(banner.image_path);
      await onSaved();
    } catch (caught) {
      if (uploaded) await removeImage(uploaded);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={banner ? "Editar espacio" : "Nuevo espacio del carrusel"} onClose={onClose} wide>
      <div className="flex flex-col gap-3">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa local o del bucket
          <img src={preview} alt="" className="aspect-[2/1] w-full rounded-xl object-cover" />
        ) : (
          <div className="flex aspect-[2/1] w-full items-center justify-center rounded-xl bg-paper text-sm text-muted">Imagen horizontal (2:1), hasta 5 MB</div>
        )}
        <label className="btn btn-sm cursor-pointer self-start">
          {preview ? "Cambiar imagen" : "Subir imagen"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const next = event.target.files?.[0];
              if (!next) return;
              setFile(next);
              setPreview(URL.createObjectURL(next));
            }}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(KIND) as Banner["kind"][]).map((k) => (
            <button key={k} type="button" className={`chip text-xs ${kind === k ? "chip-on" : ""}`} onClick={() => setKind(k)}>
              {KIND[k]}
            </button>
          ))}
        </div>
        <label className="label">
          Título ({title.length}/80)
          <input className="input" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Hasta 50 % en Belleza" />
        </label>
        <label className="label">
          Texto (opcional, {body.length}/200)
          <textarea className="input" rows={2} maxLength={200} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">Al tocarlo lleva a</legend>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ["pro", "Un profesional"],
                ["url", "Un enlace"],
                ["nada", "Nada (solo se ve)"],
              ] as const
            ).map(([k, label]) => (
              <button key={k} type="button" className={`chip text-xs ${link === k ? "chip-on" : ""}`} onClick={() => setLink(k)}>
                {label}
              </button>
            ))}
          </div>
          {link === "pro" && (
            <>
              {proId && <p className="text-sm">Lleva a: <b>{pros.find((p) => p.id === proId)?.name ?? "—"}</b></p>}
              <input className="input" placeholder="Busca por nombre o ciudad" value={proQuery} onChange={(e) => setProQuery(e.target.value)} />
              {matches.length > 0 && (
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {matches.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        className="w-full cursor-pointer px-3 py-2 text-left text-sm hover:bg-paper"
                        onClick={() => {
                          setProId(p.id);
                          setProQuery("");
                        }}
                      >
                        {p.name} <span className="text-muted">· {p.city}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {link === "url" && <input className="input" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} />}
        </fieldset>

        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-semibold">Dónde se ve</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={everywhere} onChange={(e) => setEverywhere(e.target.checked)} /> Todas las zonas
          </label>
          {!everywhere && (
            <>
              {place && (
                <p className="text-sm">
                  Centro: <b>{zoneName || place.label}</b> ({place.lat.toFixed(4)}, {place.lng.toFixed(4)})
                </p>
              )}
              <div className="flex gap-2">
                <input
                  className="input"
                  placeholder="Ciudad o colonia (ej.: Colima, Manzanillo, Villa de Álvarez)"
                  value={placeQuery}
                  onChange={(e) => setPlaceQuery(e.target.value)}
                  onKeyDown={async (e) => {
                    if (e.key === "Enter" && placeQuery.trim()) setFound(await searchPlaces(placeQuery.trim()).catch(() => []));
                  }}
                />
                <ActionButton className="btn shrink-0" onAction={async () => setFound(await searchPlaces(placeQuery.trim()))}>
                  Buscar
                </ActionButton>
              </div>
              {found && found.length === 0 && <p className="text-xs text-muted">No encontramos ese lugar.</p>}
              {found && found.length > 0 && (
                <ul className="divide-y divide-line rounded-xl border border-line">
                  {found.map((f) => (
                    <li key={`${f.lat},${f.lng}`}>
                      <button
                        type="button"
                        className="w-full cursor-pointer px-3 py-2 text-left text-sm hover:bg-paper"
                        onClick={() => {
                          setPlace(f);
                          setZoneName(f.label.split(",")[0]);
                          setFound(null);
                        }}
                      >
                        {f.label}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <div className="grid grid-cols-2 gap-3">
                <label className="label">
                  Nombre de la zona
                  <input className="input" maxLength={80} value={zoneName} onChange={(e) => setZoneName(e.target.value)} placeholder="Colima" />
                </label>
                <label className="label">
                  Radio (km)
                  <input className="input" type="number" min={1} max={1000} value={radius} onChange={(e) => setRadius(Math.min(1000, Math.max(1, Number(e.target.value) || 1)))} />
                </label>
              </div>
            </>
          )}
        </fieldset>

        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            Desde
            <input className="input" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
          </label>
          <label className="label">
            Hasta (opcional)
            <input className="input" type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} />
          </label>
          <label className="label">
            Quién pagó el espacio (opcional)
            <input className="input" maxLength={120} value={sponsor} onChange={(e) => setSponsor(e.target.value)} placeholder="Estética Ivonne" />
          </label>
          <label className="label">
            Cuánto pagó (MXN)
            <input className="input" type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
        </div>
        <p className="text-xs text-muted">Quién pagó y cuánto solo lo ves tú.</p>
        {error && <p className="error">{error}</p>}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          {busy ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </Modal>
  );
}
