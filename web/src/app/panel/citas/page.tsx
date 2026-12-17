"use client";

import { CheckCircle2, MapPin, MessageSquare, Video } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useState } from "react";
import { CancelModal } from "@/components/CancelModal";
import { ActionButton, Avatar, Empty, Modal, PageHeader, Spinner, StarInput, Tabs } from "@/components/ui";
import { dateLong, MODE_LABEL, money, priceLabel, STATUS_LABEL, STATUS_PILL, time } from "@/lib/format";
import { useLoader } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { dbError, supabase } from "@/lib/supabase";
import type { Appointment, ProCard, Review } from "@/lib/types";

type Row = Appointment & { pro?: Pick<ProCard, "id" | "name" | "avatar_path" | "timezone" | "address" | "show_exact_location" | "phone" | "whatsapp"> };

function Appointments() {
  const { session } = useSession();
  const fresh = useSearchParams().get("nueva");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [reviews, setReviews] = useState<Record<string, Review>>({});
  const [tab, setTab] = useState<"proximas" | "historial">("proximas");
  const [rating, setRating] = useState<Row | null>(null);
  const [cancelling, setCancelling] = useState<Row | null>(null);
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!session) return;
    const db = supabase();
    const { data } = await db.from("appointments").select("*").eq("client_id", session.user.id).order("starts_at", { ascending: false }).limit(200);
    const list = (data ?? []) as Appointment[];
    const ids = [...new Set(list.map((a) => a.pro_id))];
    const [pros, revs] = await Promise.all([
      ids.length ? db.from("pro_cards").select("id, name, avatar_path, timezone, address, show_exact_location, phone, whatsapp").in("id", ids) : { data: [] },
      db.from("reviews").select("*").eq("client_id", session.user.id),
    ]);
    const byId = new Map(((pros.data ?? []) as Row["pro"][]).map((p) => [p!.id, p]));
    setRows(list.map((a) => ({ ...a, pro: byId.get(a.pro_id) })));
    setReviews(Object.fromEntries(((revs.data ?? []) as Review[]).map((r) => [r.appointment_id, r])));
  }, [session]);

  useLoader(load);

  if (rows === null) return <Spinner />;
  const upcoming = rows.filter((a) => ["pendiente", "aceptada"].includes(a.status) && new Date(a.ends_at).getTime() > now - 6 * 3600e3).reverse();
  const history = rows.filter((a) => !upcoming.includes(a));
  const list = tab === "proximas" ? upcoming : history;

  async function call(fn: string, args: Record<string, unknown>) {
    const { error } = await supabase().rpc(fn, args);
    if (error) throw new Error(dbError(error));
    await load();
  }

  return (
    <>
      <PageHeader title="Mis citas" actions={<Link href="/buscar" className="btn btn-primary">Agendar otra</Link>} />
      {fresh && <p className="success mb-4">¡Listo! Tu solicitud fue enviada. Te avisaremos cuando el profesional responda.</p>}
      <Tabs
        value={tab}
        onChange={setTab}
        items={[
          { value: "proximas", label: `Próximas (${upcoming.length})` },
          { value: "historial", label: "Historial" },
        ]}
      />
      {list.length === 0 ? (
        <Empty title={tab === "proximas" ? "No tienes citas por venir" : "Aún no hay historial"}>
          <Link href="/buscar" className="font-semibold text-brand">Encuentra un profesional</Link>
        </Empty>
      ) : (
        <div className="flex flex-col gap-3">
          {list.map((a) => {
            const tz = a.pro?.timezone;
            const started = new Date(a.starts_at).getTime() - 30 * 60e3 <= now;
            const review = reviews[a.id];
            return (
              <article key={a.id} className={`card flex flex-col gap-3 ${a.id === fresh ? "border-brand" : ""}`}>
                <div className="flex flex-wrap items-start gap-3">
                  <Link href={`/p/${a.pro_id}`}>
                    <Avatar path={a.pro?.avatar_path} name={a.pro?.name ?? "?"} size={48} />
                  </Link>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/p/${a.pro_id}`} className="font-bold hover:underline">
                        {a.pro?.name ?? "Profesional"}
                      </Link>
                      <span className={`pill ${STATUS_PILL[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                    </div>
                    <p className="text-sm">{a.service_name}</p>
                    <p className="text-sm font-semibold capitalize">
                      {dateLong(a.starts_at, tz)} · {time(a.starts_at, tz)}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-xs text-muted">
                      {a.mode === "en_linea" ? <Video className="size-3.5" /> : <MapPin className="size-3.5" />}
                      {MODE_LABEL[a.mode]}
                      {a.mode === "domicilio" && a.address ? ` · ${a.address}` : ""}
                      {a.mode === "local" && a.pro?.show_exact_location && a.pro.address ? ` · ${a.pro.address}` : ""}
                    </p>
                  </div>
                  <span className="text-sm font-bold">{a.final_price !== null ? money(a.final_price) : priceLabel(a.price_type, a.price)}</span>
                </div>

                {a.status === "pendiente" && <p className="notice text-xs">Esperando que el profesional acepte tu cita.</p>}
                {a.pro_message && (
                  <p className="flex gap-2 rounded-xl bg-paper px-3 py-2 text-sm">
                    <MessageSquare className="mt-0.5 size-4 shrink-0 text-brand" /> <span className="break-words">{a.pro_message}</span>
                  </p>
                )}
                {a.status === "cancelada" && a.cancel_reason && <p className="text-xs text-muted">Motivo: {a.cancel_reason}</p>}
                {a.client_attended_at && a.status === "aceptada" && (
                  <p className="flex items-center gap-1 text-xs font-semibold text-money">
                    <CheckCircle2 className="size-3.5" /> Marcaste tu asistencia
                  </p>
                )}
                {review && (
                  <p className="text-sm">
                    Tu calificación: <span className="text-brand">{"★".repeat(review.rating)}</span>
                    {review.comment && <span className="text-muted"> · {review.comment}</span>}
                  </p>
                )}

                <div className="flex flex-wrap gap-2">
                  {a.status === "aceptada" && started && !a.client_attended_at && (
                    <ActionButton className="btn btn-primary btn-sm" onAction={() => call("confirm_attendance", { p_id: a.id })}>
                      <CheckCircle2 className="size-3.5" /> Ya estoy aquí / asistí
                    </ActionButton>
                  )}
                  {["pendiente", "aceptada"].includes(a.status) && new Date(a.starts_at).getTime() > now && (
                    <button type="button" className="btn btn-sm btn-danger" onClick={() => setCancelling(a)}>
                      Cancelar
                    </button>
                  )}
                  {a.status === "completada" && (
                    <button type="button" className="btn btn-sm btn-dark" onClick={() => setRating(a)}>
                      {review ? "Editar calificación" : "Calificar"}
                    </button>
                  )}
                  {["rechazada", "expirada", "cancelada", "completada"].includes(a.status) && (
                    <Link href={`/agendar/${a.pro_id}${a.service_id ? `?servicio=${a.service_id}` : ""}`} className="btn btn-sm">
                      Volver a agendar
                    </Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {rating && <RateModal appointment={rating} review={reviews[rating.id]} onClose={() => setRating(null)} onDone={load} />}
      {cancelling && (
        <CancelModal
          onClose={() => setCancelling(null)}
          onCancel={async (reason) => {
            await call("cancel_appointment", { p_id: cancelling.id, p_reason: reason });
            setCancelling(null);
          }}
        />
      )}
    </>
  );
}

function RateModal({ appointment, review, onClose, onDone }: { appointment: Row; review?: Review; onClose: () => void; onDone: () => Promise<void> }) {
  const [stars, setStars] = useState(review?.rating ?? 0);
  const [comment, setComment] = useState(review?.comment ?? "");
  return (
    <Modal title={`Califica a ${appointment.pro?.name ?? "tu profesional"}`} onClose={onClose}>
      <div className="flex flex-col gap-4">
        <StarInput value={stars} onChange={setStars} />
        <textarea className="input min-h-24" maxLength={1000} placeholder="¿Cómo te fue? (opcional)" value={comment} onChange={(event) => setComment(event.target.value)} />
        <ActionButton
          className="btn btn-primary"
          onAction={async () => {
            if (!stars) throw new Error("Elige de 1 a 5 estrellas.");
            const { error } = await supabase().rpc("rate_appointment", { p_id: appointment.id, p_rating: stars, p_comment: comment.trim() });
            if (error) throw new Error(dbError(error));
            await onDone();
            onClose();
          }}
        >
          Enviar calificación
        </ActionButton>
      </div>
    </Modal>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<Spinner />}>
      <Appointments />
    </Suspense>
  );
}
