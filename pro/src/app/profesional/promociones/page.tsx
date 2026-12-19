"use client";

import { Megaphone, Pause, Pencil, Play, Plus, Trash2, Upload } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ActionButton, Empty, Modal, PageHeader, Spinner } from "@/components/ui";
import { dateShort } from "@/lib/format";
import { useAppSettings, usePlanLimit } from "@/lib/plan";
import { useSession } from "@/lib/session";
import { dbError, mediaUrl, supabase } from "@/lib/supabase";
import type { Promo } from "@/lib/types";

const MAX_MB = 5;
const STATUS: Record<Promo["status"], { label: string; pill: string }> = {
  pendiente: { label: "En revisión", pill: "pill-warn" },
  aprobada: { label: "Publicada", pill: "pill-ok" },
  rechazada: { label: "No aprobada", pill: "pill-bad" },
};

const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Mexico_City" });
/** ¿Cuenta para el límite del plan? (no rechazada y sin terminar). */
const counts = (p: Promo) => p.status !== "rechazada" && (!p.ends_on || p.ends_on >= today());

export default function Promos() {
  const { pro } = useSession();
  const settings = useAppSettings();
  const limit = usePlanLimit(pro?.id, "promociones");
  const [rows, setRows] = useState<Promo[] | null>(null);
  const [editing, setEditing] = useState<Promo | "new" | null>(null);

  const load = useCallback(async () => {
    if (!pro) return;
    const { data } = await supabase().from("promos").select("*").eq("pro_id", pro.id).order("created_at", { ascending: false });
    setRows((data ?? []) as Promo[]);
  }, [pro]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- carga datos del servidor
    void load();
  }, [load]);

  if (!pro || !settings || rows === null || limit === undefined) return <Spinner />;
  const active = rows.filter(counts).length;
  const full = limit !== null && active >= limit;

  return (
    <>
      <PageHeader
        title="Promociones"
        subtitle={`Banners que ven los usuarios que están cerca de ti.${settings.promo_review ? " Las revisamos antes de publicarlas." : ""}`}
        actions={
          <button type="button" className="btn btn-primary" disabled={full} onClick={() => setEditing("new")}>
            <Plus className="size-4" /> Nueva promoción
          </button>
        }
      />
      {limit === 0 ? (
        <p className="notice mb-4">
          Tu plan no incluye promociones.{" "}
          <Link href="/profesional/plan" className="font-bold underline">
            Mejora tu plan
          </Link>{" "}
          para publicarlas.
        </p>
      ) : (
        <p className="mb-4 text-sm text-muted">
          {limit === null ? `Tienes ${active} promociones activas (sin límite).` : `Tienes ${active} de ${limit} promociones activas que permite tu plan.`}
          {full && (
            <>
              {" "}
              <Link href="/profesional/plan" className="font-bold text-brand">
                Mejora tu plan
              </Link>{" "}
              o borra una para publicar otra.
            </>
          )}
        </p>
      )}

      {rows.length === 0 ? (
        <Empty title="Aún no tienes promociones">Ej.: «2x1 en instalaciones este mes» o «Primera consulta con 20 % de descuento».</Empty>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {rows.map((promo) => (
            <section key={promo.id} className="card flex flex-col gap-3">
              <Banner title={promo.title} body={promo.body} image={mediaUrl(promo.image_path)} name={pro.name} />
              <div className="flex flex-wrap items-center gap-1 text-xs">
                <span className={`pill ${STATUS[promo.status].pill}`}>{STATUS[promo.status].label}</span>
                {promo.paused && <span className="pill">En pausa</span>}
                {promo.ends_on && promo.ends_on < today() && <span className="pill">Terminó</span>}
                <span className="pill">{promo.radius_km} km a la redonda</span>
                <span className="pill">{promo.clicks} clics</span>
              </div>
              <p className="text-xs text-muted">
                Desde el {dateShort(`${promo.starts_on}T12:00:00`)}
                {promo.ends_on ? ` hasta el ${dateShort(`${promo.ends_on}T12:00:00`)}` : " sin fecha de fin"}
              </p>
              {promo.status === "rechazada" && promo.admin_note && <p className="error">{promo.admin_note}</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-sm" onClick={() => setEditing(promo)}>
                  <Pencil className="size-3.5" /> Editar
                </button>
                <ActionButton
                  className="btn btn-sm"
                  onAction={async () => {
                    const { error } = await supabase().from("promos").update({ paused: !promo.paused }).eq("id", promo.id);
                    if (error) throw new Error(dbError(error));
                    await load();
                  }}
                >
                  {promo.paused ? <Play className="size-3.5" /> : <Pause className="size-3.5" />} {promo.paused ? "Reanudar" : "Pausar"}
                </ActionButton>
                <ActionButton
                  className="btn btn-sm btn-danger"
                  confirm="¿Borrar esta promoción?"
                  onAction={async () => {
                    const { error } = await supabase().from("promos").delete().eq("id", promo.id);
                    if (error) throw new Error(dbError(error));
                    await supabase().storage.from("media").remove([promo.image_path]);
                    await load();
                  }}
                >
                  <Trash2 className="size-3.5" /> Borrar
                </ActionButton>
              </div>
            </section>
          ))}
        </div>
      )}

      {editing && (
        <Editor
          promo={editing === "new" ? null : editing}
          maxRadius={settings.promo_max_radius_km}
          review={settings.promo_review}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
    </>
  );
}

/** Cómo se ve el banner para los usuarios. */
function Banner({ title, body, image, name }: { title: string; body: string; image: string | null; name: string }) {
  return (
    <div className="relative aspect-[2/1] overflow-hidden rounded-xl bg-ink text-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image && <img src={image} alt="" className="absolute inset-0 size-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <p className="text-[11px] font-semibold text-white/70">{name}</p>
        <p className="text-lg leading-tight font-black">{title || "Título de tu promoción"}</p>
        {body && <p className="mt-0.5 text-sm text-white/85">{body}</p>}
      </div>
      {!image && (
        <span className="absolute top-3 right-3 flex items-center gap-1 text-xs text-white/60">
          <Megaphone className="size-3.5" /> Sube una imagen
        </span>
      )}
    </div>
  );
}

function Editor({
  promo,
  maxRadius,
  review,
  onClose,
  onSaved,
}: {
  promo: Promo | null;
  maxRadius: number;
  review: boolean;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { pro, session } = useSession();
  const [title, setTitle] = useState(promo?.title ?? "");
  const [body, setBody] = useState(promo?.body ?? "");
  const [radius, setRadius] = useState(Math.min(promo?.radius_km ?? 15, maxRadius));
  const [startsOn, setStartsOn] = useState(promo?.starts_on ?? today());
  const [endsOn, setEndsOn] = useState(promo?.ends_on ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(promo ? mediaUrl(promo.image_path) : null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (!pro || !session) return null;

  async function save() {
    setError("");
    if (title.trim().length < 3) return setError("Escribe un título de al menos 3 letras.");
    if (!promo && !file) return setError("Sube una imagen para tu banner.");
    if (endsOn && endsOn < startsOn) return setError("La fecha de fin va después de la de inicio.");
    setBusy(true);
    let uploaded: string | null = null;
    try {
      if (file) {
        if (file.size > MAX_MB * 1024 * 1024) throw new Error(`La imagen pesa más de ${MAX_MB} MB.`);
        const extension = file.name.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
        uploaded = `${session!.user.id}/promo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
        const { error: uploadError } = await supabase().storage.from("media").upload(uploaded, file, { contentType: file.type });
        if (uploadError) {
          uploaded = null;
          throw new Error(dbError(uploadError));
        }
      }
      const values = {
        title: title.trim(),
        body: body.trim(),
        radius_km: radius,
        starts_on: startsOn,
        ends_on: endsOn || null,
        ...(uploaded ? { image_path: uploaded } : {}),
      };
      const db = supabase().from("promos");
      const { error: saveError } = promo ? await db.update(values).eq("id", promo.id) : await db.insert({ ...values, pro_id: pro!.id });
      if (saveError) throw new Error(dbError(saveError));
      if (promo && uploaded) await supabase().storage.from("media").remove([promo.image_path]);
      await onSaved();
    } catch (caught) {
      if (uploaded) await supabase().storage.from("media").remove([uploaded]);
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal title={promo ? "Editar promoción" : "Nueva promoción"} onClose={onClose}>
      <div className="flex flex-col gap-3">
        <Banner title={title} body={body} image={preview} name={pro.name} />
        <label className="btn btn-sm cursor-pointer self-start">
          <Upload className="size-3.5" /> {preview ? "Cambiar imagen" : "Subir imagen"}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(event) => {
              const next = event.target.files?.[0];
              if (!next) return;
              setFile(next);
              setPreview(URL.createObjectURL(next));
            }}
          />
        </label>
        <p className="-mt-2 text-xs text-muted">Horizontal (2:1) se ve mejor. Hasta {MAX_MB} MB.</p>
        <label className="label">
          Título ({title.length}/60)
          <input className="input" maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="2x1 en instalaciones" />
        </label>
        <label className="label">
          Texto ({body.length}/160)
          <textarea className="input" rows={2} maxLength={160} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Solo en diciembre. Agenda tu cita en Akos." />
        </label>
        <label className="label">
          Se ve a {radius} km a la redonda (máximo {maxRadius})
          <input type="range" min={1} max={maxRadius} value={radius} onChange={(e) => setRadius(Number(e.target.value))} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">
            Desde
            <input className="input" type="date" value={startsOn} onChange={(e) => setStartsOn(e.target.value)} />
          </label>
          <label className="label">
            Hasta (opcional)
            <input className="input" type="date" value={endsOn} min={startsOn} onChange={(e) => setEndsOn(e.target.value)} />
          </label>
        </div>
        {review && <p className="text-xs text-muted">La revisamos antes de publicarla{promo ? "; si cambias el título, el texto o la imagen se vuelve a revisar" : ""}.</p>}
        {error && <p className="error">{error}</p>}
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void save()}>
          {busy ? "Guardando…" : "Guardar"}
        </button>
      </div>
    </Modal>
  );
}
