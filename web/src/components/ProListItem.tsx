"use client";

import { MapPin } from "lucide-react";
import Link from "next/link";
import { km, money } from "@/lib/format";
import type { SearchResult } from "@/lib/types";
import { Avatar, Badges, Stars } from "./ui";

/** Tarjeta de un resultado de búsqueda. */
export function ProListItem({
  pro,
  selected,
  onHover,
}: {
  pro: SearchResult;
  selected?: boolean;
  onHover?: (id: string) => void;
}) {
  return (
    <Link
      href={`/p/${pro.id}`}
      id={`pro-${pro.id}`}
      onMouseEnter={() => onHover?.(pro.id)}
      className={`card flex gap-3 p-4 transition hover:border-ink/40 ${selected ? "border-brand ring-2 ring-brand/20" : ""} ${pro.featured ? "bg-gradient-to-br from-white to-brand-soft/60" : ""}`}
    >
      <Avatar path={pro.avatar_path} name={pro.name} size={56} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className="truncate font-bold">{pro.name}</p>
          <Badges verified={pro.verified} featured={pro.featured} />
        </div>
        {pro.headline && <p className="truncate text-sm text-muted">{pro.headline}</p>}
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          {pro.rating_count > 0 ? <Stars value={pro.rating_avg} count={pro.rating_count} size={12} /> : <span>Sin calificaciones</span>}
          {pro.distance_km !== null && (
            <span className="inline-flex items-center gap-0.5">
              <MapPin className="size-3" /> {km(pro.distance_km)}
            </span>
          )}
          {pro.city && <span>{pro.city}</span>}
          <span className={pro.open_now ? "font-semibold text-money" : ""}>{pro.open_now ? "Abierto ahora" : "Cerrado ahora"}</span>
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {pro.categories.slice(0, 3).map((c) => (
            <span key={c} className="pill">
              {c}
            </span>
          ))}
          {pro.min_price !== null && <span className="pill pill-dark">Desde {money(pro.min_price)}</span>}
        </div>
      </div>
    </Link>
  );
}
