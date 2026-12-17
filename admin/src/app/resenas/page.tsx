"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Empty, PageHeader, Spinner, Stars } from "@/components/ui";
import { dateShort, one } from "@/lib/format";
import { must, supabase } from "@/lib/supabase";
import type { Review } from "@/lib/types";

type Ref = { id: string; name: string };
type Person = { full_name: string; email: string };
type Row = Review & { pro: Ref | Ref[] | null; client: Person | Person[] | null; appointment: { service_name: string } | { service_name: string }[] | null };
type Filter = "todas" | "visibles" | "ocultas" | "bajas";

/** Reseñas: ocultar las ofensivas (no cuentan en el promedio) o borrarlas. */
export default function Reviews() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [filter, setFilter] = useState<Filter>("todas");
  const [q, setQ] = useState("");

  const load = useCallback(async () => {
    let query = supabase()
      .from("reviews")
      .select("*, pro:pros(id, name), client:profiles(full_name, email), appointment:appointments(service_name)")
      .order("created_at", { ascending: false })
      .limit(300);
    if (filter === "visibles") query = query.eq("hidden", false);
    if (filter === "ocultas") query = query.eq("hidden", true);
    if (filter === "bajas") query = query.lte("rating", 2);
    const text = q.trim().replace(/[,()%]/g, "");
    if (text) query = query.or(`comment.ilike.%${text}%,reply.ilike.%${text}%`);
    const { data } = await query;
    setRows((data ?? []) as Row[]);
  }, [filter, q]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  return (
    <>
      <PageHeader title="Reseñas" subtitle="Ocultar quita la reseña del perfil y del promedio; se puede volver a mostrar. Borrar es definitivo." />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" placeholder="Buscar en el texto" value={q} onChange={(e) => setQ(e.target.value)} />
        {(
          [
            ["todas", "Todas"],
            ["visibles", "Visibles"],
            ["ocultas", "Ocultas"],
            ["bajas", "1–2 estrellas"],
          ] as [Filter, string][]
        ).map(([key, label]) => (
          <button key={key} type="button" className={`chip text-xs ${filter === key ? "chip-on" : ""}`} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty title="Sin reseñas" />
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r) => {
            const pro = one(r.pro);
            const client = one(r.client);
            return (
              <article key={r.id} className={`card flex flex-wrap items-start gap-4 ${r.hidden ? "opacity-60" : ""}`}>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <Stars value={r.rating} size={13} />
                    {pro && (
                      <Link href={`/profesionales?id=${pro.id}`} className="font-semibold hover:text-brand">
                        {pro.name}
                      </Link>
                    )}
                    <span className="text-xs text-muted">
                      por {client?.full_name || client?.email || "usuario borrado"} · {one(r.appointment)?.service_name} · {dateShort(r.created_at)}
                    </span>
                    {r.hidden && <span className="pill pill-bad">Oculta</span>}
                  </p>
                  {r.comment ? <p className="mt-1">{r.comment}</p> : <p className="mt-1 text-sm text-muted">Sin comentario.</p>}
                  {r.reply && <p className="mt-1 rounded-xl bg-paper px-3 py-2 text-sm">Respuesta: {r.reply}</p>}
                </div>
                <div className="flex gap-1">
                  <ActionButton
                    className="btn btn-sm"
                    onAction={async () => {
                      await must(supabase().from("reviews").update({ hidden: !r.hidden }).eq("id", r.id));
                      await load();
                    }}
                  >
                    {r.hidden ? "Mostrar" : "Ocultar"}
                  </ActionButton>
                  <ActionButton
                    className="btn btn-sm btn-danger"
                    confirm="¿Borrar esta reseña para siempre?"
                    onAction={async () => {
                      await must(supabase().from("reviews").delete().eq("id", r.id));
                      await load();
                    }}
                  >
                    Borrar
                  </ActionButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
