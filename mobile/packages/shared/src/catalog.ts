import type { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";

import { localName } from "./i18n";
import { supabase } from "./supabase";
import type { Category } from "./types";

/** categories.icon (nombres de lucide, los mismos de la web) → Ionicons. */
const ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  scale: "briefcase-outline",
  zap: "flash-outline",
  droplet: "water-outline",
  home: "home-outline",
  "party-popper": "sparkles-outline",
  cake: "cafe-outline",
  stethoscope: "medkit-outline",
  sparkles: "sparkles-outline",
  car: "car-outline",
  smartphone: "phone-portrait-outline",
  calculator: "calculator-outline",
  "graduation-cap": "school-outline",
  "paw-print": "paw-outline",
  star: "star-outline",
  hammer: "hammer-outline",
  wrench: "construct-outline",
  camera: "camera-outline",
  music: "musical-notes-outline",
  heart: "heart-outline",
  scissors: "cut-outline",
  leaf: "leaf-outline",
  truck: "car-sport-outline",
  utensils: "restaurant-outline",
  shirt: "shirt-outline",
  book: "book-outline",
  dumbbell: "barbell-outline",
  laptop: "laptop-outline",
  paintbrush: "brush-outline",
  key: "key-outline",
  coffee: "cafe-outline",
  baby: "happy-outline",
  "book-open": "book-outline",
  plane: "airplane-outline",
  flower: "flower-outline",
  "shopping-bag": "bag-handle-outline",
  shield: "shield-checkmark-outline",
  bike: "bicycle-outline",
};
export const categoryIcon = (name: string): keyof typeof Ionicons.glyphMap => ICONS[name] ?? "star-outline";

let cache: Category[] | null = null;

/** Categorías y subcategorías activas, en el orden del administrador. Se leen una vez por ejecución. */
export function useCategories() {
  const [categories, setCategories] = useState<Category[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    supabase()
      .from("categories")
      .select("*")
      .eq("active", true)
      .order("sort")
      .order("name")
      .then(({ data }) => {
        if (!data) return;
        cache = data as Category[];
        setCategories(cache);
      });
  }, []);
  return categories;
}

export const parentsOf = (all: Category[]) => all.filter((c) => !c.parent_id);
export const childrenOf = (all: Category[], parentId: string) => all.filter((c) => c.parent_id === parentId);

/** "Abogados · Penal" para una subcategoría, "Abogados" para una categoría. */
export function categoryLabel(all: Category[], id: string) {
  const category = all.find((c) => c.id === id);
  if (!category) return "";
  const parent = category.parent_id ? all.find((c) => c.id === category.parent_id) : null;
  return parent ? `${localName(parent)} · ${localName(category)}` : localName(category);
}

/** Nombre de categoría en el idioma activo a partir de su nombre en español (search_pros devuelve los nombres). */
export function categoryNameLocal(all: Category[], name: string) {
  const category = all.find((c) => c.name === name);
  return category ? localName(category) : name;
}
