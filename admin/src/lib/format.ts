// Formato compartido por todas las páginas. Las fechas se muestran en la zona del profesional (CDMX por defecto).

export const DEFAULT_TZ = "America/Mexico_City";

export const money = (value: number | string | null | undefined) =>
  Number(value ?? 0).toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: Number(value ?? 0) % 1 ? 2 : 0 });

export const minutes = (value: number) => (value >= 60 ? `${Math.floor(value / 60)} h${value % 60 ? ` ${value % 60} min` : ""}` : `${value} min`);

export const time = (iso: string, tz = DEFAULT_TZ) =>
  new Date(iso).toLocaleTimeString("es-MX", { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });

export const dateLong = (iso: string, tz = DEFAULT_TZ) =>
  new Date(iso).toLocaleDateString("es-MX", { timeZone: tz, weekday: "long", day: "numeric", month: "long" });

export const dateShort = (iso: string, tz = DEFAULT_TZ) =>
  new Date(iso).toLocaleDateString("es-MX", { timeZone: tz, day: "numeric", month: "short", year: "numeric" });

export const dateTime = (iso: string, tz = DEFAULT_TZ) => `${dateLong(iso, tz)} · ${time(iso, tz)}`;

/** "YYYY-MM-DD" de un momento en una zona horaria. */
export const ymd = (date: Date, tz = DEFAULT_TZ) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
}

export const STATUS_LABEL: Record<string, string> = {
  pendiente: "Pendiente",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  cancelada: "Cancelada",
  expirada: "Expirada",
  completada: "Completada",
  no_asistio: "No asistió",
};

export const STATUS_PILL: Record<string, string> = {
  pendiente: "pill-warn",
  aceptada: "pill-brand",
  rechazada: "pill-bad",
  cancelada: "pill-bad",
  expirada: "",
  completada: "pill-ok",
  no_asistio: "pill-bad",
};

export const MODE_LABEL: Record<string, string> = { local: "En su local", domicilio: "A domicilio", en_linea: "En línea" };

export const PRICE_LABEL = (type: string, price: number | null) =>
  type === "cotizar" ? "A cotizar" : type === "desde" ? `Desde ${money(price)}` : money(price);

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

/** Fecha de un input type=date como inicio del día en CDMX (ISO). */
export const dayStart = (day: string) => new Date(`${day}T00:00:00-06:00`).toISOString();

/** PostgREST devuelve un objeto o un arreglo según la relación; esto da siempre el primero. */
export const one = <T,>(value: T | T[] | null | undefined): T | null => (Array.isArray(value) ? (value[0] ?? null) : (value ?? null));
