import {
  BriefcaseBusiness,
  Cake,
  Calculator,
  Car,
  Droplet,
  GraduationCap,
  Hammer,
  House,
  PartyPopper,
  PawPrint,
  Scale,
  Scissors,
  Smartphone,
  Sparkles,
  Star,
  Stethoscope,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

// Íconos de categoría (categories.icon). El administrador escribe uno de estos nombres; si no existe sale una estrella.
export const ICONS: Record<string, LucideIcon> = {
  scale: Scale,
  zap: Zap,
  droplet: Droplet,
  home: House,
  house: House,
  "party-popper": PartyPopper,
  cake: Cake,
  stethoscope: Stethoscope,
  sparkles: Sparkles,
  car: Car,
  smartphone: Smartphone,
  calculator: Calculator,
  "graduation-cap": GraduationCap,
  "paw-print": PawPrint,
  scissors: Scissors,
  wrench: Wrench,
  hammer: Hammer,
  briefcase: BriefcaseBusiness,
  star: Star,
};

export function CategoryIcon({ name, className = "size-5" }: { name: string; className?: string }) {
  const Icon = ICONS[name] ?? Star;
  return <Icon className={className} />;
}
