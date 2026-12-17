"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ActionButton, Avatar, Badges, Empty, PageHeader, Spinner, Stars } from "@/components/ui";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import type { ProCard } from "@/lib/types";

export default function Favorites() {
  const { session } = useSession();
  const [pros, setPros] = useState<ProCard[] | null>(null);

  useEffect(() => {
    if (!session) return;
    const db = supabase();
    db.from("favorites")
      .select("pro_id")
      .eq("user_id", session.user.id)
      .order("created_at", { ascending: false })
      .then(async ({ data }) => {
        const ids = (data ?? []).map((row) => row.pro_id as string);
        if (!ids.length) return setPros([]);
        const { data: cards } = await db.from("pro_cards").select("*").in("id", ids);
        setPros(ids.map((id) => (cards ?? []).find((c) => c.id === id)).filter(Boolean) as ProCard[]);
      });
  }, [session]);

  return (
    <>
      <PageHeader title="Favoritos" subtitle="Los profesionales que guardaste." />
      {pros === null ? (
        <Spinner />
      ) : pros.length === 0 ? (
        <Empty title="Aún no guardas a nadie">
          Toca «Guardar» en el perfil de un profesional. <Link href="/buscar" className="font-semibold text-brand">Explorar</Link>
        </Empty>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {pros.map((pro) => (
            <div key={pro.id} className="card flex items-center gap-3">
              <Avatar path={pro.avatar_path} name={pro.name} size={52} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link href={`/p/${pro.id}`} className="truncate font-bold hover:underline">
                    {pro.name}
                  </Link>
                  <Badges verified={pro.verified} featured={pro.featured} />
                </div>
                <p className="truncate text-sm text-muted">{pro.headline}</p>
                {pro.rating_count > 0 && <Stars value={pro.rating_avg} count={pro.rating_count} size={12} />}
              </div>
              <div className="flex flex-col gap-1">
                <Link href={`/agendar/${pro.id}`} className="btn btn-primary btn-sm">
                  Agendar
                </Link>
                <ActionButton
                  className="btn btn-sm"
                  onAction={async () => {
                    await supabase().from("favorites").delete().eq("pro_id", pro.id).eq("user_id", session!.user.id);
                    setPros(pros.filter((p) => p.id !== pro.id));
                  }}
                >
                  Quitar
                </ActionButton>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
