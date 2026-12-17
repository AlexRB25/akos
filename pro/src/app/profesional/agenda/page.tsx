"use client";

import { CheckCircle2, ChevronLeft, ChevronRight, MapPin, MessageCircle, Phone, Plus, Video } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CancelModal } from "@/components/CancelModal";
import { ActionButton, Empty, Modal, PageHeader, Spinner, Tabs } from "@/components/ui";
import {
  addDays,
  dateLong,
  dayLabel,
  minutes,
  MODE_LABEL,
  money,
  priceLabel,
  STATUS_LABEL,
  STATUS_PILL,
  time,
  weekdayOf,
  whatsappUrl,
  ymd,
  zonedInstant,
} from "@/lib/format";
import { rpc } from "@/lib/pro";
import { useLoader } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import type { Appointment, Mode, Pro, Service } from "@/lib/types";

type View = "pendientes" | "dia" | "semana";

export default function Agenda() {
  const { pro } = useSession();
  const [view, setView] = useState<View>("pendientes");
  const [day, setDay] = useState(() => ymd(new Date(), pro?.timezone));
  const [rows, setRows] = useState<Appointment[] | null>(null);
  const [pending, setPending] = useState<Appointment[]>([]);
  const [open, setOpen] = useState<Appointment | null>(null);
  const [creating, setCreating] = useState(false);
  const [services, setServices] = useState<Service[]>([]);

  const tz = pro?.timezone ?? "America/Mexico_City";
  // La semana empieza en lunes.
  const weekStart = useMemo(() => addDays(day, -((weekdayOf(day) + 6) % 7)), [day]);
  const from = view === "semana" ? weekStart : day;
  const to = view === "semana" ? addDays(weekStart, 7) : addDays(day, 1);

  const load = useCallback(async () => {
    if (!pro) return;
    const db = supabase();
    const [range, pend] = await Promise.all([
      db
        .from("appointments")
        .select("*")
        .eq("pro_id", pro.id)
        .gte("starts_at", zonedInstant(from, "00:00", tz))
        .lt("starts_at", zonedInstant(to, "00:00", tz))
        .order("starts_at"),
      db.from("appointments").select("*").eq("pro_id", pro.id).eq("status", "pendiente").order("starts_at"),
    ]);
    setRows((range.data ?? []) as Appointment[]);
    setPending((pend.data ?? []) as Appointment[]);
  }, [pro, from, to, tz]);

  useLoader(load);

  useEffect(() => {
    if (!pro) return;
    supabase()
      .from("services")
      .select("*")
      .eq("pro_id", pro.id)
      .order("sort")
      .then(({ data }) => setServices((data ?? []) as Service[]));
  }, [pro]);

  if (!pro) return <Spinner />;

  const visible = (rows ?? []).filter((a) => view !== "pendientes" && !["cancelada", "rechazada", "expirada"].includes(a.status));
  const cancelled = (rows ?? []).filter((a) => ["cancelada", "rechazada", "expirada"].includes(a.status));

  return (
    <>
      <PageHeader
        title="Agenda"
        subtitle={pro.auto_accept ? "Las citas se aceptan solas (cámbialo en Horarios y agenda)." : "Acepta o rechaza cada solicitud."}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> Cita a mano
          </button>
        }
      />
      <Tabs
        value={view}
        onChange={setView}
        items={[
          { value: "pendientes", label: `Por responder${pending.length ? ` (${pending.length})` : ""}` },
          { value: "dia", label: "Día" },
          { value: "semana", label: "Semana" },
        ]}
      />

      {view === "pendientes" ? (
        pending.length === 0 ? (
          <Empty title="No tienes solicitudes por responder">Cuando alguien agende contigo aparecerá aquí.</Empty>
        ) : (
          <div className="flex flex-col gap-3">
            {pending.map((a) => (
              <AppointmentCard key={a.id} a={a} tz={tz} onOpen={() => setOpen(a)} />
            ))}
          </div>
        )
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button type="button" className="btn btn-sm" aria-label="Anterior" onClick={() => setDay(addDays(day, view === "semana" ? -7 : -1))}>
              <ChevronLeft className="size-4" />
            </button>
            <input type="date" className="input w-auto" value={day} onChange={(event) => event.target.value && setDay(event.target.value)} />
            <button type="button" className="btn btn-sm" aria-label="Siguiente" onClick={() => setDay(addDays(day, view === "semana" ? 7 : 1))}>
              <ChevronRight className="size-4" />
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setDay(ymd(new Date(), tz))}>
              Hoy
            </button>
            <span className="text-sm font-semibold capitalize">
              {view === "semana" ? `${dayLabel(weekStart)} – ${dayLabel(addDays(weekStart, 6))}` : dateLong(zonedInstant(day, "12:00", tz), tz)}
            </span>
          </div>
          {rows === null ? (
            <Spinner />
          ) : view === "dia" ? (
            visible.length === 0 ? (
              <Empty title="Sin citas este día" />
            ) : (
              <div className="flex flex-col gap-3">
                {visible.map((a) => (
                  <AppointmentCard key={a.id} a={a} tz={tz} onOpen={() => setOpen(a)} />
                ))}
              </div>
            )
          ) : (
            <div className="grid gap-2 md:grid-cols-7">
              {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => {
                const items = visible.filter((a) => ymd(new Date(a.starts_at), tz) === d);
                return (
                  <div key={d} className={`min-h-28 rounded-2xl border p-2 ${d === ymd(new Date(), tz) ? "border-brand" : "border-line"} bg-panel`}>
                    <button type="button" className="mb-2 cursor-pointer text-xs font-bold capitalize hover:text-brand" onClick={() => {
                        setDay(d);
                        setView("dia");
                      }}>
                      {dayLabel(d)}
                    </button>
                    <div className="flex flex-col gap-1">
                      {items.map((a) => (
                        <button
                          key={a.id}
                          type="button"
                          onClick={() => setOpen(a)}
                          className={`cursor-pointer rounded-lg px-2 py-1 text-left text-xs ${a.status === "pendiente" ? "bg-warn-soft text-warn" : a.status === "completada" ? "bg-paper text-muted" : "bg-ink text-white"}`}
                        >
                          <span className="font-bold">{time(a.starts_at, tz)}</span> {a.client_name || "Cliente"}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {cancelled.length > 0 && <p className="mt-4 text-xs text-muted">{cancelled.length} cita(s) cancelada(s), rechazada(s) o vencida(s) en este periodo.</p>}
        </>
      )}

      {open && (
        <AppointmentModal
          a={open}
          tz={tz}
          onClose={() => setOpen(null)}
          onChanged={async () => {
            await load();
            setOpen(null);
          }}
        />
      )}
      {creating && (
        <ManualModal
          pro={pro}
          services={services}
          day={day}
          onClose={() => setCreating(false)}
          onDone={async () => {
            await load();
            setCreating(false);
          }}
        />
      )}
    </>
  );
}

function AppointmentCard({ a, tz, onOpen }: { a: Appointment; tz: string; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className="card flex w-full cursor-pointer flex-wrap items-center gap-4 text-left transition hover:border-ink/40">
      <div className="w-20 text-center">
        <p className="text-xl font-black">{time(a.starts_at, tz)}</p>
        <p className="text-xs text-muted capitalize">{dayLabel(ymd(new Date(a.starts_at), tz))}</p>
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold">{a.client_name || "Cliente"}</span>
          <span className={`pill ${STATUS_PILL[a.status]}`}>{STATUS_LABEL[a.status]}</span>
          {a.client_attended_at && a.status === "aceptada" && <span className="pill pill-ok">Llegó</span>}
        </div>
        <p className="text-sm">{a.service_name || "Cita"}</p>
        <p className="text-xs text-muted">
          {MODE_LABEL[a.mode]}
          {a.mode === "domicilio" && a.address ? ` · ${a.address}` : ""}
        </p>
      </div>
      <span className="text-sm font-bold">{a.final_price !== null ? money(a.final_price) : priceLabel(a.price_type, a.price)}</span>
    </button>
  );
}

function AppointmentModal({ a, tz, onClose, onChanged }: { a: Appointment; tz: string; onClose: () => void; onChanged: () => Promise<void> }) {
  const [message, setMessage] = useState("");
  const [finalPrice, setFinalPrice] = useState(String(a.final_price ?? a.price ?? ""));
  const [cancelling, setCancelling] = useState(false);
  const [now] = useState(() => Date.now());
  const started = new Date(a.starts_at).getTime() - 30 * 60e3 <= now;
  const run = async (fn: string, args: Record<string, unknown>) => {
    await rpc(fn, args);
    await onChanged();
  };

  if (cancelling) return <CancelModal onClose={() => setCancelling(false)} onCancel={(reason) => run("cancel_appointment", { p_id: a.id, p_reason: reason })} />;

  return (
    <Modal title={a.service_name || "Cita"} onClose={onClose}>
      <div className="flex flex-col gap-4 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`pill ${STATUS_PILL[a.status]}`}>{STATUS_LABEL[a.status]}</span>
          <span className="font-semibold capitalize">
            {dateLong(a.starts_at, tz)} · {time(a.starts_at, tz)}–{time(a.ends_at, tz)}
          </span>
        </div>
        <div className="rounded-xl bg-paper p-3">
          <p className="font-bold">{a.client_name || "Cliente"}</p>
          {a.client_phone && (
            <div className="mt-2 flex flex-wrap gap-2">
              <a className="btn btn-sm" href={`tel:${a.client_phone}`}>
                <Phone className="size-3.5" /> {a.client_phone}
              </a>
              <a className="btn btn-sm" href={whatsappUrl(a.client_phone)} target="_blank" rel="noreferrer">
                <MessageCircle className="size-3.5" /> WhatsApp
              </a>
            </div>
          )}
        </div>
        <p className="flex items-start gap-1.5">
          {a.mode === "en_linea" ? <Video className="mt-0.5 size-4" /> : <MapPin className="mt-0.5 size-4" />}
          <span>
            {MODE_LABEL[a.mode]}
            {a.mode === "domicilio" && (
              <>
                {" · "}
                {a.address}{" "}
                {a.lat !== null && (
                  <a className="font-semibold text-brand" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${a.lat},${a.lng}`}>
                    Abrir en mapas
                  </a>
                )}
              </>
            )}
          </span>
        </p>
        <p>
          Precio: <span className="font-semibold">{priceLabel(a.price_type, a.price)}</span>
          {a.final_price !== null && <> · Cobrado: <span className="font-semibold">{money(a.final_price)}</span></>}
        </p>
        {a.notes && <p className="rounded-xl border border-line p-3">“{a.notes}”</p>}
        {a.pro_message && <p className="text-muted">Tu mensaje: {a.pro_message}</p>}
        {a.client_attended_at && (
          <p className="flex items-center gap-1 font-semibold text-money">
            <CheckCircle2 className="size-4" /> El cliente marcó su asistencia a las {time(a.client_attended_at, tz)}
          </p>
        )}

        {a.status === "pendiente" && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            {a.respond_by && <p className="text-xs text-muted">Responde antes de {dateLong(a.respond_by, tz)} {time(a.respond_by, tz)} o la solicitud vence.</p>}
            <textarea
              className="input min-h-20"
              maxLength={1000}
              placeholder={a.mode === "en_linea" ? "Enlace de la videollamada o indicaciones (opcional)" : "Indicaciones, dirección o motivo (opcional)"}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
            />
            <div className="flex gap-2">
              <ActionButton className="btn btn-primary flex-1" onAction={() => run("respond_appointment", { p_id: a.id, p_accept: true, p_message: message.trim() })}>
                Aceptar
              </ActionButton>
              <ActionButton className="btn btn-danger flex-1" onAction={() => run("respond_appointment", { p_id: a.id, p_accept: false, p_message: message.trim() })}>
                Rechazar
              </ActionButton>
            </div>
          </div>
        )}

        {["aceptada", "completada", "no_asistio"].includes(a.status) && started && (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <p className="font-semibold">Terminar la cita</p>
            <label className="label">
              Lo que cobraste (para tus reportes)
              <input className="input" type="number" min={0} step="0.01" value={finalPrice} onChange={(event) => setFinalPrice(event.target.value)} />
            </label>
            <div className="flex gap-2">
              <ActionButton
                className="btn btn-primary flex-1"
                onAction={() => run("finish_appointment", { p_id: a.id, p_status: "completada", p_final_price: finalPrice === "" ? null : Number(finalPrice) })}
              >
                Terminada
              </ActionButton>
              {!a.client_attended_at && (
                <ActionButton className="btn flex-1" onAction={() => run("finish_appointment", { p_id: a.id, p_status: "no_asistio" })}>
                  No asistió
                </ActionButton>
              )}
            </div>
          </div>
        )}

        {["pendiente", "aceptada"].includes(a.status) && (
          <button type="button" className="btn btn-sm btn-danger self-start" onClick={() => setCancelling(true)}>
            Cancelar cita
          </button>
        )}
      </div>
    </Modal>
  );
}

function ManualModal({ pro, services, day, onClose, onDone }: { pro: Pro; services: Service[]; day: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [form, setForm] = useState({ service: "", name: "", phone: "", date: day, time: "10:00", duration: "", price: "", notes: "", mode: pro.modes[0] as Mode, address: "" });
  const service = services.find((s) => s.id === form.service);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm({ ...form, [key]: event.target.value });
  return (
    <Modal title="Nueva cita a mano" onClose={onClose}>
      <div className="flex flex-col gap-3">
        <p className="text-xs text-muted">Para alguien que te llamó o llegó. Queda confirmada y aparta ese horario.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">
            Nombre
            <input className="input" value={form.name} onChange={set("name")} />
          </label>
          <label className="label">
            Teléfono
            <input className="input" type="tel" value={form.phone} onChange={set("phone")} />
          </label>
        </div>
        <label className="label">
          Servicio
          <select className="input" value={form.service} onChange={set("service")}>
            <option value="">Otro (sin servicio)</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {minutes(s.duration_min)}
              </option>
            ))}
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="label col-span-2">
            Fecha
            <input className="input" type="date" value={form.date} onChange={set("date")} />
          </label>
          <label className="label">
            Hora
            <input className="input" type="time" value={form.time} onChange={set("time")} />
          </label>
          <label className="label">
            Minutos
            <input className="input" type="number" min={10} max={720} placeholder={String(service?.duration_min ?? 60)} value={form.duration} onChange={set("duration")} />
          </label>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">
            Lugar
            <select className="input" value={form.mode} onChange={set("mode")}>
              {pro.modes.map((m) => (
                <option key={m} value={m}>
                  {MODE_LABEL[m]}
                </option>
              ))}
            </select>
          </label>
          <label className="label">
            Precio
            <input className="input" type="number" min={0} placeholder={service?.price !== null && service ? String(service.price) : ""} value={form.price} onChange={set("price")} />
          </label>
        </div>
        {form.mode === "domicilio" && (
          <label className="label">
            Dirección
            <input className="input" value={form.address} onChange={set("address")} />
          </label>
        )}
        <label className="label">
          Notas
          <textarea className="input" value={form.notes} onChange={set("notes")} />
        </label>
        <ActionButton
          className="btn btn-primary"
          onAction={async () => {
            await rpc("pro_book", {
              p_starts_at: zonedInstant(form.date, form.time, pro.timezone),
              p_service: form.service || null,
              p_client_name: form.name.trim(),
              p_client_phone: form.phone.trim(),
              p_duration: form.duration ? Number(form.duration) : null,
              p_price: form.price ? Number(form.price) : null,
              p_notes: form.notes.trim(),
              p_mode: form.mode,
              p_address: form.address.trim(),
            });
            await onDone();
          }}
        >
          Guardar cita
        </ActionButton>
      </div>
    </Modal>
  );
}
