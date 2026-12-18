"use client";

import { useState, type ReactNode } from "react";
import { CategoryPicker } from "./CategoryPicker";
import { emptyProfession, ProfessionPicker, resolveProfession, type Profession, type ResolvedProfession } from "./ProfessionPicker";
import { PickMap } from "./LeafletMap";
import { LocationPicker, type Place } from "./LocationPicker";
import { ActionButton } from "./ui";
import { categoryById, useCategories } from "@/lib/catalog";
import { MODE_LABEL } from "@/lib/format";
import type { Mode, Pro } from "@/lib/types";

export type ProValues = Pick<
  Pro,
  | "kind" | "name" | "headline" | "about" | "phone" | "whatsapp" | "public_email" | "website" | "instagram" | "facebook" | "license"
  | "years_experience" | "address" | "city" | "show_exact_location" | "modes" | "home_radius_km" | "travel_min"
> & { lat: number | null; lng: number | null };

export const emptyPro = (phone = ""): ProValues => ({
  kind: "persona",
  name: "",
  headline: "",
  about: "",
  phone,
  whatsapp: phone,
  public_email: "",
  website: "",
  instagram: "",
  facebook: "",
  license: "",
  years_experience: 0,
  address: "",
  city: "",
  show_exact_location: true,
  modes: ["local"],
  home_radius_km: 10,
  travel_min: 30,
  lat: null,
  lng: null,
});

function Block({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="card flex flex-col gap-3">
      <div>
        <h2>{title}</h2>
        {hint && <p className="text-sm text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  );
}

/** Titular que se arma solo con las categorías: la primera especialidad ("Abogados · Familiar") o la primera categoría. */
function headlineFrom(all: ReturnType<typeof useCategories>, ids: string[], fallback: string) {
  const picked = ids.map((id) => categoryById(all, id)).filter((c) => c !== undefined);
  const sub = picked.find((c) => c.parent_id);
  if (sub) return `${categoryById(all, sub.parent_id)?.name ?? ""} · ${sub.name}`.replace(/^ · /, "").slice(0, 100);
  return picked[0]?.name ?? fallback;
}

/**
 * Datos del perfil profesional: se usa al crearlo y al editarlo.
 * Al crear se elige UNA profesión con ProfessionPicker; al editar, las categorías donde aparece (varias)
 * y `categoriesExtra` (solicitudes de profesión nueva). El titular (headline) ya no se escribe: se arma solo.
 */
export function ProForm({
  initial,
  initialCategories,
  submitLabel,
  creating = false,
  profession: controlledProfession,
  onProfessionChange,
  categoriesExtra,
  onSubmit,
}: {
  initial: ProValues;
  initialCategories: string[];
  submitLabel: string;
  creating?: boolean;
  /** Profesión elegida al crear, guardada por quien usa el formulario (para no perderla al volver con «Atrás»). */
  profession?: Profession;
  onProfessionChange?: (value: Profession) => void;
  categoriesExtra?: ReactNode;
  onSubmit: (values: ProValues, categories: string[], profession: ResolvedProfession | null) => Promise<void>;
}) {
  const all = useCategories();
  const [v, setV] = useState<ProValues>(initial);
  const [cats, setCats] = useState<string[]>(initialCategories);
  const [ownProfession, setOwnProfession] = useState<Profession>(controlledProfession ?? emptyProfession);
  const profession = controlledProfession ?? ownProfession;
  const setProfession = (value: Profession) => (onProfessionChange ? onProfessionChange(value) : setOwnProfession(value));
  const [saved, setSaved] = useState(false);
  const set = <K extends keyof ProValues>(key: K, value: ProValues[K]) => {
    setSaved(false);
    setV((old) => ({ ...old, [key]: value }));
  };
  const text = (key: keyof ProValues) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(key, event.target.value as never);
  const point = v.lat !== null && v.lng !== null ? { lat: v.lat, lng: v.lng } : null;

  async function locate(place: Place | { lat: number; lng: number }) {
    setV((old) => ({ ...old, lat: place.lat, lng: place.lng }));
    // Dirección y ciudad aproximadas a partir del punto (se pueden corregir a mano).
    try {
      const response = await fetch(`/api/geo?lat=${place.lat}&lng=${place.lng}`);
      if (!response.ok) return;
      const json = (await response.json()) as { label: string; city: string };
      setV((old) => ({ ...old, address: old.address || json.label, city: json.city || old.city }));
    } catch {
      // Sin dirección automática: se escribe a mano.
    }
  }

  function toggleMode(mode: Mode) {
    const next = v.modes.includes(mode) ? v.modes.filter((m) => m !== mode) : [...v.modes, mode];
    if (next.length) set("modes", next);
  }

  return (
    <div className="flex flex-col gap-4">
      <Block title="¿Quién eres?">
        <div className="flex gap-2">
          {(["persona", "negocio"] as const).map((kind) => (
            <button key={kind} type="button" className={`chip flex-1 ${v.kind === kind ? "chip-on" : ""}`} onClick={() => set("kind", kind)}>
              <span className="block font-semibold">{kind === "persona" ? "Profesional independiente" : "Negocio"}</span>
              <span className="block text-xs">{kind === "persona" ? "Abogada, electricista, fotógrafo…" : "Panadería, taller, despacho…"}</span>
            </button>
          ))}
        </div>
        <label className="label">
          Nombre que verán tus clientes
          <input className="input" maxLength={80} value={v.name} onChange={text("name")} placeholder={v.kind === "persona" ? "Lic. Ana Pérez" : "Panadería La Espiga"} />
        </label>
        {creating ? (
          <ProfessionPicker
            value={profession}
            onChange={(value) => {
              setSaved(false);
              setProfession(value);
            }}
          />
        ) : (
          headlineFrom(all, cats, v.headline) && (
            <p className="text-sm text-muted">
              Se muestra como: <span className="font-semibold text-ink">{headlineFrom(all, cats, v.headline)}</span> (sale de tus categorías)
            </p>
          )
        )}
        <label className="label">
          Acerca de ti
          <textarea className="input min-h-28" maxLength={3000} value={v.about} onChange={text("about")} placeholder="Qué haces, cómo trabajas, zonas que cubres…" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">
            Años de experiencia
            <input className="input" type="number" min={0} max={80} value={v.years_experience} onChange={(event) => set("years_experience", Math.max(0, Math.min(80, Number(event.target.value) || 0)))} />
          </label>
          <label className="label">
            Cédula o licencia profesional (opcional)
            <input className="input" value={v.license} onChange={text("license")} placeholder="La revisamos para darte la insignia de verificado" />
          </label>
        </div>
      </Block>

      {!creating && (
        <Block title="Categorías" hint="Elige dónde quieres aparecer. Puedes marcar varias categorías y especialidades.">
          <CategoryPicker
            value={cats}
            onChange={(ids) => {
              setSaved(false);
              setCats(ids);
            }}
          />
          {categoriesExtra}
        </Block>
      )}

      <Block title="Ubicación" hint="Tu punto en el mapa. Busca tu dirección o toca el mapa para mover el pin.">
        <LocationPicker value={point ? { label: v.address || "Punto elegido", ...point } : null} onChange={(place) => void locate(place)} />
        <PickMap value={point} onChange={(p) => void locate(p)} />
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <label className="label">
            Dirección
            <input className="input" value={v.address} onChange={text("address")} />
          </label>
          <label className="label">
            Ciudad
            <input className="input" value={v.city} onChange={text("city")} />
          </label>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={!v.show_exact_location} onChange={(event) => set("show_exact_location", !event.target.checked)} />
          <span>
            <span className="font-semibold">Ocultar mi ubicación exacta</span>
            <span className="block text-xs text-muted">En el mapa saldrá una zona aproximada (~1 km) y no se mostrará tu dirección. Útil si trabajas desde casa.</span>
          </span>
        </label>
      </Block>

      <Block title="¿Dónde atiendes?">
        <div className="flex flex-wrap gap-2">
          {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
            <button key={m} type="button" className={`chip ${v.modes.includes(m) ? "chip-on" : ""}`} onClick={() => toggleMode(m)}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
        {v.modes.includes("domicilio") && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="label">
              Hasta qué distancia vas (km)
              <input className="input" type="number" min={0.5} max={200} step={0.5} value={v.home_radius_km} onChange={(event) => set("home_radius_km", Number(event.target.value) || 1)} />
            </label>
            <label className="label">
              Minutos de traslado (se apartan antes y después)
              <input className="input" type="number" min={0} max={240} step={5} value={v.travel_min} onChange={(event) => set("travel_min", Math.max(0, Number(event.target.value) || 0))} />
            </label>
          </div>
        )}
      </Block>

      <Block title="Contacto" hint="Se muestra en tu perfil público.">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">
            Teléfono
            <input className="input" type="tel" value={v.phone} onChange={text("phone")} />
          </label>
          <label className="label">
            WhatsApp
            <input className="input" type="tel" value={v.whatsapp} onChange={text("whatsapp")} />
          </label>
          <label className="label">
            Correo público
            <input className="input" type="email" value={v.public_email} onChange={text("public_email")} />
          </label>
          <label className="label">
            Sitio web
            <input className="input" value={v.website} onChange={text("website")} />
          </label>
          <label className="label">
            Instagram
            <input className="input" value={v.instagram} onChange={text("instagram")} placeholder="@tucuenta" />
          </label>
          <label className="label">
            Facebook
            <input className="input" value={v.facebook} onChange={text("facebook")} placeholder="facebook.com/tupagina" />
          </label>
        </div>
      </Block>

      <div className="sticky bottom-4 z-10 flex items-center gap-3 rounded-2xl border border-line bg-panel/95 p-3 backdrop-blur">
        <ActionButton
          className="btn btn-primary btn-lg"
          onAction={async () => {
            if (v.name.trim().length < 2) throw new Error("Escribe tu nombre o el de tu negocio.");
            if (creating) {
              const resolved = resolveProfession(all, profession);
              if ("error" in resolved) throw new Error(resolved.error);
              if (!point) throw new Error("Marca tu ubicación en el mapa.");
              await onSubmit({ ...v, headline: resolved.headline }, resolved.categoryIds, resolved);
            } else {
              if (!point) throw new Error("Marca tu ubicación en el mapa.");
              await onSubmit({ ...v, headline: headlineFrom(all, cats, v.headline) }, cats, null);
            }
            setSaved(true);
          }}
        >
          {submitLabel}
        </ActionButton>
        {saved && <span className="text-sm font-semibold text-money">Guardado</span>}
      </div>
    </div>
  );
}

/** Columnas que se mandan a la tabla pros. */
export const proRow = (v: ProValues) => ({
  kind: v.kind,
  name: v.name.trim(),
  headline: v.headline.trim(),
  about: v.about.trim(),
  phone: v.phone.trim(),
  whatsapp: v.whatsapp.trim(),
  public_email: v.public_email.trim(),
  website: v.website.trim(),
  instagram: v.instagram.trim(),
  facebook: v.facebook.trim(),
  license: v.license.trim(),
  years_experience: v.years_experience,
  address: v.address.trim(),
  city: v.city.trim(),
  lat: v.lat,
  lng: v.lng,
  show_exact_location: v.show_exact_location,
  modes: v.modes,
  home_radius_km: v.home_radius_km,
  travel_min: v.travel_min,
});
