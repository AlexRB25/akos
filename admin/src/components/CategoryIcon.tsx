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

/** Íconos que se ofrecen al elegir (los mismos nombres existen en la web y en las apps). */
export const ICON_CHOICES = [
  "star", "scale", "zap", "droplet", "home", "party-popper", "cake", "stethoscope", "sparkles", "car", "smartphone", "calculator",
  "graduation-cap", "paw-print", "scissors", "wrench", "hammer", "briefcase", "coffee", "utensils", "dumbbell", "camera", "music",
  "heart", "shirt", "truck", "paintbrush", "baby", "book-open", "plane", "flower", "laptop", "shopping-bag", "key", "shield", "bike",
];

/** Cuadrícula para elegir el ícono de una categoría. */
export function IconPicker({ value, onChange }: { value: string; onChange: (icon: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {ICON_CHOICES.map((name) => (
        <button
          key={name}
          type="button"
          title={name}
          aria-label={name}
          aria-pressed={value === name}
          onClick={() => onChange(name)}
          className={`flex size-9 cursor-pointer items-center justify-center rounded-lg border ${value === name ? "border-brand bg-brand text-white" : "border-line hover:border-brand"}`}
        >
          <CategoryIcon name={name} className="size-4" />
        </button>
      ))}
    </div>
  );
}
