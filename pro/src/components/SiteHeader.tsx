"use client";

import Image from "next/image";
import Link from "next/link";
import { USUARIOS_URL } from "@/lib/links";
import { useSession } from "@/lib/session";

export function Logo({ light = false, href = "/" }: { light?: boolean; href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2">
      <Image src="/akos-icono.png" alt="" width={34} height={34} className="rounded-lg" priority />
      <span className={`text-xl font-black tracking-[0.18em] ${light ? "text-white" : "text-ink"}`}>
        A<span className="text-brand">K</span>OS
      </span>
      <span className="rounded-md bg-brand px-1.5 py-0.5 text-[10px] font-black tracking-wider text-white">PRO</span>
    </Link>
  );
}

export function SiteHeader() {
  const { session, loading } = useSession();
  return (
    <header className="sticky top-0 z-[1000] border-b border-white/10 bg-ink/95 text-white backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
        <Logo light />
        <nav className="flex items-center gap-2 text-sm">
          <a href={USUARIOS_URL} className="hidden px-2 font-semibold text-white/75 hover:text-white sm:block">
            Buscar profesionales
          </a>
          <Link href="/#precios" className="hidden px-2 font-semibold text-white/75 hover:text-white sm:block">
            Precios
          </Link>
          {!loading &&
            (session ? (
              <Link href="/profesional" className="btn btn-primary btn-sm">
                Mi panel
              </Link>
            ) : (
              <>
                <Link href="/entrar" className="btn btn-ghost-light btn-sm">
                  Entrar
                </Link>
                <Link href="/registro" className="btn btn-primary btn-sm">
                  Registrarme gratis
                </Link>
              </>
            ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-16 bg-ink text-white/70">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-10 text-sm">
        <Logo light />
        <div className="flex flex-wrap gap-4">
          <a href={USUARIOS_URL} className="hover:text-white">Buscar profesionales</a>
          <Link href="/terminos" className="hover:text-white">Términos</Link>
          <Link href="/privacidad" className="hover:text-white">Privacidad</Link>
        </div>
        <span>© {new Date().getFullYear()} Akos</span>
      </div>
    </footer>
  );
}
