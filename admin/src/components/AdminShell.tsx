"use client";

import type { Session } from "@supabase/supabase-js";
import {
  BriefcaseBusiness,
  CalendarDays,
  ChartColumn,
  Crown,
  FileCheck,
  Flag,
  GalleryHorizontal,
  Hourglass,
  Inbox,
  LayoutGrid,
  LogOut,
  Megaphone,
  Menu,
  Star,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Spinner } from "@/components/ui";
import { authErrorMessage } from "@/lib/auth-errors";
import { supabase, supabaseConfigured } from "@/lib/supabase";

type Counts = { solicitudes: number; verificacion: number; pruebas: number; promociones: number };

const NAV: { href: string; label: string; icon: LucideIcon; count?: keyof Counts }[] = [
  { href: "/", label: "Resumen", icon: ChartColumn },
  { href: "/usuarios", label: "Usuarios", icon: Users },
  { href: "/profesionales", label: "Profesionales", icon: BriefcaseBusiness },
  { href: "/verificacion", label: "Verificación", icon: FileCheck, count: "verificacion" },
  { href: "/categorias", label: "Categorías", icon: LayoutGrid },
  { href: "/solicitudes", label: "Solicitudes", icon: Inbox, count: "solicitudes" },
  { href: "/pruebas", label: "Pruebas gratis", icon: Hourglass, count: "pruebas" },
  { href: "/carrusel", label: "Carrusel", icon: GalleryHorizontal },
  { href: "/promociones", label: "Promociones", icon: Megaphone, count: "promociones" },
  { href: "/citas", label: "Citas", icon: CalendarDays },
  { href: "/resenas", label: "Reseñas", icon: Star },
  { href: "/reportes", label: "Reportes", icon: Flag },
  { href: "/planes", label: "Planes", icon: Crown },
];

/** Glifo del logo de Akos (letras AKOS y la F roja, fondo transparente). */
export function Logo({ className = "" }: { className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src="/akos-glifo.png" alt="" aria-hidden className={`object-contain ${className}`} />;
}

/** Signs the admin in and shows the dashboard only to accounts with profiles.is_admin. */
export function AdminShell({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState<boolean | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState<Counts>({ solicitudes: 0, verificacion: 0, pruebas: 0, promociones: 0 });
  const path = usePathname();

  useEffect(() => {
    const auth = supabase().auth;
    auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) return;
    supabase()
      .from("profiles")
      .select("is_admin")
      .eq("id", session.user.id)
      .maybeSingle()
      .then(({ data }) => setIsAdmin(Boolean(data?.is_admin)));
  }, [session]);

  // Pendientes del menú: se vuelven a contar al cambiar de sección.
  useEffect(() => {
    if (!isAdmin) return;
    loadPendingCounts().then(setCounts);
  }, [isAdmin, path]);

  if (!supabaseConfigured) return <Center>Falta configurar PB_SUPABASE_URL y PB_SUPABASE_PUBLISHABLE_KEY (ver .env.example).</Center>;
  if (session === undefined || (session && isAdmin === undefined)) return <Spinner />;
  if (!session) return <Login />;
  if (!isAdmin)
    return (
      <Center>
        <p className="font-semibold">Esta cuenta no es administradora.</p>
        <p className="mt-1 text-sm text-muted">{session.user.email}</p>
        <p className="mt-3 text-xs text-muted">
          En Supabase → SQL Editor: <code>update public.profiles set is_admin = true where email = &apos;tu@correo.com&apos;;</code>
        </p>
        <button type="button" className="btn mt-4" onClick={() => supabase().auth.signOut()}>
          Salir
        </button>
      </Center>
    );

  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[230px_1fr]">
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-60 flex-col gap-6 overflow-y-auto bg-ink p-4 transition-transform lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <p className="flex items-center gap-2 text-lg font-black text-white">
          <Logo className="size-9" /> Akos <span className="pill bg-brand text-white">Admin</span>
        </p>
        <nav className="flex flex-col gap-0.5 text-sm">
          {NAV.map(({ href, label, icon: Icon, count }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setOpen(false)}
              className={`flex items-center gap-3 rounded-xl px-3 py-2 ${active(href) ? "bg-brand text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}
            >
              <Icon className="size-4" /> {label}
              {count && counts[count] > 0 && (
                <span className={`ml-auto rounded-full px-1.5 text-xs font-bold ${active(href) ? "bg-white text-brand" : "bg-brand text-white"}`}>{counts[count]}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="mt-auto flex items-center gap-2 border-t border-white/10 pt-4 text-xs text-white/70">
          <span className="min-w-0 flex-1 truncate">{session.user.email}</span>
          <button type="button" className="cursor-pointer hover:text-white" aria-label="Salir" onClick={() => supabase().auth.signOut()}>
            <LogOut className="size-4" />
          </button>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-panel px-4 py-3 lg:hidden">
          <button type="button" className="cursor-pointer" onClick={() => setOpen(true)} aria-label="Menú">
            <Menu className="size-5" />
          </button>
          <span className="font-black">Akos <span className="text-brand">Admin</span></span>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

/** Pendientes: solicitudes de profesión, profesionales con documentos, extensiones de prueba y promociones por revisar. */
export async function loadPendingCounts(): Promise<Counts> {
  const db = supabase();
  const [req, docs, ext, promos] = await Promise.all([
    db.from("category_requests").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
    db.from("pro_documents").select("pro_id").eq("status", "pendiente").limit(5000),
    db.from("trial_extensions").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
    db.from("promos").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
  ]);
  return {
    solicitudes: req.count ?? 0,
    verificacion: new Set((docs.data ?? []).map((d: { pro_id: string }) => d.pro_id)).size,
    pruebas: ext.count ?? 0,
    promociones: promos.count ?? 0,
  };
}

function Center({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="card max-w-md text-center">{children}</div>
    </div>
  );
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink p-4">
      <form
        className="card flex w-full max-w-sm flex-col gap-3"
        onSubmit={async (event) => {
          event.preventDefault();
          setBusy(true);
          setError("");
          const { error } = await supabase().auth.signInWithPassword({ email: email.trim(), password });
          setBusy(false);
          if (error) setError(authErrorMessage(error));
        }}
      >
        <p className="flex items-center gap-3 rounded-xl bg-ink p-3 text-xl font-black text-white">
          <Logo className="size-10" /> Akos <span className="text-brand">Admin</span>
        </p>
        <label className="label">
          Correo
          <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="label">
          Contraseña
          <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="btn btn-primary" disabled={busy}>
          Entrar
        </button>
        <p className="text-xs text-muted">Usa tu cuenta de Akos. Solo entran las cuentas marcadas como administradoras.</p>
      </form>
    </div>
  );
}
