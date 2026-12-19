"use client";

import { Pause, Play, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActionButton, Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { dateShort, one } from "@/lib/format";
import { mediaUrl, must, supabase } from "@/lib/supabase";
import type { Promo } from "@/lib/types";

type ProLite = { id: string; name: string; city: string };
type Row = Promo & { pro: ProLite | ProLite[] | null };
type Tab = "pendientes" | "todas";

const STATUS_PILL: Record<Promo["status"], string> = { pendiente: "pill-warn", aprobada: "pill-ok", rechazada: "pill-bad" };
const STATUS_LABEL: Record<Promo["status"], string> = { pendiente: "Por revisar", aprobada: "Publicada", rechazada: "Rechazada" };

/** "15 dic 2026" de una fecha YYYY-MM-DD (sin cambio de zona). */
const day = (value: string) => dateShort(`${value}T12:00:00-06:00`);

function dates(p: Promo) {
  return p.ends_on ? `${day(p.starts_on)} – ${day(p.ends_on)}` : `Desde ${day(p.starts_on)}, sin fin`;
}

const ended = (p: Promo) => Boolean(p.ends_on && p.ends_on < new Date().toISOString().slice(0, 10));

/** Promociones en banner de los profesionales: se revisan antes de publicarse y se pueden pausar o borrar. */
export default function Promos() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [tab, setTab] = useState<Tab>("pendientes");
  const [rejecting, setRejecting] = useState<Row | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase().from("promos").select("*, pro:pros(id, name, city)").order("created_at", { ascending: false }).limit(1000);
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  const pending = useMemo(() => (rows ?? []).filter((r) => r.status === "pendiente").reverse(), [rows]);
  const list = tab === "pendientes" ? pending : (rows ?? []);

  const update = async (id: string, values: Partial<Promo>) => {
    await must(supabase().from("promos").update(values).eq("id", id));
    await load();
  };

  return (
    <>
      <PageHeader
        title="Promociones"
        subtitle="Banners que los profesionales muestran a los usuarios que están cerca (dentro del radio que eligen). Cuántas puede tener cada uno lo dice su plan."
      />
      <div className="mb-4 flex gap-2">
        <button type="button" className={`chip text-xs ${tab === "pendientes" ? "chip-on" : ""}`} onClick={() => setTab("pendientes")}>
          Por revisar ({pending.length})
        </button>
        <button type="button" className={`chip text-xs ${tab === "todas" ? "chip-on" : ""}`} onClick={() => setTab("todas")}>
          Todas ({rows?.length ?? 0})
        </button>
      </div>
      {!rows ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty title={tab === "pendientes" ? "No hay promociones por revisar" : "Todavía no hay promociones"} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => {
            const pro = one(p.pro);
            const src = mediaUrl(p.image_path);
            return (
              <article key={p.id} className={`card flex flex-col gap-2 ${p.paused || ended(p) ? "opacity-70" : ""}`}>
                {src && (
                  <a href={src} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt={p.title} className="aspect-[2/1] w-full rounded-xl bg-paper object-cover" />
                  </a>
                )}
                <div className="flex flex-wrap items-center gap-1">
                  <span className={`pill ${STATUS_PILL[p.status]}`}>{STATUS_LABEL[p.status]}</span>
                  {p.paused && <span className="pill">Pausada</span>}
                  {ended(p) && <span className="pill">Terminó</span>}
                  <span className="pill">{p.clicks} clics</span>
                </div>
                <h3 className="font-bold">{p.title}</h3>
                {p.body && <p className="text-sm">{p.body}</p>}
                <p className="text-xs text-muted">
                  <Link href={`/profesionales?id=${p.pro_id}`} className="font-semibold text-ink hover:text-brand">
                    {pro?.name ?? "Profesional"}
                  </Link>
                  {pro?.city && ` · ${pro.city}`} · a {p.radius_km} km · {dates(p)}
                </p>
                {p.admin_note && <p className="text-xs text-muted">Nota: {p.admin_note}</p>}
                <div className="mt-auto flex flex-wrap gap-2 pt-1">
                  {p.status !== "aprobada" && (
                    <ActionButton className="btn btn-sm btn-primary" onAction={() => update(p.id, { status: "aprobada", admin_note: "" })}>
                      Aprobar
                    </ActionButton>
                  )}
                  {p.status !== "rechazada" && (
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => setRejecting(p)}>
                      Rechazar
                    </button>
                  )}
                  {p.status === "aprobada" && (
                    <ActionButton className="btn btn-sm" onAction={() => update(p.id, { paused: !p.paused })}>
                      {p.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />} {p.paused ? "Reanudar" : "Pausar"}
                    </ActionButton>
                  )}
                  <ActionButton
                    className="btn btn-sm"
                    confirm={`¿Borrar «${p.title}»? No se puede deshacer.`}
                    onAction={async () => {
                      await must(supabase().from("promos").delete().eq("id", p.id));
                      await load();
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </ActionButton>
                </div>
              </article>
            );
          })}
        </div>
      )}
      {rejecting && (
        <Reject
          promo={rejecting}
          onClose={() => setRejecting(null)}
          onDone={async (note) => {
            await update(rejecting.id, { status: "rechazada", admin_note: note });
            setRejecting(null);
          }}
        />
      )}
    </>
  );
}

function Reject({ promo, onClose, onDone }: { promo: Promo; onClose: () => void; onDone: (note: string) => Promise<void> }) {
  const [note, setNote] = useState("");
  return (
    <Modal title="Rechazar promoción" onClose={onClose}>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          <strong>{promo.title}</strong>
        </p>
        <label className="label">
          Motivo para el profesional
          <input
            className="input"
            maxLength={300}
            value={note}
            placeholder="La imagen tiene texto ilegible; súbela más grande."
            onChange={(e) => setNote(e.target.value)}
            autoFocus
          />
        </label>
        <ActionButton className="btn btn-danger" onAction={() => onDone(note.trim())}>
          Rechazar
        </ActionButton>
      </div>
    </Modal>
  );
}
