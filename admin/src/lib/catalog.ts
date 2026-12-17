import type { Category, Plan } from "@/lib/types";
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
