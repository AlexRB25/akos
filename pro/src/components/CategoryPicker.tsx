"use client";

import { Check } from "lucide-react";
import { childrenOf, topCategories, useCategories } from "@/lib/catalog";
import { CategoryIcon } from "./CategoryIcon";

/** Elegir varias categorías y subcategorías. Al elegir una subcategoría se marca también su categoría. */
export function CategoryPicker({ value, onChange }: { value: string[]; onChange: (ids: string[]) => void }) {
  const categories = useCategories();
  const has = (id: string) => value.includes(id);

  function toggle(id: string, parent?: string | null) {
    if (has(id)) {
      // Quitar una categoría quita también sus subcategorías.
      const subs = childrenOf(categories, id).map((c) => c.id);
      onChange(value.filter((v) => v !== id && !subs.includes(v)));
    } else {
      onChange([...new Set([...value, id, ...(parent ? [parent] : [])])]);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {topCategories(categories).map((c) => {
        const subs = childrenOf(categories, c.id);
        return (
          <div key={c.id} className={`rounded-xl border ${has(c.id) ? "border-brand bg-brand-soft/40" : "border-line"} p-2`}>
            <button type="button" className="flex w-full cursor-pointer items-center gap-2 text-left text-sm font-semibold" onClick={() => toggle(c.id)}>
              <span className={`flex size-5 items-center justify-center rounded-md border ${has(c.id) ? "border-brand bg-brand text-white" : "border-line"}`}>
                {has(c.id) && <Check className="size-3.5" />}
              </span>
              <CategoryIcon name={c.icon} className="size-4" /> {c.name}
            </button>
            {has(c.id) && subs.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5 pl-7">
                {subs.map((s) => (
                  <button key={s.id} type="button" className={`chip py-1 text-xs ${has(s.id) ? "chip-on" : ""}`} onClick={() => toggle(s.id, c.id)}>
                    {s.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
