"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { DayBars, RankBars, StatTile } from "@/components/charts";
import { PageHeader, Spinner } from "@/components/ui";
import { loadPendingCounts } from "@/components/AdminShell";
import { money } from "@/lib/format";
import { dbError, supabase } from "@/lib/supabase";

type Stats = {
  users: number;
  users_30d: number;
  blocked: number;
  pros: number;
  pros_active: number;
  suspended: number;
  pros_30d: number;
  unverified: number;
  paying: number;
  mrr: number;
  appointments_30d: number;
  completed_30d: number;
  cancelled_30d: number;
  pending_now: number;
  reviews_avg: number;
  open_reports: number;
  by_day: { day: string; users: number; pros: number; appointments: number }[];
  by_category: { name: string; pros: number }[];
};

/** Resumen de la plataforma (admin_stats): totales, últimos 30 días, ingreso por planes y categorías. */
export default function Overview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState({ solicitudes: 0, verificacion: 0, pruebas: 0, promociones: 0 });

  useEffect(() => {
    loadPendingCounts().then(setPending);
    supabase()
      .rpc("admin_stats")
      .then(({ data, error }) => (error ? setError(dbError(error)) : setStats(data as Stats)));
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!stats) return <Spinner />;
  const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)} %` : "—");

  return (
    <>
      <PageHeader title="Resumen" subtitle="Cifras de toda la plataforma. «30 días» cuenta hasta hoy." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile label="Usuarios" value={stats.users} hint={`+${stats.users_30d} en 30 días · ${stats.blocked} bloqueados`} />
        <StatTile
          label="Profesionales activos"
          value={stats.pros_active}
          hint={`${stats.pros} en total · +${stats.pros_30d} en 30 días · ${stats.suspended} suspendidos`}
        />
        <StatTile
          label="Sin verificar"
          value={
            <Link href="/profesionales?f=sin_verificar" className="hover:text-brand">
              {stats.unverified}
            </Link>
          }
          hint="Profesionales activos por revisar"
        />
        <StatTile label="Ingreso mensual por planes" value={money(stats.mrr)} hint={`${stats.paying} profesionales de pago`} />
        <StatTile label="Citas (30 días)" value={stats.appointments_30d} hint={`${stats.completed_30d} completadas`} />
        <StatTile
          label="Canceladas, rechazadas o expiradas"
          value={stats.cancelled_30d}
          hint={`${pct(stats.cancelled_30d, stats.appointments_30d)} de las citas de 30 días`}
        />
        <StatTile label="Pendientes de respuesta" value={stats.pending_now} hint={`Calificación promedio ${Number(stats.reviews_avg).toFixed(2)} ★`} />
        <StatTile
          label="Reportes abiertos"
          value={
            <Link href="/reportes" className={stats.open_reports ? "text-brand" : ""}>
              {stats.open_reports}
            </Link>
          }
          hint="De usuarios sobre perfiles o reseñas"
        />
        <StatTile
          label="Documentos por revisar"
          value={
            <Link href="/verificacion" className={pending.verificacion ? "text-brand" : ""}>
              {pending.verificacion}
            </Link>
          }
          hint="Profesionales con documentos pendientes"
        />
        <StatTile
          label="Solicitudes de profesión"
          value={
            <Link href="/solicitudes" className={pending.solicitudes ? "text-brand" : ""}>
              {pending.solicitudes}
            </Link>
          }
          hint="Profesiones o especialidades que pidieron agregar"
        />
        <StatTile
          label="Extensiones de prueba"
          value={
            <Link href="/pruebas" className={pending.pruebas ? "text-brand" : ""}>
              {pending.pruebas}
            </Link>
          }
          hint="Profesionales que piden más días gratis"
        />
        <StatTile
          label="Promociones por revisar"
          value={
            <Link href="/promociones" className={pending.promociones ? "text-brand" : ""}>
              {pending.promociones}
            </Link>
          }
          hint="Banners esperando aprobación"
        />
      </div>
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <DayBars title="Usuarios nuevos por día" data={stats.by_day.map((d) => ({ day: d.day, value: d.users }))} />
        <DayBars title="Profesionales nuevos por día" data={stats.by_day.map((d) => ({ day: d.day, value: d.pros }))} />
        <DayBars title="Citas solicitadas por día" data={stats.by_day.map((d) => ({ day: d.day, value: d.appointments }))} />
        <RankBars
          title="Profesionales por categoría"
          data={stats.by_category.map((c) => ({ name: c.name, value: c.pros }))}
          empty="Todavía no hay profesionales con categoría."
        />
      </div>
    </>
  );
}
