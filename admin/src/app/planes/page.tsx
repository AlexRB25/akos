"use client";

import { Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Modal, PageHeader, Spinner } from "@/components/ui";
import { benefitText, loadFeatures, loadPlans, loadSettings } from "@/lib/catalog";
import { dateShort, money } from "@/lib/format";
import { dbError, must, supabase } from "@/lib/supabase";
import type { AppSettings, Plan, PlanFeature } from "@/lib/types";

const empty: Plan = {
  id: "",
  name: "",
  price_mxn: 0,
  billing_interval: "month",
  search_boost: 0,
  features: [],
  active: true,
  sort: 0,
  benefits: {},
  description: "",
  stripe_product_id: null,
  stripe_price_id: null,
  stripe_synced_at: null,
};

/** "Plan Premium Plus" → "plan_premium_plus" (identificador de planes y beneficios). */
const snake = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 30);

/** Crea o actualiza el producto y el precio del plan en Stripe (ruta de servidor del admin). */
async function syncStripe(planId: string) {
  const { data } = await supabase().auth.getSession();
  const response = await fetch("/api/stripe/plan", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
    body: JSON.stringify({ plan: planId }),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error ?? "No se pudo sincronizar con Stripe.");
}

function StripeState({ plan }: { plan: Plan }) {
  if (plan.id === "free" || plan.price_mxn <= 0) return <span className="pill">Sin cobro</span>;
  if (plan.stripe_price_id) return <span className="pill pill-ok">Stripe al día{plan.stripe_synced_at ? ` · ${dateShort(plan.stripe_synced_at)}` : ""}</span>;
  if (plan.stripe_product_id) return <span className="pill pill-warn">El precio cambió: sincroniza</span>;
  return <span className="pill pill-warn">Falta en Stripe</span>;
}

/** Planes de los profesionales: precio (Stripe), beneficios con cantidades y ajustes de prueba, créditos y promociones. */
export default function Plans() {
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [features, setFeatures] = useState<PlanFeature[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [edit, setEdit] = useState<{ plan: Plan; isNew: boolean } | null>(null);
  const [editFeature, setEditFeature] = useState<{ feature: PlanFeature; isNew: boolean } | null>(null);
  const [offerSync, setOfferSync] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [list, feats, cfg, pros] = await Promise.all([
      loadPlans(),
      loadFeatures(),
      loadSettings(),
      supabase().from("pros").select("plan, plan_until").limit(100000),
    ]);
    const now = new Date();
    const c: Record<string, number> = {};
    for (const p of pros.data ?? []) {
      const plan = p.plan !== "free" && p.plan_until && new Date(p.plan_until) <= now ? "free" : p.plan;
      c[plan] = (c[plan] ?? 0) + 1;
    }
    setCounts(c);
    setFeatures(feats);
    setSettings(cfg);
    setPlans(list);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  const activeFeatures = features.filter((f) => f.active);

  return (
    <>
      <PageHeader
        title="Planes"
        subtitle="Lo que pagan los profesionales. Cada plan dice qué beneficios incluye y cuántos; los de Akos se aplican solos (fotos, servicios, categorías, promociones, insignia). El cobro se hace con Stripe."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setEdit({ plan: { ...empty, sort: (plans?.length ?? 0) + 1 }, isNew: true })}>
            <Plus className="size-4" /> Nuevo plan
          </button>
        }
      />
      {!plans ? (
        <Spinner />
      ) : (
        <div className="flex flex-col gap-8">
          {offerSync && (
            <div className="card flex flex-wrap items-center justify-between gap-3 border-brand">
              <p className="text-sm">
                Guardaste <strong>{plans.find((p) => p.id === offerSync)?.name}</strong>. ¿Lo subimos a Stripe ahora para que se pueda cobrar con ese precio?
              </p>
              <div className="flex gap-2">
                <ActionButton
                  className="btn btn-primary btn-sm"
                  onAction={async () => {
                    await syncStripe(offerSync);
                    setOfferSync(null);
                    await load();
                  }}
                >
                  <RefreshCw className="size-3.5" /> Sincronizar con Stripe
                </ActionButton>
                <button type="button" className="btn btn-sm" onClick={() => setOfferSync(null)}>
                  Después
                </button>
              </div>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((p) => (
              <section key={p.id} className={`card flex flex-col gap-2 ${p.active ? "" : "opacity-60"}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <h2>{p.name}</h2>
                  <span className="text-xs text-muted">{p.id}</span>
                </div>
                <p className="text-2xl font-bold">
                  {money(p.price_mxn)} <span className="text-sm font-normal text-muted">/ {p.billing_interval === "year" ? "año" : "mes"}</span>
                </p>
                {p.description && <p className="text-sm text-muted">{p.description}</p>}
                <p className="flex flex-wrap gap-1">
                  <span className={`pill ${p.search_boost > 0 ? "pill-brand" : ""}`}>Prioridad en búsqueda: {p.search_boost}</span>
                  {!p.active && <span className="pill">Inactivo</span>}
                  <span className="pill">{counts[p.id] ?? 0} profesionales</span>
                  <StripeState plan={p} />
                </p>
                <ul className="list-disc pl-5 text-sm">
                  {activeFeatures.map((f) => {
                    const text = benefitText(f, p.benefits?.[f.key]);
                    return text ? <li key={f.key}>{text}</li> : null;
                  })}
                  {p.features.map((f) => (
                    <li key={f} className="text-muted">
                      {f}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex flex-wrap gap-2">
                  <button type="button" className="btn btn-sm" onClick={() => setEdit({ plan: p, isNew: false })}>
                    Editar
                  </button>
                  {p.id !== "free" && p.price_mxn > 0 && (
                    <ActionButton
                      className="btn btn-sm"
                      onAction={async () => {
                        await syncStripe(p.id);
                        await load();
                      }}
                    >
                      <RefreshCw className="size-3.5" /> Sincronizar con Stripe
                    </ActionButton>
                  )}
                </div>
              </section>
            ))}
          </div>

          <section>
            <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2>Beneficios</h2>
                <p className="text-sm text-muted">
                  Lo que se puede incluir en un plan. Los de Akos se aplican solos; los que crees tú solo se muestran en la página de precios.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  setEditFeature({
                    feature: { key: "", name: "", kind: "si_no", unit: "", description: "", system: false, sort: features.length + 1, active: true },
                    isNew: true,
                  })
                }
              >
                <Plus className="size-4" /> Nuevo beneficio
              </button>
            </div>
            <div className="card divide-y divide-line p-0">
              {features.map((f) => (
                <div key={f.key} className={`flex flex-wrap items-center gap-3 px-4 py-3 ${f.active ? "" : "opacity-60"}`}>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">
                      {f.name} <span className="text-xs font-normal text-muted">{f.key}</span>
                    </p>
                    {f.description && <p className="text-sm text-muted">{f.description}</p>}
                  </div>
                  <span className="pill">{f.kind === "cantidad" ? `Cantidad${f.unit ? ` (${f.unit})` : ""}` : "Sí / no"}</span>
                  {f.system ? <span className="pill pill-brand">Lo aplica Akos</span> : <span className="pill">Solo se muestra</span>}
                  {!f.active && <span className="pill">Inactivo</span>}
                  <button type="button" className="btn btn-sm" aria-label="Editar" onClick={() => setEditFeature({ feature: f, isNew: false })}>
                    <Pencil className="size-3.5" />
                  </button>
                  {!f.system && (
                    <ActionButton
                      className="btn btn-sm btn-danger"
                      confirm={`¿Borrar «${f.name}»? Se quita de todos los planes.`}
                      onAction={async () => {
                        await must(supabase().from("plan_features").delete().eq("key", f.key));
                        await load();
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </ActionButton>
                  )}
                </div>
              ))}
            </div>
          </section>

          {settings && <SettingsForm settings={settings} onSaved={load} />}
        </div>
      )}
      {edit && (
        <Editor
          {...edit}
          features={activeFeatures}
          onClose={() => setEdit(null)}
          onSaved={async (saved) => {
            setEdit(null);
            await load();
            if (saved.id !== "free" && saved.price_mxn > 0 && !saved.stripe_price_id) setOfferSync(saved.id);
          }}
        />
      )}
      {editFeature && (
        <FeatureEditor
          {...editFeature}
          onClose={() => setEditFeature(null)}
          onSaved={async () => {
            setEditFeature(null);
            await load();
          }}
        />
      )}
    </>
  );
}

function Editor({
  plan,
  isNew,
  features,
  onClose,
  onSaved,
}: {
  plan: Plan;
  isNew: boolean;
  features: PlanFeature[];
  onClose: () => void;
  onSaved: (saved: Plan) => Promise<void>;
}) {
  const [p, setP] = useState(plan);
  const [extra, setExtra] = useState(plan.features.join("\n"));
  const [benefits, setBenefits] = useState<Record<string, number | boolean>>({ ...(plan.benefits ?? {}) });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isFree = p.id === "free";

  const setBenefit = (key: string, value: number | boolean | undefined) =>
    setBenefits((current) => {
      const next = { ...current };
      if (value === undefined || value === false) delete next[key];
      else next[key] = value;
      return next;
    });

  return (
    <Modal title={isNew ? "Nuevo plan" : `Editar ${plan.name}`} onClose={onClose} wide>
      <form
        className="flex flex-col gap-4"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          const id = isNew ? p.id || snake(p.name) : p.id;
          if (!/^[a-z0-9_]{2,30}$/.test(id)) return setError("El identificador lleva minúsculas, números o guion bajo (2 a 30).");
          if (p.name.trim().length < 2) return setError("Escribe un nombre.");
          setBusy(true);
          const values = {
            id,
            name: p.name.trim(),
            price_mxn: p.price_mxn,
            billing_interval: p.billing_interval,
            search_boost: p.search_boost,
            sort: p.sort,
            active: p.active,
            description: p.description.trim(),
            benefits,
            features: extra
              .split("\n")
              .map((f) => f.trim())
              .filter(Boolean),
          };
          const db = supabase().from("plans");
          const { data, error } = isNew ? await db.insert(values).select().single() : await db.update(values).eq("id", plan.id).select().single();
          setBusy(false);
          if (error) return setError(/duplicate/.test(error.message) ? "Ya existe un plan con ese identificador." : dbError(error));
          await onSaved(data as Plan);
        }}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="label">
            Nombre
            <input className="input" value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} autoFocus={isNew} />
          </label>
          <label className="label">
            Identificador
            <input
              className="input"
              value={isNew ? p.id || snake(p.name) : p.id}
              disabled={!isNew}
              onChange={(e) => setP({ ...p, id: e.target.value.toLowerCase() })}
            />
          </label>
          <label className="label">
            Orden
            <input className="input" type="number" value={p.sort} onChange={(e) => setP({ ...p, sort: Number(e.target.value) || 0 })} />
          </label>
          <label className="label">
            Precio (MXN)
            <input
              className="input"
              type="number"
              min={0}
              step="0.01"
              disabled={isFree}
              value={p.price_mxn}
              onChange={(e) => setP({ ...p, price_mxn: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="label">
            Cobro
            <select className="input" value={p.billing_interval} disabled={isFree} onChange={(e) => setP({ ...p, billing_interval: e.target.value as Plan["billing_interval"] })}>
              <option value="month">Mensual</option>
              <option value="year">Anual</option>
            </select>
          </label>
          <label className="label">
            Prioridad en búsqueda (0 = normal)
            <input className="input" type="number" min={0} value={p.search_boost} onChange={(e) => setP({ ...p, search_boost: Math.max(0, Number(e.target.value) || 0) })} />
          </label>
        </div>
        <label className="label">
          Descripción corta (opcional)
          <input className="input" maxLength={200} value={p.description} onChange={(e) => setP({ ...p, description: e.target.value })} />
        </label>

        <div>
          <p className="mb-2 text-sm font-semibold">Beneficios</p>
          <div className="card divide-y divide-line p-0">
            {features.map((f) => {
              const value = benefits[f.key];
              const included = value !== undefined && value !== false;
              return (
                <div key={f.key} className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm">
                  <label className="flex min-w-48 flex-1 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={included}
                      onChange={(e) => setBenefit(f.key, e.target.checked ? (f.kind === "cantidad" ? 1 : true) : undefined)}
                    />
                    <span>
                      {f.name}
                      {f.system && <span className="ml-1 text-xs text-brand">· lo aplica Akos</span>}
                    </span>
                  </label>
                  {f.kind === "cantidad" && included && (
                    <>
                      <input
                        className="input w-24"
                        type="number"
                        min={1}
                        disabled={value === true}
                        value={value === true ? "" : Number(value)}
                        onChange={(e) => setBenefit(f.key, Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                      />
                      <span className="text-muted">{f.unit}</span>
                      <label className="flex items-center gap-1">
                        <input type="checkbox" checked={value === true} onChange={(e) => setBenefit(f.key, e.target.checked ? true : 1)} /> Ilimitado
                      </label>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-1 text-xs text-muted">Sin marcar = el plan no lo incluye (por ejemplo, sin «Fotos de trabajos» no puede subir fotos).</p>
        </div>

        <label className="label">
          Líneas extra para la página de precios (una por línea)
          <textarea className="input" rows={3} value={extra} onChange={(e) => setExtra(e.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={p.active} disabled={isFree} onChange={(e) => setP({ ...p, active: e.target.checked })} /> Activo (se ofrece en la página de precios)
        </label>
        {!isNew && !isFree && (
          <p className="text-xs text-muted">
            Cambiar el precio o el cobro crea un precio nuevo en Stripe al sincronizar; las suscripciones que ya existen siguen con su precio.
          </p>
        )}
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          Guardar
        </button>
      </form>
    </Modal>
  );
}

function FeatureEditor({ feature, isNew, onClose, onSaved }: { feature: PlanFeature; isNew: boolean; onClose: () => void; onSaved: () => Promise<void> }) {
  const [f, setF] = useState(feature);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={isNew ? "Nuevo beneficio" : `Editar ${feature.name}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setError("");
          const key = isNew ? snake(f.name) : f.key;
          if (f.name.trim().length < 2) return setError("Escribe un nombre.");
          if (!/^[a-z0-9_]{2,30}$/.test(key)) return setError("El nombre necesita al menos dos letras o números.");
          setBusy(true);
          const values = { name: f.name.trim(), kind: f.kind, unit: f.unit.trim(), description: f.description.trim(), sort: f.sort, active: f.active };
          const db = supabase().from("plan_features");
          const { error } = isNew ? await db.insert({ ...values, key }) : await db.update(values).eq("key", f.key);
          setBusy(false);
          if (error) return setError(/duplicate/.test(error.message) ? "Ya existe un beneficio con ese nombre." : dbError(error));
          await onSaved();
        }}
      >
        {f.system && <p className="pill pill-brand self-start">Lo aplica Akos: no cambia de tipo ni se borra</p>}
        <label className="label">
          Nombre
          <input className="input" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} autoFocus />
          {isNew && f.name && <span className="text-muted">Clave: {snake(f.name)}</span>}
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            Tipo
            <select className="input" value={f.kind} disabled={f.system} onChange={(e) => setF({ ...f, kind: e.target.value as PlanFeature["kind"] })}>
              <option value="si_no">Sí / no</option>
              <option value="cantidad">Cantidad</option>
            </select>
          </label>
          <label className="label">
            Unidad (para cantidad)
            <input className="input" value={f.unit} maxLength={30} placeholder="fotos, horas…" disabled={f.kind !== "cantidad"} onChange={(e) => setF({ ...f, unit: e.target.value })} />
          </label>
        </div>
        <label className="label">
          Descripción
          <input className="input" value={f.description} maxLength={200} onChange={(e) => setF({ ...f, description: e.target.value })} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            Orden
            <input className="input" type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) || 0 })} />
          </label>
          <label className="mt-5 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Activo
          </label>
        </div>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          Guardar
        </button>
      </form>
    </Modal>
  );
}

function SettingsForm({ settings, onSaved }: { settings: AppSettings; onSaved: () => Promise<void> }) {
  const [s, setS] = useState(settings);
  const [msg, setMsg] = useState("");
  const num = (value: string, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(value) || 0)));
  return (
    <section>
      <h2>Prueba gratis, créditos y promociones</h2>
      <p className="mb-3 text-sm text-muted">Se aplican a toda la plataforma. La prueba cuenta desde que el profesional crea su perfil.</p>
      <div className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="label">
          Días de prueba gratis
          <input className="input" type="number" min={0} max={365} value={s.trial_days} onChange={(e) => setS({ ...s, trial_days: num(e.target.value, 0, 365) })} />
          <span className="text-muted">0 = el plan gratis no vence. Solo aplica a los perfiles nuevos.</span>
        </label>
        <label className="label">
          Créditos por cuenta invitada
          <input
            className="input"
            type="number"
            min={0}
            value={s.referral_credits}
            onChange={(e) => setS({ ...s, referral_credits: num(e.target.value, 0, 10000) })}
          />
        </label>
        <label className="label">
          Créditos para un mes gratis
          <input
            className="input"
            type="number"
            min={1}
            value={s.credits_per_month}
            onChange={(e) => setS({ ...s, credits_per_month: num(e.target.value, 1, 100000) })}
          />
          <span className="text-muted">
            = {Math.ceil(s.credits_per_month / Math.max(s.referral_credits, 1))} cuentas invitadas por mes gratis.
          </span>
        </label>
        <label className="label">
          Radio máximo de una promoción (km)
          <input
            className="input"
            type="number"
            min={1}
            max={500}
            value={s.promo_max_radius_km}
            onChange={(e) => setS({ ...s, promo_max_radius_km: num(e.target.value, 1, 500) })}
          />
        </label>
        <label className="mt-5 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={s.promo_review} onChange={(e) => setS({ ...s, promo_review: e.target.checked })} /> Revisar las promociones antes de publicarlas
        </label>
        <div className="flex items-end gap-3">
          <ActionButton
            className="btn btn-primary"
            onAction={async () => {
              setMsg("");
              await must(
                supabase()
                  .from("app_settings")
                  .update({
                    trial_days: s.trial_days,
                    referral_credits: s.referral_credits,
                    credits_per_month: s.credits_per_month,
                    promo_review: s.promo_review,
                    promo_max_radius_km: s.promo_max_radius_km,
                    updated_at: new Date().toISOString(),
                  })
                  .eq("id", 1),
              );
              setMsg("Guardado.");
              await onSaved();
            }}
          >
            Guardar ajustes
          </ActionButton>
          {msg && <span className="text-sm text-money">{msg}</span>}
        </div>
      </div>
    </section>
  );
}
