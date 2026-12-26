import type { AppointmentStatus, Mode, PriceType } from "./types";

// Formatos comunes. Las fechas se muestran en la zona del profesional (Ciudad de México por omisión).

export const DEFAULT_TZ = "America/Mexico_City";
export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export const money = (value: number | string | null | undefined) =>
  Number(value ?? 0).toLocaleString("es-MX", { style: "currency", currency: "MXN", maximumFractionDigits: Number(value ?? 0) % 1 ? 2 : 0 });

/** "$350", "Desde $350" o "A cotizar". */
export const priceLabel = (type: PriceType, price: number | null | undefined) =>
  type === "cotizar" || price === null || price === undefined ? "A cotizar" : type === "desde" ? `Desde ${money(price)}` : money(price);

export const minutes = (value: number) => (value >= 60 ? `${Math.floor(value / 60)} h${value % 60 ? ` ${value % 60} min` : ""}` : `${value} min`);

export const km = (value: number | null | undefined) =>
  value === null || value === undefined ? "" : value < 1 ? `${Math.round(value * 1000)} m` : `${value.toFixed(value < 10 ? 1 : 0)} km`;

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

/** Los siguientes n días (YYYY-MM-DD) desde hoy en una zona horaria. */
export function nextDays(n: number, tz = DEFAULT_TZ) {
  const today = ymd(new Date(), tz);
  return Array.from({ length: n }, (_, i) => addDays(today, i));
}

export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

export const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("es-MX", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

/** Diferencia (ms) entre la hora de una zona y UTC en un instante; con formatToParts, que sí funciona en Android (Hermes). */
function zoneOffset(at: number, tz: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second")) - Math.floor(at / 1000) * 1000;
}

/** Instante UTC de una hora local en una zona ("2026-11-02", "10:30", "America/Mexico_City"). */
export function zonedInstant(day: string, hhmm: string, tz = DEFAULT_TZ) {
  const [y, m, d] = day.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  if (!Number.isFinite(guess)) throw new Error(`Fecha no válida: ${day} ${hhmm}`);
  let at = guess - zoneOffset(guess, tz);
  // Cambio de horario: se ajusta con la diferencia del instante ya corregido.
  const second = guess - zoneOffset(at, tz);
  if (second !== at) at = second;
  return new Date(at).toISOString();
}

export const hhmm = (value: string) => value.slice(0, 5);

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  pendiente: "Por confirmar",
  aceptada: "Confirmada",
  rechazada: "No aceptada",
  cancelada: "Cancelada",
  expirada: "Sin respuesta",
  completada: "Terminada",
  no_asistio: "No asistió",
};

export const STATUS_PILL: Record<AppointmentStatus, string> = {
  pendiente: "pill-warn",
  aceptada: "pill-ok",
  rechazada: "pill-bad",
  cancelada: "pill-bad",
  expirada: "",
  completada: "pill-brand",
  no_asistio: "pill-bad",
};

export const MODE_LABEL: Record<Mode, string> = {
  local: "En su local",
  domicilio: "A domicilio",
  en_linea: "En línea",
};

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

/** Solo se sigue una ruta del mismo sitio después de entrar. */
export const safeNext = (value: string | null) => (value && value.startsWith("/") && !value.startsWith("//") ? value : "/profesional");

/** Enlace de WhatsApp (asume México si el número tiene 10 dígitos). */
export function whatsappUrl(phone: string, text = "") {
  let digits = phone.replace(/\D/g, "");
  if (digits.length === 10) digits = `52${digits}`;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

export const externalUrl = (value: string) => (/^https?:\/\//i.test(value) ? value : `https://${value}`);
