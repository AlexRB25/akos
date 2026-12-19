import type { AppSettings, Category, Plan, PlanFeature } from "@/lib/types";
import { supabase } from "@/lib/supabase";

export async function loadCategories(): Promise<Category[]> {
  const { data } = await supabase().from("categories").select("*").order("sort").order("name");
  return (data ?? []) as Category[];
}

export async function loadPlans(): Promise<Plan[]> {
  const { data } = await supabase().from("plans").select("*").order("sort");
  return (data ?? []) as Plan[];
}

/** La categoría y sus subcategorías (como category_family en la base). */
export const categoryFamily = (id: string, all: Category[]) => new Set([id, ...all.filter((c) => c.parent_id === id).map((c) => c.id)]);

/** "Abogados › Penal" para una subcategoría, "Abogados" para una categoría. */
export function categoryLabel(id: string, all: Category[]) {
  const c = all.find((x) => x.id === id);
  if (!c) return "¿?";
  const parent = c.parent_id ? all.find((x) => x.id === c.parent_id) : null;
  return parent ? `${parent.name} › ${c.name}` : c.name;
}

/** Plan pagado y vigente (plan_until null = regalado sin vencimiento). */
export const isPaying = (pro: { plan: string; plan_until: string | null }) =>
  pro.plan !== "free" && (!pro.plan_until || new Date(pro.plan_until) > new Date());

export async function loadFeatures(): Promise<PlanFeature[]> {
  const { data } = await supabase().from("plan_features").select("*").order("sort").order("name");
  return (data ?? []) as PlanFeature[];
}

export async function loadSettings(): Promise<AppSettings | null> {
  const { data } = await supabase().from("app_settings").select("*").eq("id", 1).maybeSingle();
  return (data as AppSettings) ?? null;
}

/** "10 fotos", "Ilimitado", "Incluido" para un beneficio de un plan; null si no lo incluye. */
export function benefitText(feature: PlanFeature, value: number | boolean | undefined) {
  if (value === undefined || value === false || value === 0) return null;
  if (feature.kind === "si_no") return feature.name;
  if (value === true) return `${feature.name}: ilimitado`;
  return `${feature.name}: ${value}${feature.unit ? ` ${feature.unit}` : ""}`;
}

export type TrialState = "pago" | "sin_vencimiento" | "prueba" | "pronto" | "vencida";

export const TRIAL_LABEL: Record<TrialState, string> = {
  pago: "De pago",
  sin_vencimiento: "Sin vencimiento",
  prueba: "En prueba",
  pronto: "Vence pronto",
  vencida: "Prueba vencida",
};

export const TRIAL_PILL: Record<TrialState, string> = { pago: "pill-brand", sin_vencimiento: "pill-ok", prueba: "", pronto: "pill-warn", vencida: "pill-bad" };

/** Días que le quedan de prueba (negativo = vencida hace tantos días). */
export const trialDaysLeft = (until: string) => Math.ceil((new Date(until).getTime() - Date.now()) / 86400000);

export function trialState(pro: { plan: string; plan_until: string | null; trial_until: string | null }): TrialState {
  if (isPaying(pro)) return "pago";
  if (!pro.trial_until) return "sin_vencimiento";
  const left = trialDaysLeft(pro.trial_until);
  if (new Date(pro.trial_until) <= new Date()) return "vencida";
  return left <= 7 ? "pronto" : "prueba";
}
