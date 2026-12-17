"use client";

import { Plus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Modal, PageHeader, Spinner } from "@/components/ui";
import { loadPlans } from "@/lib/catalog";
import { money } from "@/lib/format";
import { dbError, supabase } from "@/lib/supabase";
import type { Plan } from "@/lib/types";

const empty: Plan = { id: "", name: "", price_mxn: 0, billing_interval: "month", search_boost: 0, features: [], active: true, sort: 0 };

/** Planes de los profesionales. search_boost > 0 = aparece antes que los gratuitos (mayor primero). */
export default function Plans() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<{ plan: Plan; isNew: boolean } | null>(null);

  const load = useCallback(async () => {
    const [list, pros] = await Promise.all([loadPlans(), supabase().from("pros").select("plan, plan_until").limit(100000)]);
    const now = new Date();
    const c: Record<string, number> = {};
    for (const p of pros.data ?? []) {
      const plan = p.plan !== "free" && p.plan_until && new Date(p.plan_until) <= now ? "free" : p.plan;
      c[plan] = (c[plan] ?? 0) + 1;
    }
    setCounts(c);
    setPlans(list);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  return (
    <>
      <PageHeader
        title="Planes"
        subtitle="Lo que pagan los profesionales. Hoy el único beneficio real es salir primero en la búsqueda (prioridad > 0) con la insignia «Destacado»; las características son el texto de la página de precios."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEdit({ plan: { ...empty, sort: (plans?.length ?? 0) + 1 }, isNew: true })}>
            <Plus className="size-4" /> Nuevo plan
          </button>
        }
      />
      {!plans ? (
        <Spinner />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <section key={p.id} className={`card flex flex-col gap-2 ${p.active ? "" : "opacity-60"}`}>
              <div className="flex items-baseline justify-between gap-2">
                <h2>{p.name}</h2>
                <span className="text-xs text-muted">{p.id}</span>
              </div>
              <p className="text-2xl font-bold">
                {money(p.price_mxn)} <span className="text-sm font-normal text-muted">/ {p.billing_interval === "year" ? "año" : "mes"}</span>
              </p>
              <p className="flex flex-wrap gap-1">
                <span className={`pill ${p.search_boost > 0 ? "pill-brand" : ""}`}>Prioridad en búsqueda: {p.search_boost}</span>
                {!p.active && <span className="pill">Inactivo</span>}
                <span className="pill">{counts[p.id] ?? 0} profesionales</span>
              </p>
              <ul className="list-disc pl-5 text-sm text-muted">
                {p.features.map((f) => (
                  <li key={f}>{f}</li>
                ))}
              </ul>
              <button type="button" className="btn btn-sm mt-auto self-start" onClick={() => setEdit({ plan: p, isNew: false })}>
                Editar
              </button>
            </section>
          ))}
        </div>
      )}
      {edit && (
        <Editor
          {...edit}
          onClose={() => setEdit(null)}
          onSaved={async () => {
            setEdit(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Editor({ plan, isNew, onClose, onSaved }: { plan: Plan; isNew: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const [p, setP] = useState(plan);
  const [features, setFeatures] = useState(plan.features.join("\n"));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isFree = p.id === "free";

  return (
    <Modal title={isNew ? "Nuevo plan" : `Editar ${plan.name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          if (!/^[a-z0-9_]{2,30}$/.test(p.id)) return setError("El identificador lleva minúsculas, números o guion bajo (2 a 30).");
          if (p.name.trim().length < 2) return setError("Escribe un nombre.");
          setBusy(true);
          const values = {
            ...p,
            name: p.name.trim(),
            features: features
              .split("\n")
              .map((f) => f.trim())
              .filter(Boolean),
          };
          const db = supabase().from("plans");
          const { error } = isNew ? await db.insert(values) : await db.update(values).eq("id", plan.id);
          setBusy(false);
          if (error) return setError(/duplicate/.test(error.message) ? "Ya existe un plan con ese identificador." : dbError(error));
          await onSaved();
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            Identificador
            <input className="input" value={p.id} disabled={!isNew} onChange={(e) => setP({ ...p, id: e.target.value.toLowerCase() })} />
          </label>
          <label className="label">
            Nombre
            <input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} />
          </label>
          <label className="label">
            Precio (MXN)
            <input
              className="input"
              type="number"
              min={0}
              step="0.01"
              disabled={isFree}
              value={p.price_mxn}
              onChange={(e) => setP({ ...p, price_mxn: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="label">
            Cobro
            <select className="input" value={p.billing_interval} disabled={isFree} onChange={(e) => setP({ ...p, billing_interval: e.target.value as Plan["billing_interval"] })}>
              <option value="month">Mensual</option>
              <option value="year">Anual</option>
            </select>
          </label>
          <label className="label">
            Prioridad en búsqueda (0 = normal)
            <input className="input" type="number" min={0} value={p.search_boost} onChange={(e) => setP({ ...p, search_boost: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
          <label className="label">
            Orden
            <input className="input" type="number" value={p.sort} onChange={(e) => setP({ ...p, sort: Number(e.target.value) || 0 })} />
          </label>
        </div>
        <label className="label">
          Características (una por línea)
          <textarea className="input" rows={5} value={features} onChange={(e) => setFeatures(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.active} disabled={isFree} onChange={(e) => setP({ ...p, active: e.target.checked })} /> Activo (se ofrece en la página de
          precios)
        </label>
        {!isNew && <p className="text-xs text-muted">Cambiar el precio aplica a los cobros nuevos de Stripe; las suscripciones ya hechas siguen con su precio.</p>}
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          Guardar
        </button>
      </form>
    </Modal>
  );
}
