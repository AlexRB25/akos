"use client";

import { Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { ActionButton } from "./ui";
import { categoryById, topCategories, useCategories } from "@/lib/catalog";
import { useLoader } from "@/lib/hooks";
import { dbError, supabase } from "@/lib/supabase";
import type { CategoryRequest } from "@/lib/types";

const STATUS = {
  pendiente: { label: "En revisión", pill: "pill-warn" },
  aprobada: { label: "Agregada", pill: "pill-ok" },
  rechazada: { label: "No agregada", pill: "pill-bad" },
} as const;

/** Solicitudes de profesión o especialidad nueva del profesional, y formulario para pedir otra. */
export function CategoryRequests({ proId }: { proId: string }) {
  const categories = useCategories();
  const [rows, setRows] = useState<CategoryRequest[]>([]);
  const [parent, setParent] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const { data } = await supabase().from("category_requests").select("*").eq("pro_id", proId).order("created_at", { ascending: false });
    setRows((data ?? []) as CategoryRequest[]);
  }, [proId]);
  useLoader(load);

  return (
    <div className="flex flex-col gap-3 border-t border-line pt-3">
      <div>
        <h3 className="font-semibold">¿No encuentras tu profesión o especialidad?</h3>
        <p className="text-sm text-muted">Escríbela y el equipo de Akos la agrega. Te avisamos cuando quede.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label">
          Es…
          <select className="input" value={parent} onChange={(event) => setParent(event.target.value)}>
            <option value="">Una profesión nueva</option>
            {topCategories(categories).map((c) => (
              <option key={c.id} value={c.id}>
                Una especialidad de {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="label">
          Nombre
          <input className="input" maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder={parent ? "Ej.: Agrario" : "Ej.: Reparación de celulares"} />
        </label>
      </div>
      <label className="label">
        ¿Qué haces? (opcional)
        <input
          className="input"
          maxLength={300}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ej.: Reparación de celulares — arreglo pantallas y baterías de celulares y tablets"
        />
      </label>
      <ActionButton
        className="btn self-start"
        onAction={async () => {
          if (name.trim().length < 2) throw new Error("Escribe el nombre.");
          const { error } = await supabase()
            .from("category_requests")
            .insert({ pro_id: proId, parent_id: parent || null, name: name.trim().slice(0, 60), note: note.trim().slice(0, 300) });
          if (error) throw new Error(dbError(error));
          setName("");
          setNote("");
          await load();
        }}
      >
        Pedir que la agreguen
      </ActionButton>

      {rows.length > 0 && (
        <ul className="flex flex-col gap-2">
          {rows.map((r) => {
            const where = categoryById(categories, r.parent_id);
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line px-3 py-2 text-sm">
                <span className="font-semibold">{where ? `${where.name} · ${r.name}` : r.name}</span>
                <span className={`pill ${STATUS[r.status].pill}`}>{STATUS[r.status].label}</span>
                {r.admin_note && <span className="text-xs text-muted">{r.admin_note}</span>}
                {r.status === "pendiente" && (
                  <ActionButton
                    className="btn btn-sm ml-auto"
                    confirm="¿Quitar esta solicitud?"
                    onAction={async () => {
                      const { error } = await supabase().from("category_requests").delete().eq("id", r.id);
                      if (error) throw new Error(dbError(error));
                      await load();
                    }}
                  >
                    <Trash2 className="size-3.5" /> Quitar
                  </ActionButton>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
