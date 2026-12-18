"use client";

import { ExternalLink, FileText } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Spinner } from "@/components/ui";
import { dateShort } from "@/lib/format";
import { must, supabase } from "@/lib/supabase";
import type { DocKind, ProDocument } from "@/lib/types";

export const DOC_KINDS: [DocKind, string][] = [
  ["foto_titular", "Foto del titular"],
  ["identificacion", "Identificación oficial"],
  ["cedula", "Cédula profesional"],
  ["certificado", "Certificados y títulos"],
  ["otro", "Otros"],
];

export const DOC_STATUS_PILL: Record<ProDocument["status"], string> = {
  pendiente: "pill-warn",
  aprobado: "pill-ok",
  rechazado: "pill-bad",
};
const STATUS_LABEL: Record<ProDocument["status"], string> = {
  pendiente: "Pendiente",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
};

const isPdf = (path: string) => /\.pdf$/i.test(path);

/**
 * Documentos de verificación de un profesional (bucket privado "docs", con enlaces firmados de 1 hora),
 * agrupados por tipo, para aprobarlos o rechazarlos con una nota.
 */
export function ProDocuments({
  proId,
  onChanged,
}: {
  proId: string;
  onChanged?: () => void | Promise<void>;
}) {
  const [docs, setDocs] = useState<ProDocument[] | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const { data } = await supabase()
      .from("pro_documents")
      .select("*")
      .eq("pro_id", proId)
      .order("created_at", { ascending: false });
    const list = (data ?? []) as ProDocument[];
    setDocs(list);
    if (list.length) {
      const { data: signed } = await supabase()
        .storage.from("docs")
        .createSignedUrls(
          list.map((d) => d.path),
          3600,
        );
      const map: Record<string, string> = {};
      for (const s of signed ?? [])
        if (s.path && s.signedUrl) map[s.path] = s.signedUrl;
      setUrls(map);
    }
  }, [proId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  const review = async (doc: ProDocument, status: "aprobado" | "rechazado") => {
    let admin_note = "";
    if (status === "rechazado") {
      const note = window.prompt(
        "¿Por qué se rechaza? (lo verá el profesional)",
        "No se lee bien, súbelo otra vez.",
      );
      if (note === null) return;
      admin_note = note.trim().slice(0, 300);
    }
    await must(
      supabase()
        .from("pro_documents")
        .update({ status, admin_note })
        .eq("id", doc.id),
    );
    await load();
    await onChanged?.();
  };

  if (!docs) return <Spinner />;
  if (docs.length === 0)
    return <p className="text-muted">No ha subido documentos.</p>;

  return (
    <div className="flex flex-col gap-3">
      {DOC_KINDS.map(([kind, title]) => {
        const group = docs.filter((d) => d.kind === kind);
        if (!group.length) return null;
        return (
          <div key={kind}>
            <p className="mb-1.5 text-xs font-semibold text-muted">{title}</p>
            <div className="flex flex-wrap gap-3">
              {group.map((d) => {
                const url = urls[d.path];
                return (
                  <div
                    key={d.id}
                    className="flex w-52 flex-col gap-1.5 rounded-xl border border-line p-2"
                  >
                    <a
                      href={url ?? "#"}
                      target="_blank"
                      rel="noreferrer"
                      className="block"
                      title="Abrir en otra pestaña"
                    >
                      {url && !isPdf(d.path) ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={url}
                          alt={d.label || title}
                          className="h-32 w-full rounded-lg bg-paper object-contain"
                        />
                      ) : (
                        <span className="flex h-32 w-full flex-col items-center justify-center gap-1 rounded-lg bg-paper text-xs text-muted">
                          <FileText className="size-8" />{" "}
                          {isPdf(d.path) ? "PDF" : "Sin vista previa"}
                          <ExternalLink className="size-3.5" />
                        </span>
                      )}
                    </a>
                    {d.label && (
                      <p className="text-xs font-medium">{d.label}</p>
                    )}
                    <p className="flex flex-wrap items-center gap-1 text-xs text-muted">
                      <span className={`pill ${DOC_STATUS_PILL[d.status]}`}>
                        {STATUS_LABEL[d.status]}
                      </span>{" "}
                      {dateShort(d.created_at)}
                    </p>
                    {d.admin_note && (
                      <p className="text-xs text-muted">Nota: {d.admin_note}</p>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {d.status !== "aprobado" && (
                        <ActionButton
                          className="btn btn-sm btn-dark"
                          onAction={() => review(d, "aprobado")}
                        >
                          Aprobar
                        </ActionButton>
                      )}
                      {d.status !== "rechazado" && (
                        <ActionButton
                          className="btn btn-sm btn-danger"
                          onAction={() => review(d, "rechazado")}
                        >
                          Rechazar
                        </ActionButton>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
