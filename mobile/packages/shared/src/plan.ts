import { useEffect, useState } from "react";

import { ymd } from "./format";
import { t } from "./i18n";
import { supabase } from "./supabase";
import type { AppSettings, PlanFeature, Pro } from "./types";

const DAY = 86_400_000;

export type TrialState =
  | { kind: "paid" }
  | { kind: "forever" }
  | { kind: "trial"; until: string; daysLeft: number }
  | { kind: "expired"; until: string };

/** ¿Paga un plan vigente, está en prueba, sin vencimiento o con la prueba vencida? (igual que pro_listed en la base). */
export function trialState(pro: Pick<Pro, "plan" | "plan_until" | "trial_until">, now = Date.now()): TrialState {
  if (pro.plan !== "free" && (!pro.plan_until || new Date(pro.plan_until).getTime() > now)) return { kind: "paid" };
  if (!pro.trial_until) return { kind: "forever" };
  const end = new Date(pro.trial_until).getTime();
  if (end <= now) return { kind: "expired", until: pro.trial_until };
  return { kind: "trial", until: pro.trial_until, daysLeft: Math.max(1, Math.ceil((end - now) / DAY)) };
}

const DEFAULTS: AppSettings = { trial_days: 30, referral_credits: 10, credits_per_month: 100, promo_review: true, promo_max_radius_km: 50 };
let settingsCache: AppSettings | null = null;

/** Ajustes generales (días de prueba, créditos, promociones). */
export function useAppSettings() {
  const [settings, setSettings] = useState<AppSettings | null>(settingsCache);
  useEffect(() => {
    if (settingsCache) return;
    void supabase()
      .from("app_settings")
      .select("*")
      .maybeSingle()
      .then(({ data }) => {
        settingsCache = { ...DEFAULTS, ...((data as Partial<AppSettings> | null) ?? {}) };
        setSettings(settingsCache);
      });
  }, []);
  return settings;
}

/** Cuántos permite el plan vigente: undefined = cargando, null = ilimitado, 0 = no lo incluye. */
export function usePlanLimit(proId: string | undefined, key: string, refresh: unknown = null) {
  const [limit, setLimit] = useState<number | null | undefined>(undefined);
  useEffect(() => {
    if (!proId) return;
    void supabase()
      .rpc("plan_limit", { p_pro: proId, p_key: key })
      .then(({ data, error }) => setLimit(error ? null : (data as number | null)));
  }, [proId, key, refresh]);
  return limit;
}

/** «x de N» o solo «x» si no hay límite. */
export const usage = (count: number, limit: number | null | undefined) => (limit == null ? `${count}` : t("{usados} de {limite}", { usados: count, limite: limit }));

/** Texto de un beneficio en un plan: null = no lo incluye. */
export function benefitText(feature: PlanFeature, value: number | boolean | undefined): string | null {
  if (value === undefined || value === false || value === 0) return null;
  if (feature.kind === "si_no") return feature.name;
  if (value === true) return t("{beneficio}: ilimitado", { beneficio: feature.name });
  return `${feature.name}: ${value}${feature.unit ? ` ${feature.unit}` : ""}`;
}

/** Fecha de hoy (AAAA-MM-DD) en México. */
export const todayMx = () => ymd(new Date());
