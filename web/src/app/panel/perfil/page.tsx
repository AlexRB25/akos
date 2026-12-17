"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ActionButton, Avatar, PageHeader } from "@/components/ui";
import { useSession } from "@/lib/session";
import { api, dbError, supabase, uploadMedia } from "@/lib/supabase";

export default function ProfilePage() {
  const router = useRouter();
  const { session, profile, reload } = useSession();
  const [form, setForm] = useState(() => ({ full_name: profile?.full_name ?? "", phone: profile?.phone ?? "" }));
  const [saved, setSaved] = useState(false);

  if (!session || !profile) return null;

  return (
    <>
      <PageHeader title="Mi perfil" subtitle={profile.email} />
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card flex flex-col gap-3">
          <div className="flex items-center gap-4">
            <Avatar path={profile.avatar_path} name={profile.full_name || profile.email} size={72} />
            <label className="btn btn-sm cursor-pointer">
              Cambiar foto
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  const { path, error } = await uploadMedia(session.user.id, file);
                  if (error) return alert(dbError(error));
                  await supabase().from("profiles").update({ avatar_path: path }).eq("id", session.user.id);
                  await reload();
                }}
              />
            </label>
          </div>
          <label className="label">
            Nombre
            <input className="input" value={form.full_name} onChange={(event) => setForm({ ...form, full_name: event.target.value })} />
          </label>
          <label className="label">
            Teléfono (lo ve el profesional con quien agendas)
            <input className="input" type="tel" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </label>
          {saved && <p className="success">Guardado.</p>}
          <ActionButton
            className="btn btn-primary self-start"
            onAction={async () => {
              const { error } = await supabase().from("profiles").update({ full_name: form.full_name.trim(), phone: form.phone.trim() }).eq("id", session.user.id);
              if (error) throw new Error(dbError(error));
              await reload();
              setSaved(true);
            }}
          >
            Guardar
          </ActionButton>
        </section>

        <section className="card flex flex-col gap-3">
          <h2>Seguridad</h2>
          <ActionButton
            onAction={async () => {
              const { error } = await supabase().auth.resetPasswordForEmail(profile.email, { redirectTo: `${window.location.origin}/nueva-contrasena` });
              if (error) throw new Error(error.message);
              alert("Te enviamos un enlace para cambiar tu contraseña.");
            }}
          >
            Cambiar contraseña
          </ActionButton>
          <h2 className="mt-4">Borrar mi cuenta</h2>
          <p className="text-sm text-muted">Se borran tu cuenta, tus citas, tus favoritos y, si tienes, tu perfil profesional. No se puede deshacer.</p>
          <ActionButton
            className="btn btn-danger self-start"
            confirm="¿Seguro que quieres borrar tu cuenta para siempre?"
            onAction={async () => {
              await api("/api/cuenta", {}, "DELETE");
              await supabase().auth.signOut();
              router.replace("/");
            }}
          >
            Borrar mi cuenta
          </ActionButton>
        </section>
      </div>
    </>
  );
}
