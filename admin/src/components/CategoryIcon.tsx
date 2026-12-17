"use client";

import { icons, Star } from "lucide-react";

/** "paw-print" → "PawPrint" (nombre del ícono en lucide-react). */
const pascal = (name: string) =>
  name
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join("");

/** Ícono de lucide por su nombre (el mismo campo categories.icon que usa la web); si no existe, una estrella. */
export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  const Icon = icons[pascal(name || "") as keyof typeof icons] ?? Star;
  return <Icon className={className} aria-hidden />;
}
