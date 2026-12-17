"use client";

import { Plus, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { ActionButton, PageHeader, Spinner } from "@/components/ui";
import { dateTime, hhmm, WEEKDAYS, zonedInstant } from "@/lib/format";
import { useLoader } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { dbError, supabase } from "@/lib/supabase";
import type { ProHour, TimeOff } from "@/lib/types";

type Range = { starts: string; ends: string };
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const NOTICE = [
  [0, "Sin mínimo"],
  [60, "1 hora"],
  [120, "2 horas"],
  [240, "4 horas"],
  [720, "12 horas"],
  [1440, "1 día"],
  [2880, "2 días"],
] as const;
const STEPS = [10, 15, 20, 30, 45, 60, 90, 120];
const ZONES = ["America/Mexico_City", "America/Cancun", "America/Merida", "America/Monterrey", "America/Chihuahua", "America/Mazatlan", "America/Hermosillo", "America/Tijuana"];

export default function Hours() {
  const { pro, reload } = useSession();
  const [week, setWeek] = useState<Range[][] | null>(null);
  const [off, setOff] = useState<TimeOff[]>([]);
  // El layout solo muestra esta página cuando el perfil ya cargó.
  const [settings, setSettings] = useState(() => ({
    auto_accept: pro?.auto_accept ?? false,
    min_notice_min: pro?.min_notice_min ?? 120,
    max_days_ahead: pro?.max_days_ahead ?? 60,
    slot_step_min: pro?.slot_step_min ?? 30,
    timezone: pro?.timezone ?? "America/Mexico_City",
  }));
  const [newOff, setNewOff] = useState({ from: "", to: "", reason: "" });
  const [saved, setSaved] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const db = supabase();
    const [h, t] = await Promise.all([
      db.from("pro_hours").select("*").eq("pro_id", pro.id).order("starts"),
      db.from("time_off").select("*").eq("pro_id", pro.id).gte("ends_at", new Date().toISOString()).order("starts_at"),
    ]);
    const rows = (h.data ?? []) as ProHour[];
    setWeek(WEEKDAYS.map((_, day) => rows.filter((r) => r.weekday === day).map((r) => ({ starts: hhmm(r.starts), ends: hhmm(r.ends) }))));
    setOff((t.data ?? []) as TimeOff[]);
  }, [pro]);

  useLoader(load);

  if (!pro || !week) return <Spinner />;

  const setDay = (day: number, ranges: Range[]) => {
    setSaved("");
    setWeek(week.map((r, i) => (i === day ? ranges : r)));
  };

  async function saveWeek() {
    for (const [day, ranges] of week!.entries()) {
      for (const r of ranges) if (!(r.starts < r.ends)) throw new Error(`${WEEKDAYS[day]}: la hora de inicio debe ser antes que la de fin.`);
      const sorted = [...ranges].sort((a, b) => a.starts.localeCompare(b.starts));
      for (let i = 1; i < sorted.length; i++) if (sorted[i].starts < sorted[i - 1].ends) throw new Error(`${WEEKDAYS[day]}: hay horarios encimados.`);
    }
    const db = supabase();
    const { error } = await db.from("pro_hours").delete().eq("pro_id", pro!.id);
    if (error) throw new Error(dbError(error));
    const rows = week!.flatMap((ranges, weekday) => ranges.map((r) => ({ pro_id: pro!.id, weekday, starts: r.starts, ends: r.ends })));
    if (rows.length) {
      const { error: insertError } = await db.from("pro_hours").insert(rows);
      if (insertError) throw new Error(dbError(insertError));
    }
    setSaved("horario");
    await load();
  }

  return (
    <>
      <PageHeader title="Horarios y agenda" subtitle="Tus clientes solo pueden agendar dentro de estos horarios." />
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <section className="card flex flex-col gap-3">
          <h2>Horario semanal</h2>
          <p className="text-sm text-muted">Agrega varios rangos en un día para dejar tu hora de comida libre.</p>
          {ORDER.map((day) => (
            <div key={day} className="flex flex-wrap items-start gap-3 border-b border-line/60 pb-3 last:border-0">
              <span className="w-24 pt-2 text-sm font-semibold">{WEEKDAYS[day]}</span>
              <div className="flex flex-1 flex-col gap-2">
                {week[day].length === 0 && <span className="pt-2 text-sm text-muted">Cerrado</span>}
                {week[day].map((r, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <input type="time" className="input w-32" value={r.starts} onChange={(event) => setDay(day, week[day].map((x, j) => (j === i ? { ...x, starts: event.target.value } : x)))} />
                    <span className="text-muted">a</span>
                    <input type="time" className="input w-32" value={r.ends} onChange={(event) => setDay(day, week[day].map((x, j) => (j === i ? { ...x, ends: event.target.value } : x)))} />
                    <button type="button" className="cursor-pointer text-muted hover:text-bad" aria-label="Quitar" onClick={() => setDay(day, week[day].filter((_, j) => j !== i))}>
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  const last = week[day][week[day].length - 1];
                  setDay(day, [...week[day], last ? { starts: last.ends < "20:00" ? "16:00" : last.ends, ends: "20:00" } : { starts: "09:00", ends: "18:00" }]);
                }}
              >
                <Plus className="size-3.5" /> Rango
              </button>
            </div>
          ))}
          <div className="flex items-center gap-3">
            <ActionButton className="btn btn-primary" onAction={saveWeek}>
              Guardar horario
            </ActionButton>
            {saved === "horario" && <span className="text-sm font-semibold text-money">Guardado</span>}
          </div>
        </section>

        <div className="flex flex-col gap-4">
          <section className="card flex flex-col gap-3">
            <h2>Cómo recibes citas</h2>
            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={settings.auto_accept} onChange={(event) => setSettings({ ...settings, auto_accept: event.target.checked })} />
              <span>
                <span className="font-semibold">Aceptar citas automáticamente</span>
                <span className="block text-xs text-muted">Si lo desactivas, cada cita llega como solicitud y tienes hasta 24 h (o la hora de la cita) para responder.</span>
              </span>
            </label>
            <label className="label">
              Anticipación mínima para agendar
              <select className="input" value={settings.min_notice_min} onChange={(event) => setSettings({ ...settings, min_notice_min: Number(event.target.value) })}>
                {NOTICE.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="label">
              Se puede agendar hasta (días adelante)
              <input className="input" type="number" min={1} max={365} value={settings.max_days_ahead} onChange={(event) => setSettings({ ...settings, max_days_ahead: Math.max(1, Math.min(365, Number(event.target.value) || 1)) })} />
            </label>
            <label className="label">
              Mostrar horarios cada
              <select className="input" value={settings.slot_step_min} onChange={(event) => setSettings({ ...settings, slot_step_min: Number(event.target.value) })}>
                {STEPS.map((s) => (
                  <option key={s} value={s}>
                    {s} minutos
                  </option>
                ))}
              </select>
            </label>
            <label className="label">
              Zona horaria
              <select className="input" value={settings.timezone} onChange={(event) => setSettings({ ...settings, timezone: event.target.value })}>
                {[...new Set([settings.timezone, ...ZONES])].map((z) => (
                  <option key={z} value={z}>
                    {z.replace("America/", "").replace("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-3">
              <ActionButton
                className="btn btn-primary"
                onAction={async () => {
                  const { error } = await supabase().from("pros").update(settings).eq("id", pro.id);
                  if (error) throw new Error(dbError(error));
                  await reload();
                  setSaved("agenda");
                }}
              >
                Guardar
              </ActionButton>
              {saved === "agenda" && <span className="text-sm font-semibold text-money">Guardado</span>}
            </div>
          </section>

          <section className="card flex flex-col gap-3">
            <h2>Días libres</h2>
            <p className="text-sm text-muted">Vacaciones o permisos: en esas fechas no se puede agendar.</p>
            {off.map((o) => (
              <div key={o.id} className="flex items-center gap-2 rounded-xl bg-paper p-2 text-sm">
                <span className="flex-1">
                  {dateTime(o.starts_at, pro.timezone)} → {dateTime(o.ends_at, pro.timezone)}
                  {o.reason && <span className="block text-xs text-muted">{o.reason}</span>}
                </span>
                <ActionButton
                  className="cursor-pointer text-muted hover:text-bad"
                  onAction={async () => {
                    await supabase().from("time_off").delete().eq("id", o.id);
                    await load();
                  }}
                >
                  <Trash2 className="size-4" />
                </ActionButton>
              </div>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <label className="label">
                Desde
                <input className="input" type="date" value={newOff.from} onChange={(event) => setNewOff({ ...newOff, from: event.target.value })} />
              </label>
              <label className="label">
                Hasta (incluido)
                <input className="input" type="date" value={newOff.to} onChange={(event) => setNewOff({ ...newOff, to: event.target.value })} />
              </label>
            </div>
            <input className="input" placeholder="Motivo (opcional, solo lo ves tú)" value={newOff.reason} onChange={(event) => setNewOff({ ...newOff, reason: event.target.value })} />
            <ActionButton
              className="btn self-start"
              onAction={async () => {
                const to = newOff.to || newOff.from;
                if (!newOff.from || to < newOff.from) throw new Error("Elige las fechas.");
                const end = new Date(`${to}T12:00:00Z`);
                end.setUTCDate(end.getUTCDate() + 1);
                const { error } = await supabase()
                  .from("time_off")
                  .insert({
                    pro_id: pro.id,
                    starts_at: zonedInstant(newOff.from, "00:00", pro.timezone),
                    ends_at: zonedInstant(end.toISOString().slice(0, 10), "00:00", pro.timezone),
                    reason: newOff.reason.trim(),
                  });
                if (error) throw new Error(dbError(error));
                setNewOff({ from: "", to: "", reason: "" });
                await load();
              }}
            >
              <Plus className="size-3.5" /> Agregar días libres
            </ActionButton>
          </section>
        </div>
      </div>
    </>
  );
}
