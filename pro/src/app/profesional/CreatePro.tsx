"use client";

import { FileText, ShieldCheck, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { emptyPro, ProForm, proRow, type ProValues } from "@/components/ProForm";
import { emptyProfession, type Profession, type ResolvedProfession } from "@/components/ProfessionPicker";
import { ActionButton, PageHeader } from "@/components/ui";
import { useCategories } from "@/lib/catalog";
import { addDocument, DOC_ACCEPT, DOC_LABEL, docFileError, FAILED_DOCS_KEY, licenseNeeded } from "@/lib/docs";
import { saveCategories } from "@/lib/pro";
import { useSession } from "@/lib/session";
import { dbError, supabase } from "@/lib/supabase";
import type { DocKind } from "@/lib/types";

type Picked = { kind: DocKind; file: File };

/** Un campo para elegir archivos (foto o PDF) y ver los elegidos. */
function FilesField({
  title,
  hint,
  required,
  multiple,
  files,
  onAdd,
  onRemove,
}: {
  title: string;
  hint: string;
  required?: boolean;
  multiple?: boolean;
  files: File[];
  onAdd: (files: File[]) => void;
  onRemove: (file: File) => void;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
      <div>
        <p className="font-semibold">
          {title} {required ? <span className="text-brand">*</span> : <span className="text-xs font-normal text-muted">(opcional)</span>}
        </p>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      {files.map((file) => (
        <div key={file.name + file.size} className="flex items-center gap-2 text-sm">
          <FileText className="size-4 text-muted" /> <span className="min-w-0 flex-1 truncate">{file.name}</span>
          <button type="button" className="cursor-pointer text-muted hover:text-bad" aria-label="Quitar" onClick={() => onRemove(file)}>
            <X className="size-4" />
          </button>
        </div>
      ))}
      {(multiple || files.length === 0) && (
        <label className="btn btn-sm cursor-pointer self-start">
          {files.length ? "Agregar otro" : "Elegir archivo"}
          <input
            type="file"
            accept={DOC_ACCEPT}
            multiple={multiple}
            className="hidden"
            onChange={(event) => {
              onAdd(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
        </label>
      )}
    </div>
  );
}

/** Asistente para crear el perfil profesional (gratis): 1) datos y profesión, 2) documentos para verificar. Pone un horario inicial de lunes a sábado. */
export function CreatePro() {
  const { session, profile, reload } = useSession();
  const categories = useCategories();
  const router = useRouter();
  // Lo elegido en el selector de profesión: se guarda aquí para que «Atrás» desde el paso 2 no lo borre.
  const [picked, setPicked] = useState<Profession>(emptyProfession);
  const [values, setValues] = useState<ProValues>({ ...emptyPro(profile?.phone ?? ""), name: profile?.full_name ?? "" });
  const [profession, setProfession] = useState<ResolvedProfession | null>(null);
  const [docs, setDocs] = useState<Picked[]>([]);
  const [fileError, setFileError] = useState("");

  const needsLicense = profession ? licenseNeeded(categories, profession.categoryIds) : false;
  const of = (kind: DocKind) => docs.filter((d) => d.kind === kind).map((d) => d.file);
  const add = (kinds: DocKind, files: File[], single = false) => {
    const problem = files.map(docFileError).find(Boolean);
    setFileError(problem ?? "");
    if (problem) return;
    setDocs((old) => [...(single ? old.filter((d) => d.kind !== kinds) : old), ...files.map((file) => ({ kind: kinds, file }))]);
  };
  const remove = (file: File) => setDocs((old) => old.filter((d) => d.file !== file));

  async function create() {
    if (!profession) return;
    if (!of("foto_titular").length) throw new Error("Sube una foto del titular.");
    if (!of("identificacion").length) throw new Error("Sube tu identificación oficial.");
    if (needsLicense && !of("cedula").length && !of("certificado").length) throw new Error("Sube tu cédula profesional o un certificado.");
    const db = supabase();
    const { data, error } = await db
      .from("pros")
      .insert({ ...proRow(values), no_specialty: profession.noSpecialty, owner_id: session!.user.id })
      .select("id")
      .single();
    if (error) throw new Error(dbError(error));
    if (profession.categoryIds.length) await saveCategories(data.id, profession.categoryIds);
    if (profession.requests.length) await db.from("category_requests").insert(profession.requests.map((r) => ({ ...r, pro_id: data.id })));
    const hours = [1, 2, 3, 4, 5].map((weekday) => ({ pro_id: data.id, weekday, starts: "09:00", ends: "18:00" }));
    hours.push({ pro_id: data.id, weekday: 6, starts: "09:00", ends: "14:00" });
    await db.from("pro_hours").insert(hours);
    // Si un documento falla, el perfil ya existe: se avisa cuáles faltaron y se lleva a Documentos para subirlos ahí.
    const failed: string[] = [];
    for (const doc of docs) {
      await addDocument(session!.user.id, data.id, doc.kind, doc.file).catch((caught: Error) => {
        failed.push(`${DOC_LABEL[doc.kind]} (${doc.file.name}): ${caught.message}`);
      });
    }
    if (failed.length) {
      sessionStorage.setItem(FAILED_DOCS_KEY, JSON.stringify(failed));
      router.replace("/profesional/documentos");
    }
    await reload();
  }

  if (!profession)
    return (
      <>
        <PageHeader
          title="Crea tu perfil profesional"
          subtitle="Es gratis. Paso 1 de 2: tus datos. Apareces en el mapa, muestras tus trabajos y recibes citas con tu horario."
        />
        <ProForm
          creating
          profession={picked}
          onProfessionChange={setPicked}
          initial={values}
          initialCategories={[]}
          submitLabel="Siguiente: verificación"
          onSubmit={async (next, _categories, resolved) => {
            setValues(next);
            setProfession(resolved);
            window.scrollTo({ top: 0 });
          }}
        />
      </>
    );

  return (
    <>
      <PageHeader title="Verifica tu perfil" subtitle={`Paso 2 de 2: documentos. Te registras como «${values.headline}».`} />
      <section className="card flex flex-col gap-4">
        <p className="flex items-start gap-2 rounded-xl bg-brand-soft/50 p-3 text-sm">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>
            Tus documentos son privados: solo los ve el equipo de Akos para darte la insignia de <b>verificado</b>, que da más confianza a tus clientes. Fotos o
            PDF de hasta 10 MB.
          </span>
        </p>
        <FilesField
          title="Foto del titular"
          hint={values.kind === "negocio" ? "Una foto clara de la cara de la persona responsable del negocio." : "Una foto clara de tu cara, de frente."}
          required
          files={of("foto_titular")}
          onAdd={(files) => add("foto_titular", files.slice(0, 1), true)}
          onRemove={remove}
        />
        <FilesField
          title="Identificación oficial"
          hint="INE (frente y reverso) o pasaporte, del titular."
          required
          multiple
          files={of("identificacion")}
          onAdd={(files) => add("identificacion", files)}
          onRemove={remove}
        />
        <FilesField
          title="Cédula profesional o certificados"
          hint={
            needsLicense
              ? "Para Salud y Abogados pedimos tu cédula profesional (o título). Puedes subir varios."
              : "Cédula, título, diplomas o certificaciones que respalden tu trabajo. Puedes subir varios."
          }
          required={needsLicense}
          multiple
          files={[...of("cedula"), ...of("certificado")]}
          onAdd={(files) => add(needsLicense ? "cedula" : "certificado", files)}
          onRemove={remove}
        />
        {fileError && <p className="error">{fileError}</p>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" className="btn" onClick={() => setProfession(null)}>
            Atrás
          </button>
          <ActionButton className="btn btn-primary btn-lg" onAction={create}>
            Crear mi perfil
          </ActionButton>
        </div>
      </section>
    </>
  );
}
