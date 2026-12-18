"use client";

import { Camera } from "lucide-react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { CategoryRequests } from "@/components/CategoryRequests";
import { ProForm, proRow } from "@/components/ProForm";
import { ActionButton, Avatar, PageHeader, Spinner } from "@/components/ui";
import { saveCategories } from "@/lib/pro";
import { useSession } from "@/lib/session";
import { dbError, mediaUrl, supabase, uploadMedia } from "@/lib/supabase";

export default function ProProfile() {
  const { pro, session, reload } = useSession();
  const [cats, setCats] = useState<string[] | null>(null);

  useEffect(() => {
    if (!pro) return;
    supabase()
      .from("pro_categories")
      .select("category_id")
      .eq("pro_id", pro.id)
      .then(({ data }) => setCats((data ?? []).map((row) => row.category_id as string)));
  }, [pro]);

  if (!pro || !session || cats === null) return <Spinner />;

  async function upload(field: "avatar_path" | "cover_path", file: File | undefined) {
    if (!file) return;
    const { path, error } = await uploadMedia(session!.user.id, file);
    if (error) return alert(dbError(error));
    const { error: saveError } = await supabase().from("pros").update({ [field]: path }).eq("id", pro!.id);
    if (saveError) return alert(dbError(saveError));
    await reload();
  }

  const cover = mediaUrl(pro.cover_path);

  return (
    <>
      <PageHeader
        title="Datos y ubicación"
        subtitle={
          pro.verified ? (
            "Perfil verificado ✓"
          ) : (
            <>
              Sin verificar ·{" "}
              <Link href="/profesional/documentos" className="font-semibold text-brand underline">
                Sube tus documentos
              </Link>
            </>
          )
        }
      />
      {pro.suspended && <p className="error mb-4">Tu perfil fue suspendido por el equipo de Akos y no aparece en las búsquedas. Escríbenos para revisarlo.</p>}

      <section className="card mb-4 overflow-hidden p-0">
        <div className="relative h-36 bg-ink">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cover && <img src={cover} alt="" className="h-full w-full object-cover" />}
          <label className="btn btn-sm absolute right-3 bottom-3 cursor-pointer">
            <Camera className="size-3.5" /> Portada
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void upload("cover_path", event.target.files?.[0])} />
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-4 p-5">
          <Avatar path={pro.avatar_path} name={pro.name} size={72} />
          <label className="btn btn-sm cursor-pointer">
            <Camera className="size-3.5" /> {pro.kind === "negocio" ? "Logo" : "Foto de perfil"}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void upload("avatar_path", event.target.files?.[0])} />
          </label>
          <div className="ml-auto flex items-center gap-3">
            <span className="text-sm">{pro.active ? "Tu perfil está visible" : "Tu perfil está en pausa (no aparece en búsquedas)"}</span>
            <ActionButton
              className={`btn btn-sm ${pro.active ? "" : "btn-primary"}`}
              confirm={pro.active ? "Mientras esté en pausa no aparecerás en el mapa ni podrán agendarte. ¿Pausar?" : undefined}
              onAction={async () => {
                const { error } = await supabase().from("pros").update({ active: !pro.active }).eq("id", pro.id);
                if (error) throw new Error(dbError(error));
                await reload();
              }}
            >
              {pro.active ? "Pausar perfil" : "Reactivar perfil"}
            </ActionButton>
          </div>
        </div>
      </section>

      <ProForm
        initial={{ ...pro }}
        initialCategories={cats}
        submitLabel="Guardar cambios"
        categoriesExtra={<CategoryRequests proId={pro.id} />}
        onSubmit={async (values, categories) => {
          const { error } = await supabase().from("pros").update(proRow(values)).eq("id", pro.id);
          if (error) throw new Error(dbError(error));
          await saveCategories(pro.id, categories);
          await reload();
        }}
      />

      <section className="card mt-6 flex flex-col gap-2">
        <h2>Borrar mi perfil profesional</h2>
        <p className="text-sm text-muted">Se borran tu perfil, servicios, fotos, citas y reseñas. Tu cuenta de usuario se conserva.</p>
        <ActionButton
          className="btn btn-danger self-start"
          confirm="¿Borrar tu perfil profesional para siempre?"
          onAction={async () => {
            const { error } = await supabase().from("pros").delete().eq("id", pro.id);
            if (error) throw new Error(dbError(error));
            await reload();
          }}
        >
          Borrar perfil profesional
        </ActionButton>
      </section>
    </>
  );
}
