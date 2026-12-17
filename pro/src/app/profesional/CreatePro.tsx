"use client";

import { emptyPro, ProForm, proRow } from "@/components/ProForm";
import { PageHeader } from "@/components/ui";
import { saveCategories } from "@/lib/pro";
import { useSession } from "@/lib/session";
import { dbError, supabase } from "@/lib/supabase";

/** Asistente para crear el perfil profesional (gratis). Pone un horario inicial de lunes a sábado. */
export function CreatePro() {
  const { session, profile, reload } = useSession();
  return (
    <>
      <PageHeader
        title="Crea tu perfil profesional"
        subtitle="Es gratis. Apareces en el mapa, muestras tus trabajos y recibes citas con tu horario."
      />
      <ProForm
        initial={{ ...emptyPro(profile?.phone ?? ""), name: profile?.full_name ?? "" }}
        initialCategories={[]}
        submitLabel="Crear mi perfil"
        onSubmit={async (values, categories) => {
          const db = supabase();
          const { data, error } = await db.from("pros").insert({ ...proRow(values), owner_id: session!.user.id }).select("id").single();
          if (error) throw new Error(dbError(error));
          await saveCategories(data.id, categories);
          const hours = [1, 2, 3, 4, 5].map((weekday) => ({ pro_id: data.id, weekday, starts: "09:00", ends: "18:00" }));
          hours.push({ pro_id: data.id, weekday: 6, starts: "09:00", ends: "14:00" });
          await db.from("pro_hours").insert(hours);
          await reload();
        }}
      />
    </>
  );
}
