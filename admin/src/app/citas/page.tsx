"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { addDays, dateShort, dateTime, dayStart, MODE_LABEL, money, one, PRICE_LABEL, STATUS_LABEL, STATUS_PILL, ymd } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import type { Appointment } from "@/lib/types";

type ProRef = { id: string; name: string; timezone: string };
type ClientRef = { full_name: string; email: string };
type Row = Appointment & { pro: ProRef | ProRef[] | null; client: ClientRef | ClientRef[] | null };

const STATUSES = ["pendiente", "aceptada", "completada", "no_asistio", "rechazada", "cancelada", "expirada"];

/** Todas las citas, con filtros por estado, fechas y profesional. */
export default function Appointments() {
  const today = ymd(new Date());
  const [rows, setRows] = useState<Row[] | null>(null);
  const [status, setStatus] = useState<string>("");
  const [from, setFrom] = useState(addDays(today, -30));
  const [to, setTo] = useState(addDays(today, 30));
  const [pro, setPro] = useState("");
  const [pros, setPros] = useState<{ id: string; name: string }[]>([]);
  const [open, setOpen] = useState<Row | null>(null);

  useEffect(() => {
    supabase()
      .from("pros")
      .select("id, name")
      .order("name")
      .limit(2000)
      .then(({ data }) => setPros(data ?? []));
  }, []);

  useEffect(() => {
    let query = supabase()
      .from("appointments")
      .select("*, pro:pros(id, name, timezone), client:profiles!appointments_client_id_fkey(full_name, email)")
      .order("starts_at", { ascending: false })
      .limit(500);
    if (status) query = query.eq("status", status);
    if (from) query = query.gte("starts_at", dayStart(from));
    if (to) query = query.lt("starts_at", dayStart(addDays(to, 1)));
    if (pro) query = query.eq("pro_id", pro);
    let current = true;
    query.then(({ data }) => current && setRows((data ?? []) as Row[]));
    return () => {
      current = false;
    };
  }, [status, from, to, pro]);

  return (
    <>
      <PageHeader title="Citas" subtitle="Por fecha de la cita. Se muestran hasta 500." />
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <label className="label">
          Desde
          <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </label>
        <label className="label">
          Hasta
          <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </label>
        <label className="label">
          Profesional
          <select className="input max-w-64" value={pro} onChange={(e) => setPro(e.target.value)}>
            <option value="">Todos</option>
            {pros.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" className={`chip text-xs ${status === "" ? "chip-on" : ""}`} onClick={() => setStatus("")}>
          Todas
        </button>
        {STATUSES.map((s) => (
          <button key={s} type="button" className={`chip text-xs ${status === s ? "chip-on" : ""}`} onClick={() => setStatus(s)}>
            {STATUS_LABEL[s]}
          </button>
        ))}
      </div>
      {!rows ? (
        <Spinner />
      ) : rows.length === 0 ? (
        <Empty title="Sin citas con estos filtros" />
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Profesional</th>
                <th>Usuario</th>
                <th>Servicio</th>
                <th>Lugar</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => {
                const p = one(a.pro);
                const c = one(a.client);
                return (
                  <tr key={a.id} className="cursor-pointer hover:bg-paper" onClick={() => setOpen(a)}>
                    <td className="text-xs whitespace-nowrap capitalize">{dateTime(a.starts_at, p?.timezone)}</td>
                    <td className="font-medium">{p?.name}</td>
                    <td className="text-xs">{c?.full_name || a.client_name || "—"}</td>
                    <td className="text-xs">{a.service_name || "—"}</td>
                    <td className="text-xs">{MODE_LABEL[a.mode]}</td>
                    <td>
                      <span className={`pill ${STATUS_PILL[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {open && <Detail a={open} onClose={() => setOpen(null)} />}
    </>
  );
}

function Detail({ a, onClose }: { a: Row; onClose: () => void }) {
  const p = one(a.pro);
  const c = one(a.client);
  const tz = p?.timezone;
  const line = (label: string, value: ReactNode) =>
    value ? (
      <p>
        <span className="text-muted">{label}:</span> {value}
      </p>
    ) : null;
  return (
    <Modal title="Cita" onClose={onClose}>
      <div className="flex flex-col gap-1.5 text-sm">
        <p>
          <span className={`pill ${STATUS_PILL[a.status]}`}>{STATUS_LABEL[a.status]}</span>
        </p>
        {line("Cuándo", <span className="capitalize">{dateTime(a.starts_at, tz)}</span>)}
        {line(
          "Profesional",
          p && (
            <Link href={`/profesionales?id=${p.id}`} className="font-semibold text-brand">
              {p.name}
            </Link>
          ),
        )}
        {line("Usuario", c ? `${c.full_name || "Sin nombre"} · ${c.email}` : `${a.client_name || "—"} (registrada a mano)`)}
        {line("Teléfono", a.client_phone)}
        {line("Servicio", a.service_name && `${a.service_name} · ${PRICE_LABEL(a.price_type, a.price)}`)}
        {line("Cobrado", a.final_price !== null && money(a.final_price))}
        {line("Lugar", `${MODE_LABEL[a.mode]}${a.address ? ` · ${a.address}` : ""}`)}
        {line("Notas del usuario", a.notes)}
        {line("Mensaje del profesional", a.pro_message)}
        {line("Debía responder antes de", a.status === "pendiente" && a.respond_by && dateTime(a.respond_by, tz))}
        {line("Respondida", a.responded_at && dateTime(a.responded_at, tz))}
        {line("El usuario marcó asistencia", a.client_attended_at && dateTime(a.client_attended_at, tz))}
        {line("Motivo de cancelación", a.cancel_reason)}
        {line("Terminada", a.completed_at && dateTime(a.completed_at, tz))}
        {line("Creada", dateShort(a.created_at, tz))}
      </div>
    </Modal>
  );
}
