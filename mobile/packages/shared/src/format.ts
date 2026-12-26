// Formatos de toda la app. Las fechas se muestran en la zona del profesional (Ciudad de México por omisión).
import { locale, t } from "./i18n";
import type { AppointmentStatus, Mode, PriceType } from "./types";

export const DEFAULT_TZ = "America/Mexico_City";
export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

export const money = (value: number | string | null | undefined) =>
  Number(value ?? 0).toLocaleString(locale(), { style: "currency", currency: "MXN", maximumFractionDigits: Number(value ?? 0) % 1 ? 2 : 0 });

/** Precio de un servicio según su tipo: "$350", "Desde $350", "A cotizar". */
export function priceLabel(type: PriceType, price: number | null | undefined) {
  if (type === "cotizar" || price == null) return t("A cotizar");
  return type === "desde" ? t("Desde {precio}", { precio: money(price) }) : money(price);
}

export const minutes = (value: number) => (value >= 60 ? `${Math.floor(value / 60)} h${value % 60 ? ` ${value % 60} min` : ""}` : `${value} min`);

export const distance = (km: number | null | undefined) =>
  km == null ? "" : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`;

export const time = (iso: string, tz = DEFAULT_TZ) =>
  new Date(iso).toLocaleTimeString(locale(), { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false });

export const dateLong = (iso: string, tz = DEFAULT_TZ) =>
  new Date(iso).toLocaleDateString(locale(), { timeZone: tz, weekday: "long", day: "numeric", month: "long" });

export const dateShort = (iso: string, tz = DEFAULT_TZ) =>
  new Date(iso).toLocaleDateString(locale(), { timeZone: tz, day: "numeric", month: "short", year: "numeric" });

export const dateTime = (iso: string, tz = DEFAULT_TZ) => `${dateLong(iso, tz)} · ${time(iso, tz)}`;

/** "YYYY-MM-DD" de un momento en una zona horaria. */
export const ymd = (date: Date, tz = DEFAULT_TZ) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

/** Suma días a un YYYY-MM-DD. */
export function addDays(day: string, n: number) {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n, 12)).toISOString().slice(0, 10);
}

/** Los siguientes n días (YYYY-MM-DD) desde hoy en una zona horaria. */
export function nextDays(n: number, tz = DEFAULT_TZ) {
  const today = ymd(new Date(), tz);
  return Array.from({ length: n }, (_, i) => addDays(today, i));
}

/** Día de la semana (0 = domingo) de un YYYY-MM-DD. */
export const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

export const dayLabel = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString(locale(), { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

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

/** El instante UTC de una hora local en una zona ("2026-12-20", "10:30", "America/Mexico_City"). */
export function zonedInstant(day: string, hhmmValue: string, tz = DEFAULT_TZ) {
  const [y, m, d] = day.split("-").map(Number);
  const [h, min] = hhmmValue.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  if (!Number.isFinite(guess)) throw new Error(`Fecha no válida: ${day} ${hhmmValue}`);
  let at = guess - zoneOffset(guess, tz);
  // Cambio de horario: se ajusta con la diferencia del instante ya corregido.
  const second = guess - zoneOffset(at, tz);
  if (second !== at) at = second;
  return new Date(at).toISOString();
}

export const hhmm = (value: string) => value.slice(0, 5);

/** "9:00" o "09:00" válidos → "09:00"; si no, null. */
export function normalizeTime(value: string) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h > 23 || m > 59) return null;
  return `${String(h).padStart(2, "0")}:${match[2]}`;
}

export const STATUS_LABEL: Record<AppointmentStatus, string> = {
  pendiente: "Esperando respuesta",
  aceptada: "Confirmada",
  rechazada: "No aceptada",
  cancelada: "Cancelada",
  expirada: "Sin respuesta",
  completada: "Terminada",
  no_asistio: "No asistió",
};

export const STATUS_TONE: Record<AppointmentStatus, "muted" | "ok" | "bad" | "brand" | "gold"> = {
  pendiente: "gold",
  aceptada: "ok",
  rechazada: "bad",
  cancelada: "muted",
  expirada: "muted",
  completada: "brand",
  no_asistio: "bad",
};

export const MODE_LABEL: Record<Mode, string> = { local: "En su local", domicilio: "A domicilio", en_linea: "En línea" };
export const MODE_ICON: Record<Mode, string> = { local: "🏢", domicilio: "🏠", en_linea: "💻" };
export const MODES: Mode[] = ["local", "domicilio", "en_linea"];

export const initials = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("") || "?";

/** Solo dígitos, con 52 al inicio si es un número mexicano de 10 dígitos (para wa.me). */
export function whatsappNumber(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.length === 10 ? `52${digits}` : digits;
}
