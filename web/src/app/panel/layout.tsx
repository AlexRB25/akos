"use client";

import { Bell, BriefcaseBusiness, CalendarDays, Heart, Search, User } from "lucide-react";
import Link from "next/link";
import { PanelShell, useUnread } from "@/components/PanelShell";
import { PRO_URL } from "@/lib/links";
import { useSession } from "@/lib/session";

export default function UserPanelLayout({ children }: LayoutProps<"/panel">) {
  const { pro } = useSession();
  const unread = useUnread();
  return (
    <PanelShell
      top={
        <Link href="/buscar" className="btn btn-primary btn-sm">
          <Search className="size-3.5" /> Buscar profesionales
        </Link>
      }
      sections={[
        {
          title: "Mi cuenta",
          items: [
            { href: "/panel/citas", label: "Mis citas", icon: CalendarDays },
            { href: "/panel/favoritos", label: "Favoritos", icon: Heart },
            { href: "/panel/notificaciones", label: "Notificaciones", icon: Bell, badge: unread },
            { href: "/panel/perfil", label: "Mi perfil", icon: User },
          ],
        },
        {
          title: "Profesional",
          items: [{ href: `${PRO_URL}/profesional`, label: pro ? "Mi panel profesional" : "Ofrecer mis servicios", icon: BriefcaseBusiness }],
        },
      ]}
    >
      {children}
    </PanelShell>
  );
}
