"use client";

import { Check, Coins, X } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, PageHeader, Spinner } from "@/components/ui";
import { dateShort, money } from "@/lib/format";
import { benefitText, trialState } from "@/lib/plan";
import { rpc } from "@/lib/pro";
import { useSession } from "@/lib/session";
import { api, supabase } from "@/lib/supabase";
import type { Plan, PlanFeature, TrialExtension } from "@/lib/types";

export default function PlanPage() {
  const { pro } = useSession();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [features, setFeatures] = useState<PlanFeature[]>([]);

  useEffect(() => {
    const db = supabase();
    void Promise.all([
      db.from("plans").select("*").eq("active", true).order("sort"),
      db.from("plan_features").select("*").eq("active", true).order("sort"),
    ]).then(([p, f]) => {
      setFeatures((f.data ?? []) as PlanFeature[]);
      setPlans((p.data ?? []) as Plan[]);
    });
  }, []);

  if (!pro || !plans) return <Spinner />;
  const state = trialState(pro);
  const paid = state.kind === "paid";
  const current = paid ? pro.plan : "free";
  const go = async (path: string, body: unknown) => {
    const { url } = await api<{ url: string }>(path, body);
    window.location.href = url;
  };

  return (
    <>
      <PageHeader
        title="Plan"
        subtitle={
          paid
            ? pro.plan_until
              ? `Tu plan ${plans.find((p) => p.id === pro.plan)?.name ?? pro.plan} está activo hasta el ${dateShort(pro.plan_until)} y se renueva solo.`
              : "Tienes un plan de pago regalado por Akos."
            : "Estás en el plan Gratis."
        }
        actions={
          <>
            <Link href="/profesional/creditos" className="btn">
              <Coins className="size-4" /> Créditos ({pro.credits ?? 0})
            </Link>
            {paid && pro.plan_until && <ActionButton onAction={() => go("/api/stripe/portal", {})}>Administrar o cancelar plan</ActionButton>}
          </>
        }
      />

      {!paid && <TrialCard />}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {plans.map((plan) => {
          const price = Number(plan.price_mxn);
          return (
            <section key={plan.id} className={`card flex flex-col gap-4 ${plan.search_boost > 0 ? "border-brand ring-2 ring-brand/15" : ""}`}>
              <div>
                <p className="text-sm font-bold text-muted uppercase">{plan.name}</p>
                <p className="mt-1 text-3xl font-black">
                  {price ? money(plan.price_mxn) : "Gratis"}
                  {price > 0 && <span className="text-sm font-semibold text-muted"> / {plan.billing_interval === "year" ? "año" : "mes"}</span>}
                </p>
                {plan.description && <p className="mt-1 text-sm text-muted">{plan.description}</p>}
              </div>
              <ul className="flex flex-1 flex-col gap-2 text-sm">
                {features.map((feature) => {
                  const text = benefitText(feature, plan.benefits?.[feature.key]);
                  return (
                    <li key={feature.key} className={`flex gap-2 ${text ? "" : "text-muted line-through"}`} title={feature.description}>
                      {text ? <Check className="size-4 shrink-0 text-brand" /> : <X className="size-4 shrink-0" />} {text ?? feature.name}
                    </li>
                  );
                })}
                {plan.search_boost > 0 && (
                  <li className="flex gap-2">
                    <Check className="size-4 shrink-0 text-brand" /> Prioridad en las búsquedas
                  </li>
                )}
                {plan.features.map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="size-4 shrink-0 text-brand" /> {f}
                  </li>
                ))}
              </ul>
              {current === plan.id ? (
                <span className="btn pointer-events-none">Tu plan actual</span>
              ) : price > 0 && !paid ? (
                <ActionButton className="btn btn-primary" onAction={() => go("/api/stripe/checkout", { plan: plan.id })}>
                  Contratar {plan.name}
                </ActionButton>
              ) : null}
            </section>
          );
        })}
      </div>
      <p className="mt-4 text-xs text-muted">Pagos seguros con Stripe. Cancela cuando quieras desde «Administrar o cancelar plan»; el plan sigue activo hasta el fin del periodo pagado.</p>
    </>
  );
}

/** Prueba gratis: cuánto queda y pedir más días. */
function TrialCard() {
  const { pro, reload } = useSession();
  const [last, setLast] = useState<TrialExtension | null | undefined>(undefined);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("trial_extensions").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false }).limit(1);
    setLast(((data ?? [])[0] as TrialExtension | undefined) ?? null);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro) return null;
  const state = trialState(pro);
  if (state.kind === "paid") return null;

  return (
    <section className={`card mb-6 flex flex-col gap-3 ${state.kind === "expired" ? "border-bad" : state.kind === "trial" && state.daysLeft <= 7 ? "border-warn" : ""}`}>
      <div>
        <h2>Tu prueba gratis</h2>
        {state.kind === "forever" && <p className="mt-1 text-sm text-muted">Tu plan Gratis no vence: sigues apareciendo en el mapa.</p>}
        {state.kind === "trial" && (
          <p className="mt-1 text-sm">
            Te {state.daysLeft === 1 ? "queda 1 día" : `quedan ${state.daysLeft} días`} (hasta el {dateShort(state.until)}). Después necesitas un plan para seguir apareciendo en
            el mapa.
          </p>
        )}
        {state.kind === "expired" && (
          <p className="mt-1 text-sm text-bad">
            Tu prueba terminó el {dateShort(state.until)}: ya no apareces en el mapa ni recibes citas nuevas. Elige un plan, canjea tus créditos o pide más días.
          </p>
        )}
      </div>

      {state.kind !== "forever" && (
        <>
          {last?.status === "pendiente" ? (
            <p className="notice">Pediste más días el {dateShort(last.created_at)}. Te avisamos en cuanto lo revisemos.</p>
          ) : (
            last && (
              <p className={last.status === "aprobada" ? "success" : "error"}>
                {last.status === "aprobada" ? `Te dimos ${last.days ?? ""} días más de prueba.` : "No pudimos darte más días de prueba."}
                {last.admin_note && ` ${last.admin_note}`}
              </p>
            )
          )}
          <div className="flex flex-wrap gap-2">
            <Link href="/profesional/creditos" className="btn btn-sm">
              <Coins className="size-3.5" /> Canjear créditos
            </Link>
            {last?.status !== "pendiente" && !asking && (
              <button type="button" className="btn btn-sm" onClick={() => setAsking(true)}>
                Pedir más días de prueba
              </button>
            )}
          </div>
          {asking && (
            <div className="flex flex-col gap-2">
              <label className="label">
                ¿Por qué necesitas más días? (opcional)
                <textarea className="input" rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Ej.: apenas estoy subiendo mis servicios" />
              </label>
              <div className="flex gap-2">
                <ActionButton
                  className="btn btn-primary btn-sm"
                  onAction={async () => {
                    await rpc("request_trial_extension", { p_reason: reason.trim() });
                    setAsking(false);
                    setReason("");
                    await Promise.all([load(), reload()]);
                  }}
                >
                  Enviar solicitud
                </ActionButton>
                <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  );
}
