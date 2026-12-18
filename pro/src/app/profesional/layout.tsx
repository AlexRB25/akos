"use client";

import { Bell, CalendarDays, ChartColumn, Clock, Crown, Eye, Images, ListChecks, ShieldCheck, Star, UserRound, UserCog } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { CreatePro } from "./CreatePro";
import { PanelShell, useUnread } from "@/components/PanelShell";
import { Spinner } from "@/components/ui";
import { USUARIOS_URL } from "@/lib/links";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

export default function ProLayout({ children }: LayoutProps<"/profesional">) {
  const { pro, loading, session } = useSession();
  const unread = useUnread();
  const path = usePathname();
  const [pending, setPending] = useState(0);

  useEffect(() => {
    if (!pro) return;
    supabase()
      .from("appointments")
      .select("id", { count: "exact", head: true })
      .eq("pro_id", pro.id)
      .eq("status", "pendiente")
      .then(({ count }) => setPending(count ?? 0));
  }, [pro, path]);

  return (
    <PanelShell
      top={
        pro && (
          <Link href={`${USUARIOS_URL}/p/${pro.id}`} target="_blank" className="btn btn-ghost-light btn-sm">
            <Eye className="size-3.5" /> Ver mi perfil público
          </Link>
        )
      }
      sections={
        pro
          ? [
              {
                title: "Mi trabajo",
                items: [
                  { href: "/profesional", label: "Resumen", icon: ChartColumn, exact: true },
                  { href: "/profesional/agenda", label: "Agenda", icon: CalendarDays, badge: pending },
                  { href: "/profesional/resenas", label: "Reseñas", icon: Star },
                ],
              },
              {
                title: "Mi perfil",
                items: [
                  { href: "/profesional/perfil", label: "Datos y ubicación", icon: UserCog },
                  { href: "/profesional/servicios", label: "Servicios", icon: ListChecks },
                  { href: "/profesional/horarios", label: "Horarios y agenda", icon: Clock },
                  { href: "/profesional/fotos", label: "Fotos de trabajos", icon: Images },
                  { href: "/profesional/documentos", label: "Documentos y verificación", icon: ShieldCheck },
                  { href: "/profesional/plan", label: "Plan", icon: Crown },
                ],
              },
              {
                title: "Cuenta",
                items: [
                  { href: "/profesional/notificaciones", label: "Notificaciones", icon: Bell, badge: unread },
                  { href: `${USUARIOS_URL}/panel/citas`, label: "Mis citas como usuario", icon: UserRound },
                ],
              },
            ]
          : [{ title: "Cuenta", items: [{ href: `${USUARIOS_URL}/panel/citas`, label: "Mis citas como usuario", icon: UserRound }] }]
      }
    >
      {loading || !session ? <Spinner /> : pro ? children : <CreatePro />}
    </PanelShell>
  );
}
