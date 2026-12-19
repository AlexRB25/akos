"use client";

import { AtSign, ChevronLeft, ChevronRight, Clock, Flag, Globe, Heart, Mail, Share2, MapPin, MessageCircle, Phone, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { SpotMap } from "@/components/LeafletMap";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { ActionButton, Avatar, Badges, Empty, Modal, Spinner, Stars } from "@/components/ui";
import { categoryPath, useCategories } from "@/lib/catalog";
import { dateShort, externalUrl, hhmm, minutes, MODE_LABEL, priceLabel, whatsappUrl, WEEKDAYS } from "@/lib/format";
import { useSession } from "@/lib/session";
import { dbError, mediaUrl, supabase } from "@/lib/supabase";
import type { ProCard, ProHour, ProPhoto, ReviewCard, Service } from "@/lib/types";

/** ¿Está abierto ahora en su zona horaria? */
function openNow(hours: ProHour[], tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date());
  const day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday")?.value ?? "");
  const now = `${(parts.find((p) => p.type === "hour")?.value ?? "00").replace("24", "00")}:${parts.find((p) => p.type === "minute")?.value ?? "00"}`;
  return hours.some((h) => h.weekday === day && hhmm(h.starts) <= now && now < hhmm(h.ends));
}

export default function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session } = useSession();
  const categories = useCategories();
  const [pro, setPro] = useState<ProCard | null | undefined>(undefined);
  const [services, setServices] = useState<Service[]>([]);
  const [hours, setHours] = useState<ProHour[]>([]);
  const [photos, setPhotos] = useState<ProPhoto[]>([]);
  const [reviews, setReviews] = useState<ReviewCard[]>([]);
  const [favorite, setFavorite] = useState(false);
  const [viewer, setViewer] = useState<number | null>(null);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    const db = supabase();
    void Promise.all([
      db.from("pro_cards").select("*").eq("id", id).maybeSingle(),
      db.from("services").select("*").eq("pro_id", id).eq("active", true).order("sort").order("name"),
      db.from("pro_hours").select("*").eq("pro_id", id).order("weekday").order("starts"),
      db.from("pro_photos").select("*").eq("pro_id", id).order("sort").order("created_at", { ascending: false }),
      db.from("review_cards").select("*").eq("pro_id", id).order("created_at", { ascending: false }).limit(50),
    ]).then(([p, s, h, f, r]) => {
      setPro((p.data as ProCard | null) ?? null);
      setServices((s.data ?? []) as Service[]);
      setHours((h.data ?? []) as ProHour[]);
      setPhotos((f.data ?? []) as ProPhoto[]);
      setReviews((r.data ?? []) as ReviewCard[]);
    });
  }, [id]);

  useEffect(() => {
    if (!session) return;
    supabase()
      .from("favorites")
      .select("pro_id")
      .eq("pro_id", id)
      .maybeSingle()
      .then(({ data }) => setFavorite(Boolean(data)));
  }, [session, id]);

  const open = useMemo(() => (pro ? openNow(hours, pro.timezone) : false), [pro, hours]);

  if (pro === undefined)
    return (
      <>
        <SiteHeader />
        <Spinner />
      </>
    );
  if (!pro)
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-3xl px-4 py-12">
          <Empty title="Este perfil no está disponible">
            Puede que el profesional lo haya pausado. <Link href="/buscar" className="font-semibold text-brand">Buscar otros</Link>
          </Empty>
        </main>
      </>
    );

  const needLogin = () => router.push(`/entrar?siguiente=${encodeURIComponent(`/p/${id}`)}`);
  async function toggleFavorite() {
    if (!session) return needLogin();
    const db = supabase();
    const { error } = favorite
      ? await db.from("favorites").delete().eq("pro_id", id).eq("user_id", session.user.id)
      : await db.from("favorites").insert({ pro_id: id, user_id: session.user.id });
    if (error) throw new Error(dbError(error));
    setFavorite(!favorite);
  }

  const cover = mediaUrl(pro.cover_path);
  const byDay = WEEKDAYS.map((_, day) => hours.filter((h) => h.weekday === day));

  return (
    <>
      <SiteHeader />
      <div className="relative h-44 bg-ink md:h-64">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="h-full w-full object-cover opacity-90" />
        ) : (
          <div className="absolute inset-0 overflow-hidden">
            <div className="absolute -top-20 -right-20 h-80 w-80 rotate-45 rounded-[60px] bg-brand" />
          </div>
        )}
      </div>
      <main className="mx-auto max-w-6xl px-4">
        <div className="-mt-14 flex flex-wrap items-end gap-4">
          <div className="rounded-full border-4 border-paper bg-paper">
            <Avatar path={pro.avatar_path} name={pro.name} size={112} />
          </div>
          <div className="min-w-0 flex-1 pb-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-3xl">{pro.name}</h1>
              <Badges verified={pro.verified} featured={pro.featured} />
            </div>
            {pro.headline && <p className="text-muted">{pro.headline}</p>}
            <div className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted">
              {pro.rating_count > 0 ? <Stars value={pro.rating_avg} count={pro.rating_count} /> : <span>Aún sin calificaciones</span>}
              {pro.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="size-3.5" /> {pro.city}
                </span>
              )}
              <span className={`inline-flex items-center gap-1 font-semibold ${open ? "text-money" : ""}`}>
                <Clock className="size-3.5" /> {open ? "Abierto ahora" : "Cerrado ahora"}
              </span>
            </div>
          </div>
          <div className="flex gap-2 pb-1">
            <ActionButton className={`btn ${favorite ? "border-brand text-brand" : ""}`} onAction={toggleFavorite}>
              <Heart className={`size-4 ${favorite ? "fill-brand" : ""}`} /> {favorite ? "Guardado" : "Guardar"}
            </ActionButton>
            {pro.listed === false ? (
              <span className="btn cursor-default opacity-70">No recibe citas por ahora</span>
            ) : (
              <Link href={`/agendar/${pro.id}`} className="btn btn-primary">
                Agendar cita
              </Link>
            )}
          </div>
        </div>

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-1.5">
              {pro.category_ids.map((c) => (
                <Link key={c} href={`/buscar?cat=${c}`} className="pill pill-dark">
                  {categoryPath(categories, c)}
                </Link>
              ))}
              {pro.modes.map((m) => (
                <span key={m} className="pill">
                  {MODE_LABEL[m]}
                </span>
              ))}
              {pro.years_experience > 0 && <span className="pill">{pro.years_experience} años de experiencia</span>}
              {pro.has_license && <span className="pill">Cédula/licencia registrada</span>}
            </div>

            {pro.about && (
              <section className="card">
                <h2>Acerca de</h2>
                <p className="mt-2 text-sm leading-relaxed whitespace-pre-line text-ink/85">{pro.about}</p>
              </section>
            )}

            <section className="card">
              <h2>Servicios</h2>
              {services.length === 0 ? (
                <p className="mt-2 text-sm text-muted">Todavía no hay servicios publicados.</p>
              ) : (
                <ul className="mt-3 divide-y divide-line">
                  {services.map((s) => (
                    <li key={s.id} className="flex flex-wrap items-center gap-3 py-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{s.name}</p>
                        {s.description && <p className="text-sm text-muted">{s.description}</p>}
                        <p className="mt-0.5 text-xs text-muted">
                          {minutes(s.duration_min)} · {s.modes.map((m) => MODE_LABEL[m]).join(", ")}
                        </p>
                      </div>
                      <span className="font-bold">{priceLabel(s.price_type, s.price)}</span>
                      {pro.listed !== false && (
                        <Link href={`/agendar/${pro.id}?servicio=${s.id}`} className="btn btn-sm btn-dark">
                          Agendar
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {photos.length > 0 && (
              <section className="card">
                <h2>Trabajos</h2>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {photos.map((photo, index) => (
                    <button key={photo.id} type="button" className="group relative aspect-square cursor-zoom-in overflow-hidden rounded-xl bg-paper" onClick={() => setViewer(index)}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={mediaUrl(photo.path)!} alt={photo.caption} className="h-full w-full object-cover transition group-hover:scale-105" />
                      {photo.caption && (
                        <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-2 pt-6 pb-1.5 text-left text-xs text-white">
                          {photo.caption}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="card">
              <div className="flex items-center justify-between">
                <h2>Opiniones</h2>
                {pro.rating_count > 0 && <Stars value={pro.rating_avg} count={pro.rating_count} />}
              </div>
              {reviews.length === 0 ? (
                <p className="mt-2 text-sm text-muted">Sé la primera persona en calificar después de tu cita.</p>
              ) : (
                <ul className="mt-3 flex flex-col gap-4">
                  {reviews.map((r) => (
                    <li key={r.id} className="flex gap-3">
                      <Avatar path={r.client_avatar} name={r.client_name} size={36} />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-sm">
                          <span className="font-semibold">{r.client_name}</span>
                          <span className="text-brand">{"★".repeat(r.rating)}<span className="text-line">{"★".repeat(5 - r.rating)}</span></span>
                          <span className="text-xs text-muted">{dateShort(r.created_at)}</span>
                        </div>
                        {r.service_name && <p className="text-xs text-muted">{r.service_name}</p>}
                        {r.comment && <p className="mt-1 text-sm">{r.comment}</p>}
                        {r.reply && (
                          <p className="mt-2 rounded-xl bg-paper px-3 py-2 text-sm">
                            <span className="font-semibold">Respuesta: </span>
                            {r.reply}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <aside className="flex flex-col gap-4">
            <section className="card flex flex-col gap-2">
              <h2>Contacto</h2>
              {pro.whatsapp && (
                <a className="btn justify-start" href={whatsappUrl(pro.whatsapp, `Hola ${pro.name}, te encontré en Akos.`)} target="_blank" rel="noreferrer">
                  <MessageCircle className="size-4" /> WhatsApp
                </a>
              )}
              {pro.phone && (
                <a className="btn justify-start" href={`tel:${pro.phone}`}>
                  <Phone className="size-4" /> {pro.phone}
                </a>
              )}
              {pro.public_email && (
                <a className="btn justify-start" href={`mailto:${pro.public_email}`}>
                  <Mail className="size-4" /> {pro.public_email}
                </a>
              )}
              {pro.website && (
                <a className="btn justify-start" href={externalUrl(pro.website)} target="_blank" rel="noreferrer">
                  <Globe className="size-4" /> Sitio web
                </a>
              )}
              {pro.instagram && (
                <a className="btn justify-start" href={externalUrl(pro.instagram.startsWith("@") ? `instagram.com/${pro.instagram.slice(1)}` : pro.instagram)} target="_blank" rel="noreferrer">
                  <AtSign className="size-4" /> Instagram
                </a>
              )}
              {pro.facebook && (
                <a className="btn justify-start" href={externalUrl(pro.facebook)} target="_blank" rel="noreferrer">
                  <Share2 className="size-4" /> Facebook
                </a>
              )}
              {!pro.whatsapp && !pro.phone && !pro.public_email && !pro.website && (
                <p className="text-sm text-muted">Agenda en línea para ponerte en contacto.</p>
              )}
            </section>

            <section className="card">
              <h2>Horario</h2>
              <ul className="mt-2 text-sm">
                {byDay.map((ranges, day) => (
                  <li key={day} className="flex justify-between border-b border-line/60 py-1.5 last:border-0">
                    <span className="font-medium">{WEEKDAYS[day]}</span>
                    <span className={ranges.length ? "" : "text-muted"}>
                      {ranges.length ? ranges.map((r) => `${hhmm(r.starts)}–${hhmm(r.ends)}`).join(", ") : "Cerrado"}
                    </span>
                  </li>
                ))}
              </ul>
            </section>

            <section className="card">
              <h2>Ubicación</h2>
              <SpotMap lat={pro.lat} lng={pro.lng} approx={!pro.show_exact_location} className="mt-3 h-56 w-full rounded-xl" />
              <p className="mt-2 text-sm text-muted">
                {pro.show_exact_location ? pro.address || pro.city : `Zona aproximada${pro.city ? ` en ${pro.city}` : ""}. El profesional te comparte la dirección al confirmar tu cita.`}
              </p>
              {pro.modes.includes("domicilio") && <p className="mt-1 text-sm">Va a domicilio hasta {Number(pro.home_radius_km)} km.</p>}
              {pro.show_exact_location && (
                <a className="btn btn-sm mt-3" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${pro.lat},${pro.lng}`}>
                  Cómo llegar
                </a>
              )}
            </section>

            <button type="button" className="inline-flex items-center gap-1 self-start text-xs text-muted hover:text-bad" onClick={() => (session ? setReporting(true) : needLogin())}>
              <Flag className="size-3.5" /> Reportar este perfil
            </button>
          </aside>
        </div>
      </main>
      <SiteFooter />

      {viewer !== null && photos[viewer] && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center bg-black/90 p-4" onClick={() => setViewer(null)}>
          <button type="button" className="absolute top-4 right-4 cursor-pointer text-white" aria-label="Cerrar">
            <X className="size-7" />
          </button>
          {photos.length > 1 && (
            <button
              type="button"
              className="absolute left-2 cursor-pointer rounded-full bg-white/10 p-2 text-white"
              aria-label="Anterior"
              onClick={(event) => {
                event.stopPropagation();
                setViewer((viewer - 1 + photos.length) % photos.length);
              }}
            >
              <ChevronLeft className="size-6" />
            </button>
          )}
          <figure className="max-h-full max-w-4xl" onClick={(event) => event.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={mediaUrl(photos[viewer].path)!} alt={photos[viewer].caption} className="max-h-[80vh] rounded-xl object-contain" />
            {photos[viewer].caption && <figcaption className="mt-2 text-center text-sm text-white/80">{photos[viewer].caption}</figcaption>}
          </figure>
          {photos.length > 1 && (
            <button
              type="button"
              className="absolute right-2 cursor-pointer rounded-full bg-white/10 p-2 text-white"
              aria-label="Siguiente"
              onClick={(event) => {
                event.stopPropagation();
                setViewer((viewer + 1) % photos.length);
              }}
            >
              <ChevronRight className="size-6" />
            </button>
          )}
        </div>
      )}

      {reporting && session && <ReportModal proId={pro.id} userId={session.user.id} onClose={() => setReporting(false)} />}
    </>
  );
}

function ReportModal({ proId, userId, onClose }: { proId: string; userId: string; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [done, setDone] = useState(false);
  return (
    <Modal title="Reportar perfil" onClose={onClose}>
      {done ? (
        <p className="success">Gracias. Nuestro equipo lo revisará.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <textarea className="input min-h-28" placeholder="¿Qué pasa con este perfil? (datos falsos, mal trato, contenido inapropiado…)" value={reason} onChange={(event) => setReason(event.target.value)} />
          <ActionButton
            className="btn btn-primary"
            onAction={async () => {
              if (reason.trim().length < 5) throw new Error("Cuéntanos un poco más.");
              const { error } = await supabase().from("reports").insert({ reporter_id: userId, pro_id: proId, reason: reason.trim() });
              if (error) throw new Error(dbError(error));
              setDone(true);
            }}
          >
            Enviar reporte
          </ActionButton>
        </div>
      )}
    </Modal>
  );
}
