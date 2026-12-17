"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Empty, PageHeader, Spinner, Stars } from "@/components/ui";
import { dateShort, one } from "@/lib/format";
import { must, supabase } from "@/lib/supabase";
import type { Report } from "@/lib/types";

type ProRef = { id: string; name: string; suspended: boolean };
type ReviewRef = { id: string; rating: number; comment: string; hidden: boolean; pro: { id: string; name: string } | { id: string; name: string }[] | null };
type Person = { full_name: string; email: string };
type Row = Report & { pro: ProRef | ProRef[] | null; review: ReviewRef | ReviewRef[] | null; reporter: Person | Person[] | null };
type Status = Report["status"];

const TABS: [Status, string][] = [
  ["abierto", "Abiertos"],
  ["resuelto", "Resueltos"],
  ["descartado", "Descartados"],
];

/** Reportes de usuarios sobre perfiles o reseñas. */
export default function Reports() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [tab, setTab] = useState<Status>("abierto");

  const load = useCallback(async () => {
    const { data } = await supabase()
      .from("reports")
      .select("*, pro:pros(id, name, suspended), review:reviews(id, rating, comment, hidden, pro:pros(id, name)), reporter:profiles(full_name, email)")
      .eq("status", tab)
      .order("created_at", { ascending: false })
      .limit(300);
    setRows((data ?? []) as Row[]);
  }, [tab]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  return (
    <>
      <PageHeader title="Reportes" subtitle="Lo que los usuarios reportan de un perfil o una reseña." />
      <div className="mb-4 flex gap-2">
        {TABS.map(([key, label]) => (
          <button key={key} type="button" className={`chip text-xs ${tab === key ? "chip-on" : ""}`} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty title={tab === "abierto" ? "No hay reportes abiertos" : "Nada por aquí"} />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r) => (
            <ReportCard key={r.id} r={r} onChanged={load} />
          ))}
        </div>
      )}
    </>
  );
}

function ReportCard({ r, onChanged }: { r: Row; onChanged: () => Promise<void> }) {
  const [note, setNote] = useState(r.admin_note);
  const pro = one(r.pro);
  const review = one(r.review);
  const reviewPro = one(review?.pro ?? null);
  const reporter = one(r.reporter);

  const setStatus = async (status: Status) => {
    await must(supabase().from("reports").update({ status, admin_note: note.trim() }).eq("id", r.id));
    await onChanged();
  };

  return (
    <article className="card flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-semibold">
          {pro ? (
            <>
              Perfil:{" "}
              <Link href={`/profesionales?id=${pro.id}`} className="text-brand">
                {pro.name}
              </Link>{" "}
              {pro.suspended && <span className="pill pill-bad">Suspendido</span>}
            </>
          ) : review ? (
            <>
              Reseña sobre{" "}
              {reviewPro && (
                <Link href={`/profesionales?id=${reviewPro.id}`} className="text-brand">
                  {reviewPro.name}
                </Link>
              )}{" "}
              {review.hidden && <span className="pill pill-bad">Oculta</span>}
            </>
          ) : (
            "Lo reportado ya no existe"
          )}
        </p>
        <span className="text-xs text-muted">
          {reporter?.full_name || reporter?.email || "Usuario borrado"} · {dateShort(r.created_at)}
        </span>
      </div>
      <p className="whitespace-pre-line">{r.reason}</p>
      {review && (
        <blockquote className="rounded-xl bg-paper px-3 py-2 text-sm">
          <Stars value={review.rating} size={12} /> {review.comment || <span className="text-muted">Sin comentario</span>}
        </blockquote>
      )}
      <label className="label">
        Nota del administrador
        <textarea className="input" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        {pro && !pro.suspended && (
          <ActionButton
            className="btn btn-sm btn-danger"
            confirm={`¿Suspender a ${pro.name}? Deja de aparecer y nadie puede agendar con él.`}
            onAction={async () => {
              await must(supabase().from("pros").update({ suspended: true }).eq("id", pro.id));
              await setStatus("resuelto");
            }}
          >
            Suspender perfil y resolver
          </ActionButton>
        )}
        {review && !review.hidden && (
          <ActionButton
            className="btn btn-sm btn-danger"
            onAction={async () => {
              await must(supabase().from("reviews").update({ hidden: true }).eq("id", review.id));
              await setStatus("resuelto");
            }}
          >
            Ocultar reseña y resolver
          </ActionButton>
        )}
        {r.status !== "resuelto" && (
          <ActionButton className="btn btn-sm btn-dark" onAction={() => setStatus("resuelto")}>
            Marcar resuelto
          </ActionButton>
        )}
        {r.status !== "descartado" && (
          <ActionButton className="btn btn-sm" onAction={() => setStatus("descartado")}>
            Descartar
          </ActionButton>
        )}
        {r.status !== "abierto" && (
          <ActionButton className="btn btn-sm" onAction={() => setStatus("abierto")}>
            Reabrir
          </ActionButton>
        )}
        {note !== r.admin_note && (
          <ActionButton className="btn btn-sm" onAction={() => setStatus(r.status)}>
            Guardar nota
          </ActionButton>
        )}
      </div>
    </article>
  );
}
