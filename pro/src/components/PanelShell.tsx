"use client";

import { LogOut, Menu, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/SiteHeader";
import { Avatar, Spinner } from "@/components/ui";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";

export type NavItem = { href: string; label: string; icon: LucideIcon; badge?: number; exact?: boolean };
export type NavSection = { title: string; items: NavItem[] };

/** Panel con menú lateral oscuro (usuario y profesional). Manda a /entrar si no hay sesión. */
export function PanelShell({ sections, top, children }: { sections: NavSection[]; top?: ReactNode; children: ReactNode }) {
  const { session, profile, loading } = useSession();
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!loading && !session) router.replace(`/entrar?siguiente=${encodeURIComponent(path)}`);
  }, [loading, session, router, path]);

  if (loading || !session) return <Spinner />;

  const active = (item: NavItem) => (item.exact ? path === item.href : path === item.href || path.startsWith(`${item.href}/`));

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_1fr]">
      <aside
        className={`fixed inset-y-0 left-0 z-[1500] flex w-64 flex-col gap-6 overflow-y-auto bg-ink p-4 transition-transform lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <Logo light />
        {top}
        <nav className="flex flex-col gap-5 text-sm">
          {sections.map((section) => (
            <div key={section.title}>
              <p className="mb-1 px-3 text-[11px] font-bold tracking-wide text-white/40 uppercase">{section.title}</p>
              {section.items.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 font-medium ${active(item) ? "bg-brand text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}
                >
                  <item.icon className="size-4" /> <span className="flex-1">{item.label}</span>
                  {!!item.badge && <span className="rounded-full bg-white px-1.5 text-[11px] font-black text-brand">{item.badge}</span>}
                </Link>
              ))}
            </div>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2 border-t border-white/10 pt-4">
          <Avatar path={profile?.avatar_path} name={profile?.full_name || session.user.email || ""} size={32} />
          <span className="min-w-0 flex-1 truncate text-xs text-white/70">{profile?.full_name || session.user.email}</span>
          <button
            type="button"
            className="cursor-pointer text-white/60 hover:text-white"
            aria-label="Salir"
            onClick={async () => {
              await supabase().auth.signOut();
              router.replace("/");
            }}
          >
            <LogOut className="size-4" />
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-[1400] bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0">
        <header className="sticky top-0 z-[1000] flex items-center gap-3 bg-ink px-4 py-3 text-white lg:hidden">
          <button type="button" className="cursor-pointer" onClick={() => setOpen(true)} aria-label="Menú">
            <Menu className="size-5" />
          </button>
          <Logo light />
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 lg:px-8 lg:py-8">
          {profile?.blocked && <p className="error mb-4">Tu cuenta está bloqueada. Escríbenos si crees que es un error.</p>}
          {children}
        </main>
      </div>
    </div>
  );
}

/** Cuántos avisos sin leer tiene el usuario (se vuelve a contar al cambiar de página). */
export function useUnread() {
  const { session } = useSession();
  const path = usePathname();
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!session) return;
    supabase()
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null)
      .then(({ count }) => setUnread(count ?? 0));
  }, [session, path]);
  return unread;
}
