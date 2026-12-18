"use client";

import { childrenOf, categoryById, topCategories, useCategories } from "@/lib/catalog";
import type { Category } from "@/lib/types";

/** Opción especial de los selectores. */
const OTHER = "otra";
const NONE = "ninguna";

/**
 * Profesión elegida al crear el perfil: categoría → especialidad (si la categoría tiene).
 * category = OTHER: «No encuentro mi profesión» (la escribe); sub = OTHER: «No encuentro mi especialidad»;
 * sub = NONE: «Mi profesión no tiene especialidad».
 */
export type Profession = { category: string; sub: string; name: string; note: string };
export const emptyProfession: Profession = { category: "", sub: "", name: "", note: "" };

export type ResolvedProfession = {
  categoryIds: string[];
  requests: { parent_id: string | null; name: string; note: string }[];
  noSpecialty: boolean;
  headline: string;
};

/** Lo que se guarda: categorías que ya existen, solicitudes para el administrador y el titular que se arma solo. */
export function resolveProfession(all: Category[], p: Profession): ResolvedProfession | { error: string } {
  const name = p.name.trim().replace(/\s+/g, " ");
  const note = p.note.trim().slice(0, 300);
  if (!p.category) return { error: "Elige tu profesión." };
  if (p.category === OTHER) {
    if (name.length < 2) return { error: "Escribe el nombre de tu profesión." };
    return { categoryIds: [], requests: [{ parent_id: null, name: name.slice(0, 60), note }], noSpecialty: false, headline: name.slice(0, 100) };
  }
  const category = categoryById(all, p.category);
  if (!category) return { error: "Elige tu profesión." };
  const subs = childrenOf(all, category.id);
  if (!subs.length) return { categoryIds: [category.id], requests: [], noSpecialty: false, headline: category.name };
  if (!p.sub) return { error: "Elige tu especialidad, o «Mi profesión no tiene especialidad»." };
  if (p.sub === NONE) return { categoryIds: [category.id], requests: [], noSpecialty: true, headline: category.name };
  if (p.sub === OTHER) {
    if (name.length < 2) return { error: "Escribe el nombre de tu especialidad." };
    return {
      categoryIds: [category.id],
      requests: [{ parent_id: category.id, name: name.slice(0, 60), note }],
      noSpecialty: false,
      headline: `${category.name} · ${name}`.slice(0, 100),
    };
  }
  const sub = categoryById(all, p.sub);
  if (!sub) return { error: "Elige tu especialidad." };
  return { categoryIds: [category.id, sub.id], requests: [], noSpecialty: false, headline: `${category.name} · ${sub.name}`.slice(0, 100) };
}

/** Selector de profesión: categoría y, solo si tiene subcategorías, especialidad. Con opción para escribirla si no aparece. */
export function ProfessionPicker({ value, onChange }: { value: Profession; onChange: (value: Profession) => void }) {
  const categories = useCategories();
  const subs = value.category && value.category !== OTHER ? childrenOf(categories, value.category) : [];
  const typing = value.category === OTHER || value.sub === OTHER;
  const parent = categoryById(categories, value.category);

  return (
    <div className="flex flex-col gap-3">
      <label className="label">
        ¿A qué te dedicas?
        <select className="input" value={value.category} onChange={(event) => onChange({ ...emptyProfession, category: event.target.value })}>
          <option value="">Elige tu profesión…</option>
          {topCategories(categories).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={OTHER}>No encuentro mi profesión</option>
        </select>
      </label>

      {subs.length > 0 && (
        <label className="label">
          Especialidad
          <select className="input" value={value.sub} onChange={(event) => onChange({ ...value, sub: event.target.value, name: "", note: "" })}>
            <option value="">Elige tu especialidad…</option>
            {subs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value={NONE}>Mi profesión no tiene especialidad</option>
            <option value={OTHER}>No encuentro mi especialidad</option>
          </select>
          <span className="text-xs font-normal text-muted">
            Por ejemplo, en {parent?.name ?? "Abogados"}: {subs.slice(0, 3).map((s) => s.name).join(", ")}…
          </span>
        </label>
      )}

      {typing && (
        <div className="flex flex-col gap-3 rounded-xl border border-dashed border-line p-3">
          <p className="text-sm text-muted">
            {value.category === OTHER
              ? "Escríbela y la agregamos. Mientras la revisamos, tu perfil ya se puede crear."
              : `Escribe tu especialidad dentro de ${parent?.name ?? "tu profesión"} y la agregamos.`}
          </p>
          <label className="label">
            {value.category === OTHER ? "Tu profesión" : "Tu especialidad"}
            <input
              className="input"
              maxLength={60}
              value={value.name}
              onChange={(event) => onChange({ ...value, name: event.target.value })}
              placeholder={value.category === OTHER ? "Ej.: Reparación de celulares" : "Ej.: Agrario"}
            />
          </label>
          <label className="label">
            ¿Qué haces? (opcional)
            <input
              className="input"
              maxLength={300}
              value={value.note}
              onChange={(event) => onChange({ ...value, note: event.target.value })}
              placeholder="Ej.: Reparación de celulares — arreglo pantallas y baterías de celulares y tablets"
            />
          </label>
        </div>
      )}
    </div>
  );
}
