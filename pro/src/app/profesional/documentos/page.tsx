"use client";

import { BadgeCheck, ExternalLink, ShieldCheck, Trash2, Upload } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Empty, PageHeader, Spinner } from "@/components/ui";
import { useCategories } from "@/lib/catalog";
import { addDocument, DOC_ACCEPT, DOC_LABEL, DOC_STATUS, documentUrl, FAILED_DOCS_KEY, licenseNeeded } from "@/lib/docs";
import { dateShort } from "@/lib/format";
import { useLoader } from "@/lib/hooks";
import { useSession } from "@/lib/session";
import { dbError, supabase } from "@/lib/supabase";
import type { DocKind, ProDocument } from "@/lib/types";

const KINDS: DocKind[] = ["foto_titular", "identificacion", "cedula", "certificado", "otro"];

/** Documentos para verificar el perfil: privados, solo los ve el equipo de Akos. */
export default function Documents() {
  const { pro, session, reload } = useSession();
  const categories = useCategories();
  const [docs, setDocs] = useState<ProDocument[] | null>(null);
  const [mine, setMine] = useState<string[]>([]);
  const [kind, setKind] = useState<DocKind>("foto_titular");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // Documentos que no se pudieron subir al crear el perfil (CreatePro los deja en sessionStorage).
  const [failed] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(sessionStorage.getItem(FAILED_DOCS_KEY) ?? "[]") as string[];
    } catch {
      return [];
    }
  });
  // Se muestran una sola vez.
  useEffect(() => sessionStorage.removeItem(FAILED_DOCS_KEY), []);

  const load = useCallback(async () => {
    if (!pro) return;
    const db = supabase();
    const [list, cats] = await Promise.all([
      db.from("pro_documents").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false }),
      db.from("pro_categories").select("category_id").eq("pro_id", pro.id),
    ]);
    setDocs((list.data ?? []) as ProDocument[]);
    setMine((cats.data ?? []).map((row) => row.category_id as string));
  }, [pro]);
  useLoader(load);
  // El estado de verificado puede cambiar mientras está la página abierta (lo pone el administrador).
  useEffect(() => {
    void reload();
  }, [reload]);

  if (!pro || !session || docs === null) return <Spinner />;

  const needsLicense = licenseNeeded(categories, mine);
  const has = (k: DocKind) => docs.some((d) => d.kind === k && d.status !== "rechazado");
  const missing = [
    !has("foto_titular") && "foto del titular",
    !has("identificacion") && "identificación oficial",
    needsLicense && !has("cedula") && !has("certificado") && "cédula profesional",
  ].filter(Boolean) as string[];

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError("");
    try {
      for (const file of Array.from(files)) await addDocument(session!.user.id, pro!.id, kind, file, label);
      setLabel("");
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Documentos y verificación"
        subtitle={
          pro.verified ? (
            <span className="inline-flex items-center gap-1 font-semibold text-money">
              <BadgeCheck className="size-4" /> Tu perfil está verificado
            </span>
          ) : (
            "Tu perfil todavía no está verificado."
          )
        }
      />

      <p className="mb-4 flex items-start gap-2 rounded-2xl bg-brand-soft/50 p-3 text-sm">
        <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" />
        <span>
          Tus documentos son privados: solo los ve el equipo de Akos para darte la insignia de <b>verificado</b>, que da más confianza a tus clientes.
          {needsLicense && " Para Salud y Abogados pedimos tu cédula profesional."}
        </span>
      </p>
      {failed.length > 0 && (
        <div className="error mb-4">
          <p className="font-semibold">Tu perfil se creó, pero estos documentos no se pudieron subir. Súbelos otra vez aquí:</p>
          <ul className="mt-1 list-disc pl-5">
            {failed.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {!pro.verified && missing.length > 0 && <p className="notice mb-4">Falta subir: {missing.join(", ")}.</p>}

      <section className="card mb-4 flex flex-col gap-3">
        <h2>Subir un documento</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="label">
            Tipo
            <select className="input" value={kind} onChange={(event) => setKind(event.target.value as DocKind)}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {DOC_LABEL[k]}
                </option>
              ))}
            </select>
          </label>
          <label className="label">
            Descripción (opcional)
            <input className="input" maxLength={100} value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ej.: INE frente, Título de médico cirujano" />
          </label>
        </div>
        <label className={`btn btn-primary cursor-pointer self-start ${busy ? "pointer-events-none opacity-60" : ""}`}>
          <Upload className="size-4" /> {busy ? "Subiendo…" : "Elegir archivo"}
          <input type="file" accept={DOC_ACCEPT} multiple className="hidden" disabled={busy} onChange={(event) => void upload(event.target.files)} />
        </label>
        <p className="text-xs text-muted">Fotos (JPG, PNG, WebP) o PDF de hasta 10 MB.</p>
        {error && <p className="error">{error}</p>}
      </section>

      <section className="card flex flex-col gap-2">
        <h2>Tus documentos</h2>
        {docs.length === 0 ? (
          <Empty title="Todavía no subes documentos">Sube la foto del titular y tu identificación para empezar la verificación.</Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-line">
            {docs.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-3 text-sm">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {DOC_LABEL[d.kind]}
                    {d.label && <span className="font-normal text-muted"> · {d.label}</span>}
                  </p>
                  <p className="text-xs text-muted">Subido el {dateShort(d.created_at)}</p>
                  {d.status === "rechazado" && d.admin_note && <p className="text-xs text-bad">{d.admin_note}</p>}
                </div>
                <span className={`pill ${DOC_STATUS[d.status].pill}`}>{DOC_STATUS[d.status].label}</span>
                <ActionButton
                  className="btn btn-sm"
                  onAction={async () => {
                    // La pestaña se abre antes de pedir el enlace para que el navegador no la bloquee.
                    const tab = window.open("", "_blank");
                    try {
                      const url = await documentUrl(d.path);
                      if (tab) tab.location.href = url;
                      else window.location.href = url;
                    } catch (caught) {
                      tab?.close();
                      throw caught;
                    }
                  }}
                >
                  <ExternalLink className="size-3.5" /> Ver
                </ActionButton>
                {d.status !== "aprobado" && (
                  <ActionButton
                    className="btn btn-sm"
                    confirm="¿Borrar este documento?"
                    onAction={async () => {
                      const db = supabase();
                      const { error: deleteError } = await db.from("pro_documents").delete().eq("id", d.id);
                      if (deleteError) throw new Error(dbError(deleteError));
                      await db.storage.from("docs").remove([d.path]);
                      await load();
                    }}
                  >
                    <Trash2 className="size-3.5" /> Borrar
                  </ActionButton>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
