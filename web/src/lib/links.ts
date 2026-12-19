// Direcciones de los otros sitios de Akos (cada uno es un proyecto aparte en Vercel).
const clean = (value: string | undefined, fallback: string) => (value || fallback).replace(/\/$/, "");

/** Sitio de usuarios (buscar, perfiles, agendar, mis citas). */
export const USUARIOS_URL = clean(process.env.PB_USUARIOS_URL, process.env.NODE_ENV === "production" ? "https://akos-neon.vercel.app" : "http://localhost:3000");
/** Sitio de profesionales (registro, panel, plan). */
export const PRO_URL = clean(process.env.PB_PRO_URL, process.env.NODE_ENV === "production" ? "https://akos-pro.vercel.app" : "http://localhost:3002");
