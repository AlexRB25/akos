"use client";

import { CalendarCheck, Info } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { PickMap } from "@/components/LeafletMap";
import { LocationPicker, type Place } from "@/components/LocationPicker";
import { SiteHeader } from "@/components/SiteHeader";
import { ActionButton, Avatar, Badges, Empty, Spinner } from "@/components/ui";
import { dateLong, dayLabel, minutes, MODE_LABEL, nextDays, priceLabel, time } from "@/lib/format";
import { useSession } from "@/lib/session";
import { dbError, supabase } from "@/lib/supabase";
import type { Mode, ProCard, Service } from "@/lib/types";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="card">
      <h2 className="flex items-center gap-2">
        <span className="flex size-7 items-center justify-center rounded-full bg-ink text-sm font-black text-white">{n}</span> {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Booking() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const { session, pro: myPro } = useSession();
  const [pro, setPro] = useState<ProCard | null | undefined>(undefined);
  const [services, setServices] = useState<Service[]>([]);
  const [serviceId, setServiceId] = useState(params.get("servicio") ?? "");
  const [mode, setMode] = useState<Mode | "">("");
  const [day, setDay] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slot, setSlot] = useState("");
  const [place, setPlace] = useState<Place | null>(null);
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    const db = supabase();
    void Promise.all([
      db.from("pro_cards").select("*").eq("id", id).maybeSingle(),
      db.from("services").select("*").eq("pro_id", id).eq("active", true).order("sort").order("name"),
    ]).then(([p, s]) => {
      setPro((p.data as ProCard | null) ?? null);
      setServices((s.data ?? []) as Service[]);
    });
  }, [id]);

  const service = services.find((s) => s.id === serviceId);
  const modes = useMemo(() => (service && pro ? service.modes.filter((m) => pro.modes.includes(m)) : []), [service, pro]);
  const effectiveMode: Mode | "" = mode && modes.includes(mode) ? mode : modes.length === 1 ? modes[0] : "";
  const tz = pro?.timezone ?? "America/Mexico_City";
  const days = useMemo(() => nextDays(30, tz), [tz]);

  useEffect(() => {
    if (!service || !effectiveMode || !day) return;
    let cancelled = false;
    supabase()
      .rpc("available_slots", { p_pro: id, p_date: day, p_service: service.id, p_mode: effectiveMode })
      .then(({ data }) => {
        if (!cancelled) setSlots(((data ?? []) as { slot: string }[]).map((row) => row.slot));
      });
    return () => {
      cancelled = true;
    };
  }, [id, service, effectiveMode, day]);

  if (pro === undefined) return <Spinner />;
  if (!pro)
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <Empty title="Este profesional no está disponible" />
      </main>
    );

  async function confirm() {
    if (!session) {
      router.push(`/entrar?siguiente=${encodeURIComponent(`/agendar/${id}?servicio=${serviceId}`)}`);
      return;
    }
    if (!service || !effectiveMode || !slot) throw new Error("Elige servicio, día y horario.");
    if (effectiveMode === "domicilio" && (!place || !address.trim())) throw new Error("Escribe la dirección y marca el punto en el mapa.");
    const { data, error } = await supabase().rpc("book_appointment", {
      p_pro: id,
      p_service: service.id,
      p_starts_at: slot,
      p_mode: effectiveMode,
      p_notes: notes.trim(),
      p_address: effectiveMode === "domicilio" ? address.trim() : "",
      p_lat: effectiveMode === "domicilio" ? place?.lat : null,
      p_lng: effectiveMode === "domicilio" ? place?.lng : null,
    });
    if (error) throw new Error(dbError(error));
    router.push(`/panel/citas?nueva=${data}`);
  }

  const ready = service && effectiveMode && slot && (effectiveMode !== "domicilio" || (place && address.trim()));

  return (
    <main className="mx-auto max-w-5xl px-4 py-8">
      <Link href={`/p/${pro.id}`} className="flex items-center gap-3">
        <Avatar path={pro.avatar_path} name={pro.name} size={52} />
        <div>
          <p className="text-xs font-semibold text-muted uppercase">Agendar con</p>
          <div className="flex flex-wrap items-center gap-2">
            <h1>{pro.name}</h1>
            <Badges verified={pro.verified} featured={pro.featured} />
          </div>
        </div>
      </Link>
      {myPro?.id === pro.id && <p className="notice mt-4">Este es tu perfil profesional: así lo ven tus clientes, pero no puedes agendar contigo.</p>}
      {pro.listed === false && myPro?.id !== pro.id && (
        <p className="notice mt-4">Este profesional no está recibiendo citas por ahora. Puedes contactarlo desde su perfil.</p>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="flex flex-col gap-4">
          <Step n={1} title="Servicio">
            {services.length === 0 ? (
              <p className="text-sm text-muted">Este profesional todavía no publica servicios. Contáctalo desde su perfil.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {services.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setServiceId(s.id);
                      setSlot("");
                      setSlots(null);
                    }}
                    className={`chip text-left ${serviceId === s.id ? "chip-on" : ""}`}
                  >
                    <span className="block font-semibold">{s.name}</span>
                    <span className="block text-xs">
                      {priceLabel(s.price_type, s.price)} · {minutes(s.duration_min)}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Step>

          {service && (
            <Step n={2} title="¿Dónde?">
              <div className="flex flex-wrap gap-2">
                {modes.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`chip ${effectiveMode === m ? "chip-on" : ""}`}
                    onClick={() => {
                      setMode(m);
                      setSlot("");
                      setSlots(null);
                    }}
                  >
                    {MODE_LABEL[m]}
                  </button>
                ))}
              </div>
              {effectiveMode === "local" && (
                <p className="mt-3 text-sm text-muted">{pro.show_exact_location ? pro.address || pro.city : "El profesional te comparte la dirección exacta en su mensaje al confirmar."}</p>
              )}
              {effectiveMode === "en_linea" && <p className="mt-3 text-sm text-muted">El profesional te enviará el enlace de la videollamada al confirmar.</p>}
              {effectiveMode === "domicilio" && (
                <div className="mt-4 flex flex-col gap-3">
                  <p className="text-sm text-muted">Va a domicilio hasta {Number(pro.home_radius_km)} km. Busca tu dirección y ajusta el pin.</p>
                  <LocationPicker
                    value={place}
                    onChange={(p) => {
                      setPlace(p);
                      if (!address) setAddress(p.label === "Mi ubicación" ? "" : p.label);
                    }}
                  />
                  <PickMap value={place} onChange={(point) => setPlace({ label: "Punto en el mapa", ...point })} />
                  <label className="label">
                    Dirección completa (calle, número, colonia, referencias)
                    <input className="input" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={300} />
                  </label>
                </div>
              )}
            </Step>
          )}

          {service && effectiveMode && (
            <Step n={3} title="Día y hora">
              <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2">
                {days.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={`chip shrink-0 text-center ${day === d ? "chip-on" : ""}`}
                    onClick={() => {
                      setDay(d);
                      setSlot("");
                      setSlots(null);
                    }}
                  >
                    {dayLabel(d)}
                  </button>
                ))}
              </div>
              {day &&
                (slots === null ? (
                  <Spinner label="Buscando horarios…" />
                ) : slots.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">No hay horarios libres ese día. Prueba otro.</p>
                ) : (
                  <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                    {slots.map((s) => (
                      <button key={s} type="button" className={`chip text-center font-semibold ${slot === s ? "chip-on" : ""}`} onClick={() => setSlot(s)}>
                        {time(s, tz)}
                      </button>
                    ))}
                  </div>
                ))}
            </Step>
          )}

          {slot && (
            <Step n={4} title="Notas para el profesional (opcional)">
              <textarea
                className="input min-h-24"
                maxLength={1000}
                placeholder="Cuéntale brevemente qué necesitas."
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
              />
            </Step>
          )}
        </div>

        <aside className="lg:sticky lg:top-20 lg:self-start">
          <div className="card flex flex-col gap-3">
            <h2 className="flex items-center gap-2">
              <CalendarCheck className="size-5 text-brand" /> Tu cita
            </h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
              <dt className="text-muted">Servicio</dt>
              <dd className="font-semibold">{service?.name ?? "—"}</dd>
              <dt className="text-muted">Precio</dt>
              <dd>{service ? priceLabel(service.price_type, service.price) : "—"}</dd>
              <dt className="text-muted">Lugar</dt>
              <dd>{effectiveMode ? MODE_LABEL[effectiveMode] : "—"}</dd>
              <dt className="text-muted">Cuándo</dt>
              <dd>{slot ? `${dateLong(slot, tz)}, ${time(slot, tz)}` : "—"}</dd>
            </dl>
            <p className="flex gap-2 rounded-xl bg-paper p-3 text-xs text-muted">
              <Info className="size-4 shrink-0" />
              {pro.auto_accept
                ? "Este profesional confirma las citas al instante."
                : "El profesional debe aceptar tu solicitud. Te avisaremos en cuanto responda; si no responde a tiempo, la solicitud vence."}{" "}
              El pago se hace directamente con el profesional.
            </p>
            <ActionButton className="btn btn-primary btn-lg w-full" onAction={confirm}>
              {session ? (pro.auto_accept ? "Confirmar cita" : "Enviar solicitud") : "Entrar para agendar"}
            </ActionButton>
            {!ready && session && <p className="text-xs text-muted">Completa los pasos para continuar.</p>}
          </div>
        </aside>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<Spinner />}>
        <Booking />
      </Suspense>
    </>
  );
}
