"use client";

import { useCallback, useState } from "react";
import { ActionButton, Empty, PageHeader, Spinner, Stars } from "@/components/ui";
import { dateShort } from "@/lib/format";
import { rpc } from "@/lib/pro";
import { useLoader } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import type { Review } from "@/lib/types";

type Row = Review & { service_name?: string; client_name?: string };

export default function Reviews() {
  const { pro } = useSession();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!pro) return;
    const db = supabase();
    const { data } = await db.from("reviews").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false });
    const list = (data ?? []) as Review[];
    const ids = list.map((r) => r.appointment_id);
    const { data: appts } = ids.length ? await db.from("appointments").select("id, service_name, client_name").in("id", ids) : { data: [] };
    const byId = new Map((appts ?? []).map((a) => [a.id as string, a]));
    setRows(list.map((r) => ({ ...r, service_name: byId.get(r.appointment_id)?.service_name, client_name: byId.get(r.appointment_id)?.client_name })));
  }, [pro]);

  useLoader(load);

  if (!pro || rows === null) return <Spinner />;

  return (
    <>
      <PageHeader title="Reseñas" subtitle={pro.rating_count ? <Stars value={pro.rating_avg} count={pro.rating_count} /> : "Aún no tienes calificaciones."} />
      {rows.length === 0 ? (
        <Empty title="Sin reseñas todavía">Tus clientes pueden calificarte cuando marcas una cita como terminada.</Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {rows.map((r) => (
            <article key={r.id} className={`card flex flex-col gap-2 ${r.hidden ? "opacity-60" : ""}`}>
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="font-bold">{r.client_name || "Cliente"}</span>
                <span className="text-brand">
                  {"★".repeat(r.rating)}
                  <span className="text-line">{"★".repeat(5 - r.rating)}</span>
                </span>
                <span className="text-xs text-muted">
                  {dateShort(r.created_at)}
                  {r.service_name ? ` · ${r.service_name}` : ""}
                </span>
                {r.hidden && <span className="pill pill-bad">Oculta por Akos</span>}
              </div>
              {r.comment && <p className="text-sm">{r.comment}</p>}
              <div className="flex flex-col gap-2">
                <textarea
                  className="input min-h-16"
                  maxLength={1000}
                  placeholder="Responde públicamente (opcional)"
                  value={drafts[r.id] ?? r.reply}
                  onChange={(event) => setDrafts({ ...drafts, [r.id]: event.target.value })}
                />
                <ActionButton
                  className="btn btn-sm self-start"
                  onAction={async () => {
                    await rpc("reply_review", { p_id: r.id, p_reply: (drafts[r.id] ?? r.reply).trim() });
                    await load();
                  }}
                >
                  {r.reply ? "Actualizar respuesta" : "Responder"}
                </ActionButton>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
