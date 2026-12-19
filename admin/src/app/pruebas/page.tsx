"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActionButton, Avatar, Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { loadSettings, TRIAL_LABEL, TRIAL_PILL, trialDaysLeft, trialState, type TrialState } from "@/lib/catalog";
import { dateShort, one } from "@/lib/format";
import { dbError, supabase } from "@/lib/supabase";
import type { AppSettings, Pro, TrialExtension } from "@/lib/types";

type ProLite = Pick<Pro, "id" | "name" | "headline" | "avatar_path" | "plan" | "plan_until" | "trial_until" | "timezone" | "created_at" | "credits">;
type Ext = TrialExtension & { pro: ProLite | ProLite[] | null };
type Filter = "todos" | TrialState;

const FILTERS: [Filter, string][] = [
  ["todos", "Todos"],
  ["pronto", "Vence pronto"],
  ["vencida", "Vencida"],
  ["prueba", "En prueba"],
  ["pago", "De pago"],
  ["sin_vencimiento", "Sin vencimiento"],
];

const PRO_FIELDS = "id, name, headline, avatar_path, plan, plan_until, trial_until, timezone, created_at, credits";

/** Prueba gratis: solicitudes de extensión, extensión general y estado de cada profesional. */
export default function Trials() {
  const [exts, setExts] = useState<Ext[] | null>(null);
  const [pros, setPros] = useState<ProLite[] | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [filter, setFilter] = useState<Filter>("todos");
  const [acting, setActing] = useState<{ ext: Ext; approve: boolean } | null>(null);

  const load = useCallback(async () => {
    const db = supabase();
    const [e, p, s] = await Promise.all([
      db.from("trial_extensions").select(`*, pro:pros(${PRO_FIELDS})`).eq("status", "pendiente").order("created_at"),
      db.from("pros").select(PRO_FIELDS).order("trial_until", { ascending: true, nullsFirst: false }).limit(2000),
      loadSettings(),
    ]);
    setExts((e.data ?? []) as Ext[]);
    setPros((p.data ?? []) as ProLite[]);
    setSettings(s);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  const list = useMemo(() => (pros ?? []).filter((p) => filter === "todos" || trialState(p) === filter), [pros, filter]);
  const tally = useMemo(() => {
    const t: Record<string, number> = {};
    for (const p of pros ?? []) t[trialState(p)] = (t[trialState(p)] ?? 0) + 1;
    return t;
  }, [pros]);

  return (
    <>
      <PageHeader
        title="Pruebas gratis"
        subtitle={
          settings
            ? settings.trial_days > 0
              ? `Cada profesional nuevo tiene ${settings.trial_days} días gratis; al vencer deja de salir en el mapa hasta que pague un plan, canjee créditos o le den más días. Se cambia en Planes.`
              : "La prueba está apagada (0 días): los profesionales nuevos tienen el plan gratis sin vencimiento. Se cambia en Planes."
            : undefined
        }
      />
      {!exts || !pros ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-8">
          <section>
            <h2 className="mb-3">Solicitudes de extensión</h2>
            {exts.length === 0 ? (
              <Empty title="No hay solicitudes pendientes">Los profesionales pueden pedir más días desde la página de su plan.</Empty>
            ) : (
              <div className="card divide-y divide-line p-0">
                {exts.map((x) => {
                  const pro = one(x.pro);
                  return (
                    <div key={x.id} className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
                      <Avatar path={pro?.avatar_path} name={pro?.name ?? "?"} size={36} />
                      <div className="min-w-0 flex-1">
                        <Link href={`/profesionales?id=${x.pro_id}`} className="font-semibold hover:text-brand">
                          {pro?.name ?? "Profesional"}
                        </Link>
                        <p className="text-xs text-muted">
                          Pidió el {dateShort(x.created_at)} ·{" "}
                          {pro?.trial_until ? `prueba hasta el ${dateShort(pro.trial_until, pro.timezone)}` : "sin vencimiento"}
                          {pro && <span className={`pill ml-1 ${TRIAL_PILL[trialState(pro)]}`}>{TRIAL_LABEL[trialState(pro)]}</span>}
                        </p>
                        {x.reason && <p className="mt-1">«{x.reason}»</p>}
                      </div>
                      <button type="button" className="btn btn-sm btn-primary" onClick={() => setActing({ ext: x, approve: true })}>
                        Aprobar
                      </button>
                      <button type="button" className="btn btn-sm btn-danger" onClick={() => setActing({ ext: x, approve: false })}>
                        Rechazar
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <GeneralExtension onDone={load} />

          <section>
            <h2 className="mb-3">Profesionales</h2>
            <div className="mb-3 flex flex-wrap gap-2">
              {FILTERS.map(([key, label]) => (
                <button key={key} type="button" className={`chip text-xs ${filter === key ? "chip-on" : ""}`} onClick={() => setFilter(key)}>
                  {label} ({key === "todos" ? pros.length : (tally[key] ?? 0)})
                </button>
              ))}
            </div>
            {list.length === 0 ? (
              <Empty title="Nadie en este estado" />
            ) : (
              <div className="card overflow-x-auto p-0">
                <table className="table">
                  <thead>
                    <tr>
                      <th>Profesional</th>
                      <th>Estado</th>
                      <th>Prueba hasta</th>
                      <th>Créditos</th>
                      <th>Alta</th>
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((p) => {
                      const state = trialState(p);
                      const left = p.trial_until ? trialDaysLeft(p.trial_until) : null;
                      return (
                        <tr key={p.id}>
                          <td>
                            <Link href={`/profesionales?id=${p.id}`} className="flex items-center gap-2 hover:text-brand">
                              <Avatar path={p.avatar_path} name={p.name} size={28} />
                              <span className="font-medium">{p.name}</span>
                            </Link>
                          </td>
                          <td>
                            <span className={`pill ${TRIAL_PILL[state]}`}>{TRIAL_LABEL[state]}</span>
                          </td>
                          <td className="text-xs whitespace-nowrap">
                            {p.trial_until ? (
                              <>
                                {dateShort(p.trial_until, p.timezone)}{" "}
                                <span className="text-muted">{left !== null && (left >= 0 ? `(${left} días)` : `(hace ${-left} días)`)}</span>
                              </>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td className="text-xs">{p.credits}</td>
                          <td className="text-xs whitespace-nowrap">{dateShort(p.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
      {acting && (
        <Resolve
          {...acting}
          onClose={() => setActing(null)}
          onDone={async () => {
            setActing(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Resolve({ ext, approve, onClose, onDone }: { ext: Ext; approve: boolean; onClose: () => void; onDone: () => Promise<void> }) {
  const [days, setDays] = useState(15);
  const [note, setNote] = useState("");
  const pro = one(ext.pro);
  return (
    <Modal title={approve ? "Dar más días de prueba" : "Rechazar extensión"} onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          <strong>{pro?.name}</strong>
          {ext.reason && <span className="block text-muted">«{ext.reason}»</span>}
        </p>
        {approve && (
          <label className="label">
            Días
            <input className="input w-28" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.min(365, Math.max(1, Number(e.target.value) || 1)))} />
            <span className="text-muted">Se suman desde hoy si ya venció, o desde su fecha de fin si sigue vigente.</span>
          </label>
        )}
        <label className="label">
          Nota para el profesional (opcional)
          <input className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <ActionButton
          className={`btn ${approve ? "btn-primary" : "btn-danger"}`}
          onAction={async () => {
            const { error } = await supabase().rpc("resolve_trial_extension", { p_id: ext.id, p_approve: approve, p_days: days, p_note: note.trim() });
            if (error) throw new Error(dbError(error));
            await onDone();
          }}
        >
          {approve ? `Dar ${days} días` : "Rechazar"}
        </ActionButton>
      </div>
    </Modal>
  );
}

function GeneralExtension({ onDone }: { onDone: () => Promise<void> }) {
  const [days, setDays] = useState(15);
  const [onlyExpired, setOnlyExpired] = useState(false);
  const [msg, setMsg] = useState("");
  return (
    <section>
      <h2>Extensión general</h2>
      <p className="mb-3 text-sm text-muted">
        Suma días a todos los profesionales en prueba (no a los de pago ni a los que no vencen). Útil al arranque, mientras todavía no hay usuarios.
      </p>
      <div className="card flex flex-wrap items-end gap-3">
        <label className="label">
          Días
          <input className="input w-24" type="number" min={1} max={365} value={days} onChange={(e) => setDays(Math.min(365, Math.max(1, Number(e.target.value) || 1)))} />
        </label>
        <label className="mb-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onlyExpired} onChange={(e) => setOnlyExpired(e.target.checked)} /> Solo a los que ya vencieron
        </label>
        <ActionButton
          className="btn btn-primary"
          confirm={`¿Sumar ${days} días de prueba a ${onlyExpired ? "los profesionales con la prueba vencida" : "todos los profesionales en prueba"}? A cada uno le llega un aviso.`}
          onAction={async () => {
            setMsg("");
            const { data, error } = await supabase().rpc("extend_trials", { p_days: days, p_only_expired: onlyExpired });
            if (error) throw new Error(dbError(error));
            setMsg(`Listo: ${data ?? 0} profesionales recibieron ${days} días más.`);
            await onDone();
          }}
        >
          Dar {days} días
        </ActionButton>
        {msg && <span className="text-sm text-money">{msg}</span>}
      </div>
    </section>
  );
}
