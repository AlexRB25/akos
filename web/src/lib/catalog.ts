"use client";

import { useEffect, useState } from "react";
import { supabase } from "./supabase";
import type { Category } from "./types";

let cache: Category[] | null = null;

/** Categorías y subcategorías activas, en el orden del administrador. Se leen una vez por carga. */
export function useCategories() {
  const [categories, setCategories] = useState<Category[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    supabase()
      .from("categories")
      .select("*")
      .eq("active", true)
      .order("sort")
      .then(({ data }) => {
        cache = (data ?? []) as Category[];
        setCategories(cache);
      });
  }, []);
  return categories;
}

export const topCategories = (all: Category[]) => all.filter((c) => !c.parent_id);
export const childrenOf = (all: Category[], parent: string | null | undefined) => (parent ? all.filter((c) => c.parent_id === parent) : []);
export const categoryById = (all: Category[], id: string | null | undefined) => all.find((c) => c.id === id);

/** "Abogados · Penal" para una subcategoría; el nombre solo para una categoría. */
export function categoryPath(all: Category[], id: string | null | undefined) {
  const c = categoryById(all, id);
  if (!c) return "";
  const parent = categoryById(all, c.parent_id);
  return parent ? `${parent.name} · ${c.name}` : c.name;
}
