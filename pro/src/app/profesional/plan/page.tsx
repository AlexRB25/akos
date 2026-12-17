"use client";

import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { ActionButton, PageHeader, Spinner } from "@/components/ui";
import { dateShort, money } from "@/lib/format";
import { useSession } from "@/lib/session";
import { api, supabase } from "@/lib/supabase";
import type { Plan } from "@/lib/types";

export default function PlanPage() {
  const { pro } = useSession();
  const [plans, setPlans] = useState<Plan[] | null>(null);

  useEffect(() => {
    supabase()
      .from("plans")
      .select("*")
      .eq("active", true)
      .order("sort")
      .then(({ data }) => setPlans((data ?? []) as Plan[]));
  }, []);

  if (!pro || !plans) return <Spinner />;
  const active = pro.plan !== "free" && (!pro.plan_until || new Date(pro.plan_until) > new Date());
  const current = active ? pro.plan : "free";
  const go = async (path: string, body: unknown) => {
    const { url } = await api<{ url: string }>(path, body);
    window.location.href = url;
  };

  return (
    <>
      <PageHeader
        title="Plan"
        subtitle={
          active
            ? pro.plan_until
              ? `Tu plan ${plans.find((p) => p.id === pro.plan)?.name ?? pro.plan} está activo hasta el ${dateShort(pro.plan_until)} y se renueva solo.`
              : "Tienes un plan de pago regalado por Akos."
            : "Estás en el plan Gratis."
        }
        actions={
          active &&
          pro.plan_until && (
            <ActionButton onAction={() => go("/api/stripe/portal", {})}>Administrar pagos</ActionButton>
          )
        }
      />
      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((plan) => (
          <section key={plan.id} className={`card flex flex-col gap-4 ${plan.search_boost > 0 ? "border-brand ring-2 ring-brand/15" : ""}`}>
            <div>
              <p className="text-sm font-bold text-muted uppercase">{plan.name}</p>
              <p className="mt-1 text-3xl font-black">
                {Number(plan.price_mxn) ? money(plan.price_mxn) : "Gratis"}
                {Number(plan.price_mxn) > 0 && <span className="text-sm font-semibold text-muted"> / {plan.billing_interval === "year" ? "año" : "mes"}</span>}
              </p>
            </div>
            <ul className="flex flex-1 flex-col gap-2 text-sm">
              {plan.features.map((f) => (
                <li key={f} className="flex gap-2">
                  <Check className="size-4 shrink-0 text-brand" /> {f}
                </li>
              ))}
            </ul>
            {current === plan.id ? (
              <span className="btn pointer-events-none">Tu plan actual</span>
            ) : Number(plan.price_mxn) > 0 && !active ? (
              <ActionButton className="btn btn-primary" onAction={() => go("/api/stripe/checkout", { plan: plan.id })}>
                Contratar {plan.name}
              </ActionButton>
            ) : null}
          </section>
        ))}
      </div>
      <p className="mt-4 text-xs text-muted">Pagos seguros con Stripe. Cancela cuando quieras desde «Administrar pagos»; el plan sigue activo hasta el fin del periodo pagado.</p>
    </>
  );
}
