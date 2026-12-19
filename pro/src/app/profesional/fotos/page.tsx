"use client";

import { ArrowLeft, ArrowRight, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useCallback, useState } from "react";
import { ActionButton, Empty, PageHeader, Spinner } from "@/components/ui";
import { useLoader } from "@/lib/hooks";
import { usage, usePlanLimit } from "@/lib/plan";
import { useSession } from "@/lib/session";
import { dbError, mediaUrl, supabase, uploadMedia } from "@/lib/supabase";
import type { ProPhoto } from "@/lib/types";

const MAX_MB = 10;

export default function Photos() {
  const { pro, session } = useSession();
  const [photos, setPhotos] = useState<ProPhoto[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const limit = usePlanLimit(pro?.id, "fotos");

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("pro_photos").select("*").eq("pro_id", pro.id).order("sort").order("created_at", { ascending: false });
    setPhotos((data ?? []) as ProPhoto[]);
  }, [pro]);

  useLoader(load);

  if (!pro || !session || photos === null || limit === undefined) return <Spinner />;
  const full = limit !== null && photos.length >= limit;

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError("");
    try {
      let sort = photos!.length;
      const room = limit == null ? files.length : Math.max(0, limit - photos!.length);
      if (room < files.length) setError(`Tu plan permite ${limit} fotos: se suben solo ${room}.`);
      for (const file of Array.from(files).slice(0, room)) {
        if (file.size > MAX_MB * 1024 * 1024) throw new Error(`${file.name} pesa más de ${MAX_MB} MB.`);
        const { path, error: uploadError } = await uploadMedia(session!.user.id, file);
        if (uploadError) throw new Error(dbError(uploadError));
        const { error: insertError } = await supabase().from("pro_photos").insert({ pro_id: pro!.id, path, sort: sort++ });
        if (insertError) {
          await supabase().storage.from("media").remove([path]);
          throw new Error(dbError(insertError));
        }
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
      await load();
    }
  }

  async function move(index: number, delta: number) {
    const list = [...photos!];
    const [item] = list.splice(index, 1);
    list.splice(index + delta, 0, item);
    setPhotos(list);
    await Promise.all(list.map((p, i) => supabase().from("pro_photos").update({ sort: i }).eq("id", p.id)));
  }

  return (
    <>
      <PageHeader
        title="Fotos de trabajos"
        subtitle={`Muestra lo que haces (${usage(photos.length, limit)} fotos${limit === null ? "" : " de tu plan"}, ${MAX_MB} MB cada una). La primera sale primero en tu perfil.`}
        actions={
          <label className={`btn btn-primary cursor-pointer ${busy || full ? "pointer-events-none opacity-50" : ""}`}>
            <Upload className="size-4" /> {busy ? "Subiendo…" : "Subir fotos"}
            <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void upload(event.target.files)} />
          </label>
        }
      />
      {full && (
        <p className="notice mb-4">
          {limit === 0 ? "Tu plan no incluye fotos de trabajos." : `Llegaste a las ${limit} fotos de tu plan.`}{" "}
          <Link href="/profesional/plan" className="font-bold underline">
            Mejora tu plan
          </Link>{" "}
          para subir más.
        </p>
      )}
      {error && <p className="error mb-4">{error}</p>}
      {photos.length === 0 ? (
        <Empty title="Aún no subes fotos">Los perfiles con fotos de sus trabajos reciben más citas.</Empty>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {photos.map((photo, i) => (
            <div key={photo.id} className="card flex flex-col gap-2 p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaUrl(photo.path)!} alt={photo.caption} className="aspect-square w-full rounded-xl object-cover" />
              <input
                className="input py-1 text-xs"
                placeholder="Pie de foto"
                maxLength={200}
                defaultValue={photo.caption}
                onBlur={async (event) => {
                  if (event.target.value !== photo.caption) await supabase().from("pro_photos").update({ caption: event.target.value.trim() }).eq("id", photo.id);
                }}
              />
              <div className="flex items-center justify-between">
                <div className="flex gap-1">
                  <button type="button" className="btn btn-sm px-2" disabled={i === 0} onClick={() => void move(i, -1)} aria-label="Antes">
                    <ArrowLeft className="size-3.5" />
                  </button>
                  <button type="button" className="btn btn-sm px-2" disabled={i === photos.length - 1} onClick={() => void move(i, 1)} aria-label="Después">
                    <ArrowRight className="size-3.5" />
                  </button>
                </div>
                <ActionButton
                  className="btn btn-sm btn-danger px-2"
                  confirm="¿Borrar esta foto?"
                  onAction={async () => {
                    const { error: deleteError } = await supabase().from("pro_photos").delete().eq("id", photo.id);
                    if (deleteError) throw new Error(dbError(deleteError));
                    await supabase().storage.from("media").remove([photo.path]);
                    await load();
                  }}
                >
                  <Trash2 className="size-3.5" />
                </ActionButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
