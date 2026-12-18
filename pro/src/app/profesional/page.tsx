"use client";

import { AlertCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PageHeader, Spinner, Stars, Tabs } from "@/components/ui";
import { addDays, dayLabel, money, ymd } from "@/lib/format";
import { rpc } from "@/lib/pro";
import { supabase } from "@/lib/supabase";
import { useSession } from "@/lib/session";
import type { ProStats } from "@/lib/types";

const RANGES = { "7": "7 días", "30": "30 días", "90": "90 días" } as const;

function Tile({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <div className="card">
      <p className="text-xs font-semibold text-muted uppercase">{label}</p>
      <p className="mt-1 text-2xl font-black">{value}</p>
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export default function Summary() {
  const { pro } = useSession();
  const [range, setRange] = useState<keyof typeof RANGES>("30");
  const [stats, setStats] = useState<ProStats | null>(null);
  const [error, setError] = useState("");
  // Documentos de verificación vigentes (sin rechazados); null mientras carga.
  const [docCount, setDocCount] = useState<number | null>(null);

  useEffect(() => {
    if (!pro || pro.verified) return;
    supabase()
      .from("pro_documents")
      .select("id", { count: "exact", head: true })
      .eq("pro_id", pro.id)
      .neq("status", "rechazado")
      .then(({ count }) => setDocCount(count ?? 0));
  }, [pro]);

  useEffect(() => {
    if (!pro) return;
    const to = ymd(new Date(), pro.timezone);
    rpc<ProStats>("pro_stats", { p_from: addDays(to, -Number(range) + 1), p_to: to })
      .then((data) => {
        setStats(data);
        setError("");
      })
      .catch((caught: Error) => setError(caught.message));
  }, [pro, range]);

  if (!pro) return <Spinner />;
  const maxDay = Math.max(1, ...(stats?.by_day ?? []).map((d) => Number(d.appointments)));
  const done = stats?.by_status.completada ?? 0;
  const lost = (stats?.by_status.cancelada ?? 0) + (stats?.by_status.rechazada ?? 0) + (stats?.by_status.expirada ?? 0) + (stats?.by_status.no_asistio ?? 0);

  return (
    <>
      <PageHeader title={`Hola, ${pro.name.split(" ")[0]}`} subtitle="Así va tu trabajo en Akos." />
      {!pro.active && <p className="notice mb-4">Tu perfil está en pausa. <Link href="/profesional/perfil" className="font-semibold underline">Reactívalo</Link> para aparecer en el mapa.</p>}
      {pro.plan === "free" && (
        <p className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-ink px-4 py-3 text-sm text-white">
          <span>Con el plan Pro apareces primero en las búsquedas de tu zona.</span>
          <Link href="/profesional/plan" className="btn btn-primary btn-sm">
            Ver plan Pro
          </Link>
        </p>
      )}
      {!pro.verified && docCount === 0 && (
        <Link href="/profesional/documentos" className="mb-4 flex items-center gap-2 rounded-2xl border border-brand bg-brand-soft px-4 py-3 text-sm font-semibold text-brand">
          <ShieldCheck className="size-4" /> Sube la foto del titular y tu identificación para verificar tu perfil →
        </Link>
      )}
      {error && <p className="error mb-4">{error}</p>}
      {stats && stats.pending_now > 0 && (
        <Link href="/profesional/agenda" className="mb-4 flex items-center gap-2 rounded-2xl border border-brand bg-brand-soft px-4 py-3 text-sm font-semibold text-brand">
          <AlertCircle className="size-4" /> Tienes {stats.pending_now} {stats.pending_now === 1 ? "solicitud" : "solicitudes"} por responder →
        </Link>
      )}

      <Tabs value={range} onChange={setRange} items={Object.entries(RANGES).map(([value, label]) => ({ value: value as keyof typeof RANGES, label }))} />

      {!stats ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Citas terminadas" value={done} hint={`${lost} canceladas o perdidas`} />
            <Tile label="Cobrado (anotado)" value={money(stats.earned)} hint="Lo que registras al terminar" />
            <Tile label="Próximas" value={stats.upcoming} hint={`${stats.pending_now} por responder`} />
            <Tile label="Calificación" value={stats.rating_count ? <Stars value={stats.rating_avg} count={stats.rating_count} size={18} /> : "—"} hint={`${stats.favorites} te guardaron · ${stats.new_clients} clientes nuevos`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
            <section className="card">
              <h2>Citas por día</h2>
              {stats.by_day.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Sin citas en este periodo.</p>
              ) : (
                <div className="mt-4 flex h-44 items-end gap-1 overflow-x-auto">
                  {stats.by_day.map((d) => (
                    <div key={d.day} className="group flex min-w-6 flex-1 flex-col items-center gap-1" title={`${dayLabel(d.day)}: ${d.appointments} citas · ${money(d.earned)}`}>
                      <div className="w-full rounded-t-md bg-brand transition group-hover:bg-ink" style={{ height: `${(Number(d.appointments) / maxDay) * 140}px` }} />
                      <span className="text-[10px] text-muted">{d.day.slice(8)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
            <section className="card">
              <h2>Servicios más pedidos</h2>
              {stats.top_services.length === 0 ? (
                <p className="mt-3 text-sm text-muted">Aún no hay citas terminadas.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-2 text-sm">
                  {stats.top_services.map((s) => (
                    <li key={s.name} className="flex justify-between gap-2">
                      <span className="truncate">{s.name}</span>
                      <span className="font-bold">{s.times}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}
