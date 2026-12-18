"use client";

import { categoryById } from "./catalog";
import { dbError, supabase } from "./supabase";
import type { Category, DocKind } from "./types";

export const DOC_LABEL: Record<DocKind, string> = {
  foto_titular: "Foto del titular",
  identificacion: "Identificación oficial",
  cedula: "Cédula profesional",
  certificado: "Certificado o título",
  otro: "Otro documento",
};

export const DOC_STATUS: Record<"pendiente" | "aprobado" | "rechazado", { label: string; pill: string }> = {
  pendiente: { label: "En revisión", pill: "pill-warn" },
  aprobado: { label: "Aprobado", pill: "pill-ok" },
  rechazado: { label: "Rechazado", pill: "pill-bad" },
};

/** sessionStorage: documentos que no se pudieron subir al crear el perfil (los muestra la página de Documentos). */
export const FAILED_DOCS_KEY = "akos-docs-fallidos";

export const DOC_ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";
const MAX_BYTES = 10 * 1024 * 1024;

/** Mensaje si el archivo no sirve (tipo o tamaño); vacío si está bien. */
export function docFileError(file: File) {
  if (!DOC_ACCEPT.split(",").includes(file.type)) return "Sube una foto (JPG, PNG o WebP) o un PDF.";
  if (file.size > MAX_BYTES) return "El archivo pesa más de 10 MB.";
  return "";
}

/** ¿Alguna de estas categorías (o su categoría padre) pide cédula o certificado? (como needs_license en la base) */
export function licenseNeeded(all: Category[], ids: string[]) {
  return ids.some((id) => {
    const c = categoryById(all, id);
    return Boolean(c?.requires_license || categoryById(all, c?.parent_id)?.requires_license);
  });
}

/** Sube un documento al bucket privado "docs" (carpeta del usuario) y lo registra para que el administrador lo revise. */
export async function addDocument(userId: string, proId: string, kind: DocKind, file: File, label = "") {
  const problem = docFileError(file);
  if (problem) throw new Error(problem);
  const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || (file.type === "application/pdf" ? "pdf" : "jpg");
  const path = `${userId}/${kind}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
  const db = supabase();
  const { error: uploadError } = await db.storage.from("docs").upload(path, file, { contentType: file.type });
  if (uploadError) throw new Error(dbError(uploadError));
  const { error } = await db.from("pro_documents").insert({ pro_id: proId, kind, path, label: label.trim().slice(0, 100) });
  if (error) {
    await db.storage.from("docs").remove([path]);
    throw new Error(dbError(error));
  }
}

/** Enlace temporal (10 min) para ver un documento privado. */
export async function documentUrl(path: string) {
  const { data, error } = await supabase().storage.from("docs").createSignedUrl(path, 600);
  if (error || !data) throw new Error(dbError(error) || "No se pudo abrir el archivo.");
  return data.signedUrl;
}
