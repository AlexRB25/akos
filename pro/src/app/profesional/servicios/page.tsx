"use client";

import { ArrowDown, ArrowUp, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { categoryPath, useCategories } from "@/lib/catalog";
import { minutes, MODE_LABEL, priceLabel } from "@/lib/format";
import { useLoader } from "@/lib/hooks";
import { usage, usePlanLimit } from "@/lib/plan";
import { useSession } from "@/lib/session";
import { dbError, supabase } from "@/lib/supabase";
import type { Mode, PriceType, Pro, Service } from "@/lib/types";

export default function Services() {
  const { pro } = useSession();
  const [rows, setRows] = useState<Service[] | null>(null);
  const [editing, setEditing] = useState<Service | "new" | null>(null);
  const limit = usePlanLimit(pro?.id, "servicios");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("services").select("*").eq("pro_id", pro.id).order("sort").order("created_at");
    setRows((data ?? []) as Service[]);
  }, [pro]);

  useLoader(load);

  if (!pro || rows === null || limit === undefined) return <Spinner />;
  const full = limit !== null && rows.length >= limit;

  async function move(index: number, delta: number) {
    const list = [...rows!];
    const [item] = list.splice(index, 1);
    list.splice(index + delta, 0, item);
    await Promise.all(list.map((s, i) => supabase().from("services").update({ sort: i }).eq("id", s.id)));
    await load();
  }

  return (
    <>
      <PageHeader
        title="Servicios"
        subtitle={`Lo que tus clientes eligen al agendar. La duración aparta el tiempo en tu agenda. ${usage(rows.length, limit)} servicios${limit === null ? "" : " de tu plan"}.`}
        actions={
          <button type="button" className="btn btn-primary" disabled={full} onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Nuevo servicio
          </button>
        }
      />
      {full && (
        <p className="notice mb-4">
          {limit === 0 ? "Tu plan no incluye servicios." : `Llegaste a los ${limit} servicios de tu plan.`}{" "}
          <Link href="/profesional/plan" className="font-bold underline">
            Mejora tu plan
          </Link>{" "}
          para agregar más.
        </p>
      )}
      {rows.length === 0 ? (
        <Empty title="Agrega tu primer servicio">Sin servicios nadie puede agendar contigo. Ejemplo: «Consulta inicial · 60 min · $500».</Empty>
      ) : (
        <ul className="card divide-y divide-line p-0">
          {rows.map((s, i) => (
            <li key={s.id} className={`flex flex-wrap items-center gap-3 px-5 py-3 ${s.active ? "" : "opacity-50"}`}>
              <div className="flex flex-col">
                <button type="button" className="cursor-pointer text-muted disabled:opacity-30" disabled={i === 0} onClick={() => void move(i, -1)} aria-label="Subir">
                  <ArrowUp className="size-3.5" />
                </button>
                <button type="button" className="cursor-pointer text-muted disabled:opacity-30" disabled={i === rows.length - 1} onClick={() => void move(i, 1)} aria-label="Bajar">
                  <ArrowDown className="size-3.5" />
                </button>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {s.name} {!s.active && <span className="pill">Oculto</span>}
                </p>
                <p className="text-xs text-muted">
                  {minutes(s.duration_min)} · {s.modes.map((m) => MODE_LABEL[m]).join(", ")}
                </p>
              </div>
              <span className="font-bold">{priceLabel(s.price_type, s.price)}</span>
              <button type="button" className="btn btn-sm" onClick={() => setEditing(s)}>
                <Pencil className="size-3.5" /> Editar
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && (
        <ServiceModal
          pro={pro}
          service={editing === "new" ? null : editing}
          nextSort={rows.length}
          onClose={() => setEditing(null)}
          onDone={async () => {
            await load();
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

function ServiceModal({ pro, service, nextSort, onClose, onDone }: { pro: Pro; service: Service | null; nextSort: number; onClose: () => void; onDone: () => Promise<void> }) {
  const categories = useCategories();
  const [mine, setMine] = useState<string[]>([]);
  const [form, setForm] = useState({
    name: service?.name ?? "",
    description: service?.description ?? "",
    price_type: (service?.price_type ?? "fijo") as PriceType,
    price: service?.price !== null && service?.price !== undefined ? String(service.price) : "",
    duration_min: String(service?.duration_min ?? 60),
    modes: (service?.modes ?? pro.modes) as Mode[],
    category_id: service?.category_id ?? "",
    active: service?.active ?? true,
  });

  useEffect(() => {
    supabase()
      .from("pro_categories")
      .select("category_id")
      .eq("pro_id", pro.id)
      .then(({ data }) => setMine((data ?? []).map((row) => row.category_id as string)));
  }, [pro.id]);

  const toggleMode = (m: Mode) => {
    const next = form.modes.includes(m) ? form.modes.filter((x) => x !== m) : [...form.modes, m];
    if (next.length) setForm({ ...form, modes: next });
  };

  return (
    <Modal title={service ? "Editar servicio" : "Nuevo servicio"} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <label className="label">
          Nombre
          <input className="input" maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Consulta inicial" />
        </label>
        <label className="label">
          Descripción
          <textarea className="input" maxLength={1000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
        </label>
        <div className="label">
          Precio
          <div className="flex flex-wrap gap-2">
            {(["fijo", "desde", "cotizar"] as PriceType[]).map((t) => (
              <button key={t} type="button" className={`chip py-1 ${form.price_type === t ? "chip-on" : ""}`} onClick={() => setForm({ ...form, price_type: t })}>
                {t === "fijo" ? "Precio fijo" : t === "desde" ? "Desde" : "A cotizar"}
              </button>
            ))}
          </div>
          {form.price_type !== "cotizar" && (
            <input className="input" type="number" min={0} step="0.01" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} placeholder="MXN" />
          )}
        </div>
        <label className="label">
          Duración (minutos)
          <input className="input" type="number" min={10} max={720} step={5} value={form.duration_min} onChange={(event) => setForm({ ...form, duration_min: event.target.value })} />
        </label>
        <div className="label">
          Dónde lo das
          <div className="flex flex-wrap gap-2">
            {pro.modes.map((m) => (
              <button key={m} type="button" className={`chip py-1 ${form.modes.includes(m) ? "chip-on" : ""}`} onClick={() => toggleMode(m)}>
                {MODE_LABEL[m]}
              </button>
            ))}
          </div>
        </div>
        <label className="label">
          Categoría (opcional)
          <select className="input" value={form.category_id} onChange={(event) => setForm({ ...form, category_id: event.target.value })}>
            <option value="">—</option>
            {mine.map((id) => (
              <option key={id} value={id}>
                {categoryPath(categories, id)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={form.active} onChange={(event) => setForm({ ...form, active: event.target.checked })} /> Visible para agendar
        </label>
        <ActionButton
          className="btn btn-primary"
          onAction={async () => {
            const row = {
              pro_id: pro.id,
              name: form.name.trim(),
              description: form.description.trim(),
              price_type: form.price_type,
              price: form.price_type === "cotizar" ? null : Number(form.price),
              duration_min: Number(form.duration_min) || 60,
              modes: form.modes.filter((m) => pro.modes.includes(m)),
              category_id: form.category_id || null,
              active: form.active,
            };
            if (row.name.length < 2) throw new Error("Escribe el nombre del servicio.");
            if (form.price_type !== "cotizar" && (form.price === "" || !(Number(form.price) >= 0))) throw new Error("Escribe el precio.");
            const db = supabase();
            const { error } = service ? await db.from("services").update(row).eq("id", service.id) : await db.from("services").insert({ ...row, sort: nextSort });
            if (error) throw new Error(dbError(error));
            await onDone();
          }}
        >
          Guardar
        </ActionButton>
        {service && (
          <ActionButton
            className="btn btn-danger"
            confirm="¿Borrar este servicio? Las citas pasadas se conservan."
            onAction={async () => {
              const { error } = await supabase().from("services").delete().eq("id", service.id);
              if (error) throw new Error(dbError(error));
              await onDone();
            }}
          >
            Borrar servicio
          </ActionButton>
        )}
      </div>
    </Modal>
  );
}
