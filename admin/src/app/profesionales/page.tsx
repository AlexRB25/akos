"use client";

import { BadgeCheck, ExternalLink, MapPin } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ProDocuments } from "@/components/Documents";
import { TrialCredits } from "@/components/TrialCredits";
import { ActionButton, Avatar, Empty, Modal, PageHeader, Spinner, Stars } from "@/components/ui";
import { categoryFamily, categoryLabel, isPaying, loadCategories, loadPlans, TRIAL_LABEL, TRIAL_PILL, trialState } from "@/lib/catalog";
import { dateShort, dateTime, MODE_LABEL, money, minutes, one, PRICE_LABEL, STATUS_LABEL, STATUS_PILL, ymd } from "@/lib/format";
import { mediaUrl, must, supabase, WEB_URL } from "@/lib/supabase";
import type { Appointment, Category, Plan, Pro, Review, Service } from "@/lib/types";

type Owner = { full_name: string; email: string; blocked: boolean };
type Row = Pro & { owner: Owner | Owner[] | null; pro_categories: { category_id: string }[] };
type Filter = "todos" | "sin_verificar" | "pago" | "vencidos" | "suspendidos" | "pausados";

const FILTERS: [Filter, string][] = [
  ["todos", "Todos"],
  ["sin_verificar", "Sin verificar"],
  ["pago", "De pago"],
  ["vencidos", "Prueba vencida"],
  ["suspendidos", "Suspendidos"],
  ["pausados", "Pausados por ellos"],
];

export default function ProsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <Pros />
    </Suspense>
  );
}

/** Perfiles profesionales: buscar, filtrar, verificar, suspender y regalar planes. */
function Pros() {
  const params = useSearchParams();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>((params.get("f") as Filter) || "todos");
  const [cat, setCat] = useState("");
  const openId = params.get("id");

  const load = useCallback(async () => {
    const { data } = await supabase()
      .from("pros")
      .select("*, owner:profiles!pros_owner_id_fkey(full_name, email, blocked), pro_categories(category_id)")
      .order("created_at", { ascending: false })
      .limit(1000);
    setRows((data ?? []) as Row[]);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
    loadCategories().then(setCats);
    loadPlans().then(setPlans);
  }, [load]);

  const list = useMemo(() => {
    if (!rows) return null;
    const text = q.trim().toLowerCase();
    const family = cat ? categoryFamily(cat, cats) : null;
    return rows.filter((p) => {
      const owner = one(p.owner);
      if (text && ![p.name, p.headline, p.city, owner?.email, owner?.full_name, p.phone].some((v) => v?.toLowerCase().includes(text))) return false;
      if (filter === "sin_verificar" && (p.verified || !p.active || p.suspended)) return false;
      if (filter === "pago" && !isPaying(p)) return false;
      if (filter === "vencidos" && trialState(p) !== "vencida") return false;
      if (filter === "suspendidos" && !p.suspended) return false;
      if (filter === "pausados" && p.active) return false;
      if (family && !p.pro_categories.some((c) => family.has(c.category_id))) return false;
      return true;
    });
  }, [rows, q, filter, cat, cats]);

  const setOpen = (id: string | null) => router.replace(id ? `/profesionales?id=${id}` : "/profesionales", { scroll: false });
  const open = rows?.find((r) => r.id === openId);
  const parents = cats.filter((c) => !c.parent_id);

  return (
    <>
      <PageHeader title="Profesionales" subtitle={rows ? `${rows.length} perfiles` : undefined} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <input className="input max-w-xs" placeholder="Nombre, ciudad, correo o teléfono" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input max-w-56" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="">Todas las categorías</option>
          {parents.map((p) => (
            <optgroup key={p.id} label={p.name}>
              <option value={p.id}>{p.name} (todas)</option>
              {cats
                .filter((c) => c.parent_id === p.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
            </optgroup>
          ))}
        </select>
        {FILTERS.map(([key, label]) => (
          <button key={key} type="button" className={`chip text-xs ${filter === key ? "chip-on" : ""}`} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>
      {!list ? (
        <Spinner />
      ) : list.length === 0 ? (
        <Empty title="Sin resultados" />
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Profesional</th>
                <th>Categorías</th>
                <th>Ciudad</th>
                <th>Plan</th>
                <th>Calificación</th>
                <th>Alta</th>
              </tr>
            </thead>
            <tbody>
              {list.map((p) => (
                <tr key={p.id} className={`cursor-pointer hover:bg-paper ${p.suspended || !p.active ? "opacity-60" : ""}`} onClick={() => setOpen(p.id)}>
                  <td>
                    <span className="flex items-center gap-2">
                      <Avatar path={p.avatar_path} name={p.name} size={32} />
                      <span>
                        <span className="flex flex-wrap items-center gap-1 font-medium">
                          {p.name}
                          {p.verified && <BadgeCheck className="size-4 text-brand" aria-label="Verificado" />}
                          {p.suspended && <span className="pill pill-bad">Suspendido</span>}
                          {!p.active && <span className="pill">Pausado</span>}
                          {one(p.owner)?.blocked && <span className="pill pill-bad">Cuenta bloqueada</span>}
                        </span>
                        <span className="block text-xs text-muted">{p.headline || (p.kind === "negocio" ? "Negocio" : "Persona")}</span>
                      </span>
                    </span>
                  </td>
                  <td className="max-w-56 text-xs text-muted">{p.pro_categories.map((c) => categoryLabel(c.category_id, cats)).join(", ") || "—"}</td>
                  <td className="text-xs">{p.city || "—"}</td>
                  <td>
                    {isPaying(p) ? (
                      <span className="pill pill-brand">{plans.find((x) => x.id === p.plan)?.name ?? p.plan}</span>
                    ) : (
                      <span className={`pill ${TRIAL_PILL[trialState(p)]}`}>{TRIAL_LABEL[trialState(p)]}</span>
                    )}
                  </td>
                  <td>{p.rating_count ? <Stars value={p.rating_avg} count={p.rating_count} size={12} /> : <span className="text-xs text-muted">—</span>}</td>
                  <td className="text-xs whitespace-nowrap">{dateShort(p.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {open && <ProDetail pro={open} cats={cats} plans={plans} onChanged={load} onClose={() => setOpen(null)} />}
    </>
  );
}

type Photo = { id: string; path: string; caption: string };

function ProDetail({ pro, cats, plans, onChanged, onClose }: { pro: Row; cats: Category[]; plans: Plan[]; onChanged: () => Promise<void>; onClose: () => void }) {
  const [services, setServices] = useState<Service[] | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [appts, setAppts] = useState<Appointment[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [hours, setHours] = useState<{ weekday: number; starts: string; ends: string }[]>([]);
  const [plan, setPlan] = useState(pro.plan === "free" ? (plans.find((p) => p.id !== "free")?.id ?? "") : pro.plan);
  const [until, setUntil] = useState(pro.plan_until ? ymd(new Date(pro.plan_until)) : "");
  const owner = one(pro.owner);

  const loadAll = useCallback(async () => {
    const db = supabase();
    const [s, ph, a, r, h] = await Promise.all([
      db.from("services").select("*").eq("pro_id", pro.id).order("sort"),
      db.from("pro_photos").select("id, path, caption").eq("pro_id", pro.id).order("sort"),
      db.from("appointments").select("*").eq("pro_id", pro.id).order("starts_at", { ascending: false }).limit(25),
      db.from("reviews").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false }).limit(25),
      db.from("pro_hours").select("weekday, starts, ends").eq("pro_id", pro.id).order("weekday").order("starts"),
    ]);
    setServices((s.data ?? []) as Service[]);
    setPhotos((ph.data ?? []) as Photo[]);
    setAppts((a.data ?? []) as Appointment[]);
    setReviews((r.data ?? []) as Review[]);
    setHours(h.data ?? []);
  }, [pro.id]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void loadAll();
  }, [loadAll]);

  const update = async (values: Partial<Pro>) => {
    await must(supabase().from("pros").update(values).eq("id", pro.id));
    await onChanged();
  };
  const paying = isPaying(pro);
  const days = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

  return (
    <Modal
      wide
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          {pro.name} {pro.verified && <BadgeCheck className="size-5 text-brand" />}
        </span>
      }
    >
      <div className="flex flex-col gap-5 text-sm">
        {/* Acciones */}
        <div className="flex flex-wrap items-start gap-2">
          <ActionButton className={`btn btn-sm ${pro.verified ? "" : "btn-primary"}`} onAction={() => update({ verified: !pro.verified })}>
            {pro.verified ? "Quitar verificación" : "Verificar"}
          </ActionButton>
          <ActionButton
            className={`btn btn-sm ${pro.suspended ? "" : "btn-danger"}`}
            confirm={pro.suspended ? undefined : "¿Suspender? Deja de aparecer en la búsqueda y nadie puede agendar con él. Solo un admin lo reactiva."}
            onAction={() => update({ suspended: !pro.suspended })}
          >
            {pro.suspended ? "Reactivar" : "Suspender"}
          </ActionButton>
          {WEB_URL && (
            <a className="btn btn-sm" href={`${WEB_URL}/p/${pro.id}`} target="_blank" rel="noreferrer">
              Ver perfil público <ExternalLink className="size-3.5" />
            </a>
          )}
        </div>

        {/* Plan */}
        <section className="rounded-2xl bg-paper p-4">
          <p className="mb-2 font-semibold">
            Plan: {paying ? (plans.find((p) => p.id === pro.plan)?.name ?? pro.plan) : "Gratis"}
            {paying && (pro.plan_until ? ` · hasta ${dateShort(pro.plan_until)}` : " · sin vencimiento")}
            {!paying && pro.plan !== "free" && pro.plan_until && <span className="text-muted"> (venció el {dateShort(pro.plan_until)})</span>}
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <label className="label">
              Regalar plan
              <select className="input" value={plan} onChange={(e) => setPlan(e.target.value)}>
                {plans
                  .filter((p) => p.id !== "free")
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({money(p.price_mxn)})
                    </option>
                  ))}
              </select>
            </label>
            <label className="label">
              Hasta (vacío = sin vencimiento)
              <input className="input" type="date" value={until} onChange={(e) => setUntil(e.target.value)} />
            </label>
            <ActionButton
              className="btn btn-sm btn-dark"
              onAction={async () => {
                if (!plan) throw new Error("Elige un plan.");
                await update({ plan, plan_until: until ? new Date(`${until}T23:59:59-06:00`).toISOString() : null });
              }}
            >
              Guardar plan
            </ActionButton>
            {pro.plan !== "free" && (
              <ActionButton className="btn btn-sm btn-danger" confirm="¿Regresar a Gratis? Si paga con Stripe, cancela también la suscripción en Stripe." onAction={() => update({ plan: "free", plan_until: null })}>
                Regresar a Gratis
              </ActionButton>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">Si el profesional paga con Stripe, el webhook vuelve a poner su plan y fecha en cada cobro.</p>
        </section>

        <TrialCredits key={`${pro.id}-${pro.trial_until}-${pro.credits}`} pro={pro} onChanged={onChanged} />

        {/* Datos */}
        <section className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1">
            <p className="text-xs font-semibold text-muted uppercase">Datos</p>
            <p>
              {pro.kind === "negocio" ? "Negocio" : "Persona"} · {pro.headline || "Sin titular"} · {pro.years_experience} años de experiencia
            </p>
            <p className="text-muted">
              Cuenta: {owner?.full_name || "Sin nombre"} · {owner?.email} {owner?.blocked && <span className="pill pill-bad">Bloqueada</span>}
            </p>
            <p>
              Cédula / licencia: {pro.license ? <strong>{pro.license}</strong> : <span className="text-muted">no capturada</span>}
            </p>
            <p className="text-muted">
              {[pro.phone && `Tel. ${pro.phone}`, pro.whatsapp && `WhatsApp ${pro.whatsapp}`, pro.public_email, pro.website, pro.instagram, pro.facebook]
                .filter(Boolean)
                .join(" · ") || "Sin datos de contacto"}
            </p>
            <p>Atiende: {pro.modes.map((m) => MODE_LABEL[m]).join(", ")}{pro.modes.includes("domicilio") && ` (hasta ${pro.home_radius_km} km, ${pro.travel_min} min de traslado)`}</p>
            <p className="text-muted">
              {pro.auto_accept ? "Acepta citas solo" : "Acepta cada cita a mano"} · alta {dateShort(pro.created_at)} ·{" "}
              {pro.rating_count ? <Stars value={pro.rating_avg} count={pro.rating_count} size={12} /> : "sin calificaciones"}
            </p>
            {pro.about && <p className="mt-1 whitespace-pre-line">{pro.about}</p>}
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs font-semibold text-muted uppercase">Ubicación</p>
            <p>
              {pro.address || "Sin dirección"} {pro.city && `· ${pro.city}`}
            </p>
            <p className="text-muted">
              {pro.lat.toFixed(5)}, {pro.lng.toFixed(5)} · {pro.show_exact_location ? "ubicación exacta pública" : "en el mapa sale aproximada"} · {pro.timezone}
            </p>
            <a className="inline-flex items-center gap-1 text-brand" href={`https://www.openstreetmap.org/?mlat=${pro.lat}&mlon=${pro.lng}#map=16/${pro.lat}/${pro.lng}`} target="_blank" rel="noreferrer">
              <MapPin className="size-4" /> Ver en el mapa
            </a>
            <p className="mt-2 text-xs font-semibold text-muted uppercase">Categorías</p>
            <p>{pro.pro_categories.map((c) => categoryLabel(c.category_id, cats)).join(", ") || <span className="text-muted">Ninguna</span>}</p>
            {pro.no_specialty && <p className="text-xs text-muted">Dice que su profesión no tiene especialidad.</p>}
            <p className="mt-2 text-xs font-semibold text-muted uppercase">Horario</p>
            <p className="text-muted">
              {hours.length
                ? days
                    .map((d, i) => {
                      const ranges = hours.filter((h) => h.weekday === i).map((h) => `${h.starts.slice(0, 5)}–${h.ends.slice(0, 5)}`);
                      return ranges.length ? `${d} ${ranges.join(", ")}` : null;
                    })
                    .filter(Boolean)
                    .join(" · ")
                : "Sin horario"}
            </p>
          </div>
        </section>

        <section>
          <p className="mb-2 text-xs font-semibold text-muted uppercase">Documentos de verificación</p>
          <ProDocuments proId={pro.id} onChanged={onChanged} />
        </section>

        {(pro.cover_path || photos.length > 0) && (
          <section>
            <p className="mb-2 text-xs font-semibold text-muted uppercase">Fotos ({photos.length})</p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {[...(pro.cover_path ? [{ id: "cover", path: pro.cover_path, caption: "Portada" }] : []), ...photos].map((ph) => (
                <a key={ph.id} href={mediaUrl(ph.path) ?? "#"} target="_blank" rel="noreferrer" className="shrink-0" title={ph.caption}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={mediaUrl(ph.path) ?? ""} alt={ph.caption} className="size-28 rounded-xl object-cover" />
                </a>
              ))}
            </div>
          </section>
        )}

        <section>
          <p className="mb-2 text-xs font-semibold text-muted uppercase">Servicios</p>
          {!services ? (
            <Spinner />
          ) : services.length === 0 ? (
            <p className="text-muted">Sin servicios.</p>
          ) : (
            <ul className="divide-y divide-line">
              {services.map((s) => (
                <li key={s.id} className={`flex flex-wrap justify-between gap-2 py-1.5 ${s.active ? "" : "opacity-50"}`}>
                  <span>
                    {s.name} {s.category_id && <span className="text-xs text-muted">· {categoryLabel(s.category_id, cats)}</span>}
                  </span>
                  <span className="text-muted">
                    {PRICE_LABEL(s.price_type, s.price)} · {minutes(s.duration_min)} · {s.modes.map((m) => MODE_LABEL[m]).join(", ")}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <p className="mb-2 text-xs font-semibold text-muted uppercase">Últimas citas</p>
          {appts.length === 0 ? (
            <p className="text-muted">Ninguna.</p>
          ) : (
            <ul className="divide-y divide-line">
              {appts.map((a) => (
                <li key={a.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                  <span className="capitalize">{dateTime(a.starts_at, pro.timezone)}</span>
                  <span className="text-muted">
                    {a.client_name || "Usuario"} · {a.service_name || "Cita"} · {MODE_LABEL[a.mode]} ·{" "}
                    <span className={`pill ${STATUS_PILL[a.status]}`}>{STATUS_LABEL[a.status]}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <p className="mb-2 text-xs font-semibold text-muted uppercase">Reseñas</p>
          {reviews.length === 0 ? (
            <p className="text-muted">Ninguna.</p>
          ) : (
            <ul className="divide-y divide-line">
              {reviews.map((r) => (
                <li key={r.id} className={`flex flex-wrap items-start justify-between gap-2 py-2 ${r.hidden ? "opacity-60" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <Stars value={r.rating} size={12} /> {r.hidden && <span className="pill pill-bad">Oculta</span>}{" "}
                    <span className="text-xs text-muted">{dateShort(r.created_at)}</span>
                    {r.comment && <span className="block">{r.comment}</span>}
                    {r.reply && <span className="block text-xs text-muted">Respuesta: {r.reply}</span>}
                  </span>
                  <ActionButton
                    className="btn btn-sm"
                    onAction={async () => {
                      await must(supabase().from("reviews").update({ hidden: !r.hidden }).eq("id", r.id));
                      await Promise.all([loadAll(), onChanged()]);
                    }}
                  >
                    {r.hidden ? "Mostrar" : "Ocultar"}
                  </ActionButton>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
