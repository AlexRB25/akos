"use client";

import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CategoryIcon, IconPicker } from "@/components/CategoryIcon";
import { ActionButton, Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { loadCategories } from "@/lib/catalog";
import { dbError, mediaUrl, must, removeImage, supabase, uploadImage } from "@/lib/supabase";
import type { Category } from "@/lib/types";

const slugify = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);

type Draft = { id?: string; parent_id: string | null; name: string; name_en: string; names: Record<string, string>; slug: string; icon: string; image_path: string; sort: number; active: boolean; requires_license: boolean };

/** Árbol de categorías → subcategorías (solo dos niveles). */
export default function Categories() {
  const [cats, setCats] = useState<Category[] | null>(null);
  const [usage, setUsage] = useState<Record<string, number>>({});
  const [draft, setDraft] = useState<Draft | null>(null);
  const [closed, setClosed] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    const [list, links] = await Promise.all([loadCategories(), supabase().from("pro_categories").select("category_id").limit(100000)]);
    const count: Record<string, number> = {};
    for (const l of links.data ?? []) count[l.category_id] = (count[l.category_id] ?? 0) + 1;
    setUsage(count);
    setCats(list);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  const parents = useMemo(() => (cats ?? []).filter((c) => !c.parent_id), [cats]);
  const childrenOf = useCallback((id: string) => (cats ?? []).filter((c) => c.parent_id === id), [cats]);

  /** Profesionales distintos no se pueden contar desde aquí sin otra consulta; se suman los enlaces. */
  const used = (c: Category) => (usage[c.id] ?? 0) + (c.parent_id ? 0 : childrenOf(c.id).reduce((s, x) => s + (usage[x.id] ?? 0), 0));

  /** Intercambia el orden con la vecina (de la misma lista). */
  const move = async (list: Category[], index: number, dir: -1 | 1) => {
    const a = list[index];
    const b = list[index + dir];
    if (!a || !b) return;
    // Si tienen el mismo sort se renumera toda la lista.
    const ordered = [...list];
    ordered[index] = b;
    ordered[index + dir] = a;
    await Promise.all(ordered.map((c, i) => (c.sort === i + 1 ? null : must(supabase().from("categories").update({ sort: i + 1 }).eq("id", c.id)))));
    await load();
  };

  const remove = async (c: Category) => {
    const subs = c.parent_id ? 0 : childrenOf(c.id).length;
    const n = used(c);
    const msg = [
      `¿Borrar «${c.name}»?`,
      subs ? `Se borrarán también sus ${subs} subcategorías.` : "",
      n ? `${n} profesional(es) la tienen asignada y la perderán (sus servicios quedan sin categoría).` : "Ningún profesional la usa.",
      "Si solo quieres esconderla, mejor desactívala.",
    ]
      .filter(Boolean)
      .join("\n");
    if (!window.confirm(msg)) return;
    await must(supabase().from("categories").delete().eq("id", c.id));
    await load();
  };

  const toggle = async (c: Category) => {
    await must(supabase().from("categories").update({ active: !c.active }).eq("id", c.id));
    await load();
  };

  const newDraft = (parent: Category | null): Draft => ({
    parent_id: parent?.id ?? null,
    name: "",
    name_en: "",
    names: {},
    slug: "",
    icon: "",
    image_path: "",
    sort: (parent ? childrenOf(parent.id) : parents).reduce((m, c) => Math.max(m, c.sort), 0) + 1,
    active: true,
    requires_license: false,
  });

  const toggleLicense = async (c: Category) => {
    await must(supabase().from("categories").update({ requires_license: !c.requires_license }).eq("id", c.id));
    await load();
  };

  const row = (c: Category, list: Category[], index: number) => (
    <div className={`flex flex-wrap items-center gap-2 py-2 ${c.active ? "" : "opacity-50"}`}>
      {c.image_path ? (
        // eslint-disable-next-line @next/next/no-img-element -- imágenes del bucket de Supabase
        <img src={mediaUrl(c.image_path) ?? ""} alt="" className="size-7 rounded-md object-cover" />
      ) : (
        <CategoryIcon name={c.icon} className="size-4 text-brand" />
      )}
      <span className="font-medium">{c.name}</span>
      <span className="text-xs text-muted">{c.slug}</span>
      {!c.active && <span className="pill">Inactiva</span>}
      <span className="pill">{used(c)} prof.</span>
      {!c.parent_id ? (
        <label className="flex cursor-pointer items-center gap-1 text-xs text-muted" title="Al registrarse en esta categoría o sus subcategorías se pide cédula o certificado">
          <input type="checkbox" checked={c.requires_license} onChange={() => void toggleLicense(c)} /> Pide cédula o certificado
        </label>
      ) : (
        cats?.find((x) => x.id === c.parent_id)?.requires_license && <span className="pill pill-brand">Pide cédula (heredado)</span>
      )}
      <span className="ml-auto flex items-center gap-1">
        <button type="button" className="btn btn-sm px-2" disabled={index === 0} onClick={() => move(list, index, -1)} aria-label="Subir">
          <ArrowUp className="size-3.5" />
        </button>
        <button type="button" className="btn btn-sm px-2" disabled={index === list.length - 1} onClick={() => move(list, index, 1)} aria-label="Bajar">
          <ArrowDown className="size-3.5" />
        </button>
        <ActionButton className="btn btn-sm" onAction={() => toggle(c)}>
          {c.active ? "Desactivar" : "Activar"}
        </ActionButton>
        <button
          type="button"
          className="btn btn-sm px-2"
          aria-label="Editar"
          onClick={() => setDraft({ id: c.id, parent_id: c.parent_id, name: c.name, name_en: c.names?.en ?? "", names: c.names ?? {}, slug: c.slug, icon: c.icon, image_path: c.image_path ?? "", sort: c.sort, active: c.active, requires_license: c.requires_license })}
        >
          <Pencil className="size-3.5" />
        </button>
        <ActionButton className="btn btn-sm btn-danger px-2" onAction={() => remove(c)}>
          <Trash2 className="size-3.5" />
        </ActionButton>
      </span>
    </div>
  );

  return (
    <>
      <PageHeader
        title="Categorías"
        subtitle="Lo que buscan los usuarios. Dos niveles: categoría (Abogados) y subcategoría (Penal, Familiar…). Al buscar una categoría salen también los de sus subcategorías. «Pide cédula o certificado» se marca en la categoría y lo heredan sus subcategorías."
        actions={
          <>
            <Link href="/solicitudes" className="btn">
              Solicitudes de profesionales
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => setDraft(newDraft(null))}>
              <Plus className="size-4" /> Nueva categoría
            </button>
          </>
        }
      />
      {!cats ? (
        <Spinner />
      ) : parents.length === 0 ? (
        <Empty title="Sin categorías" />
      ) : (
        <div className="flex flex-col gap-3">
          {parents.map((p, i) => {
            const subs = childrenOf(p.id);
            const isOpen = !closed.has(p.id);
            return (
              <section key={p.id} className="card py-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    className="cursor-pointer p-1 text-muted"
                    aria-label={isOpen ? "Cerrar" : "Abrir"}
                    onClick={() => setClosed((s) => (s.has(p.id) ? new Set([...s].filter((x) => x !== p.id)) : new Set([...s, p.id])))}
                  >
                    {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}
                  </button>
                  <div className="flex-1">{row(p, parents, i)}</div>
                </div>
                {isOpen && (
                  <div className="ml-8 border-l border-line pl-4">
                    {subs.map((s, j) => (
                      <div key={s.id} className="border-b border-line/60 last:border-0">
                        {row(s, subs, j)}
                      </div>
                    ))}
                    <button type="button" className="my-2 inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-brand" onClick={() => setDraft(newDraft(p))}>
                      <Plus className="size-3.5" /> Subcategoría en {p.name}
                    </button>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      {draft && cats && (
        <Editor
          draft={draft}
          parents={parents.filter((p) => p.id !== draft.id)}
          hasChildren={Boolean(draft.id && childrenOf(draft.id).length)}
          onClose={() => setDraft(null)}
          onSaved={async () => {
            setDraft(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Editor({ draft, parents, hasChildren, onClose, onSaved }: { draft: Draft; parents: Category[]; hasChildren: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const [d, setD] = useState(draft);
  const [slugTouched, setSlugTouched] = useState(Boolean(draft.id));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(mediaUrl(draft.image_path));

  return (
    <Modal title={draft.id ? "Editar" : d.parent_id ? "Nueva subcategoría" : "Nueva categoría"} onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          if (d.name.trim().length < 2) return setError("Escribe un nombre.");
          if (!/^[a-z0-9-]{2,60}$/.test(d.slug)) return setError("El identificador solo lleva minúsculas, números y guiones (2 a 60).");
          setBusy(true);
          let uploaded: string | null = null;
          if (file) {
            try {
              uploaded = await uploadImage(file, "categoria");
            } catch (caught) {
              setBusy(false);
              return setError(caught instanceof Error ? caught.message : String(caught));
            }
          }
          const image_path = uploaded ?? (preview ? d.image_path : "");
          const values = {
            parent_id: d.parent_id,
            name: d.name.trim(),
            slug: d.slug,
            icon: d.icon.trim(),
            image_path,
            sort: d.sort,
            active: d.active,
            requires_license: d.parent_id ? false : d.requires_license,
            // Solo si cambió el inglés (la columna names llega con el SQL de idiomas).
            ...(d.name_en.trim() !== (draft.names.en ?? "") ? { names: { ...draft.names, en: d.name_en.trim() } } : {}),
          };
          const db = supabase().from("categories");
          const { error } = d.id ? await db.update(values).eq("id", d.id) : await db.insert(values);
          setBusy(false);
          if (error) {
            if (uploaded) await removeImage(uploaded);
            return setError(/duplicate/.test(error.message) ? "Ya existe una categoría con ese identificador." : dbError(error));
          }
          if (draft.image_path && draft.image_path !== image_path) await removeImage(draft.image_path);
          await onSaved();
        }}
      >
        <label className="label">
          Nombre
          <input
            className="input"
            value={d.name}
            autoFocus
            onChange={(e) => setD({ ...d, name: e.target.value, slug: slugTouched ? d.slug : slugify(e.target.value) })}
          />
        </label>
        <label className="label">
          Nombre en inglés (la app lo muestra si el teléfono o el usuario eligen inglés)
          <input
            className="input"
            value={d.name_en}
            placeholder={d.name ? `Vacío = «${d.name}»` : ""}
            onChange={(e) => setD({ ...d, name_en: e.target.value })}
          />
        </label>
        <label className="label">
          Identificador (para enlaces, no se ve)
          <input
            className="input"
            value={d.slug}
            onChange={(e) => {
              setSlugTouched(true);
              setD({ ...d, slug: slugify(e.target.value) });
            }}
          />
        </label>
        <label className="label">
          Pertenece a
          <select
            className="input"
            value={d.parent_id ?? ""}
            disabled={hasChildren}
            onChange={(e) => setD({ ...d, parent_id: e.target.value || null })}
          >
            <option value="">— Es una categoría principal —</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {hasChildren && <span className="text-muted">Tiene subcategorías, así que no puede volverse subcategoría (solo hay dos niveles).</span>}
        </label>
        <div className="grid grid-cols-[1fr_auto] items-end gap-3">
          <label className="label">
            Ícono (nombre de lucide.dev, p. ej. scale, zap, cake)
            <input className="input" value={d.icon} onChange={(e) => setD({ ...d, icon: e.target.value.trim().toLowerCase() })} />
          </label>
          <span className="flex size-10 items-center justify-center rounded-xl bg-ink">
            <CategoryIcon name={d.icon} className="size-5 text-white" />
          </span>
        </div>
        <IconPicker value={d.icon} onChange={(icon) => setD({ ...d, icon })} />
        <div className="flex items-center gap-3">
          {preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- vista previa local o del bucket
            <img src={preview} alt="" className="size-16 rounded-xl object-cover" />
          ) : (
            <span className="flex size-16 items-center justify-center rounded-xl bg-paper text-xs text-muted">Sin imagen</span>
          )}
          <div className="flex flex-col gap-1 text-sm">
            <span className="font-medium">Imagen de la tarjeta en el inicio de la app</span>
            <span className="text-xs text-muted">Cuadrada se ve mejor. Sin imagen se muestra el ícono.</span>
            <div className="flex gap-2">
              <label className="btn btn-sm cursor-pointer">
                {preview ? "Cambiar" : "Subir imagen"}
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
              {preview && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setFile(null);
                    setPreview(null);
                  }}
                >
                  Quitar
                </button>
              )}
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            Orden
            <input className="input" type="number" value={d.sort} onChange={(e) => setD({ ...d, sort: Number(e.target.value) || 0 })} />
          </label>
          <label className="mt-5 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={d.active} onChange={(e) => setD({ ...d, active: e.target.checked })} /> Activa (se muestra)
          </label>
        </div>
        {!d.parent_id && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={d.requires_license} onChange={(e) => setD({ ...d, requires_license: e.target.checked })} />
            <span>
              Pide cédula o certificado
              <span className="block text-xs text-muted">Al registrarse aquí o en una de sus subcategorías se le pide subir su cédula o certificado (médicos, abogados…).</span>
            </span>
          </label>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          Guardar
        </button>
      </form>
    </Modal>
  );
}
