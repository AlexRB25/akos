"use client";

import { CalendarCheck, CheckCircle2, LocateFixed, MapPinned, Search, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CategoryIcon } from "@/components/CategoryIcon";
import { ProListItem } from "@/components/ProListItem";
import { PromoStrip } from "@/components/PromoStrip";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { topCategories, useCategories } from "@/lib/catalog";
import { PRO_URL } from "@/lib/links";
import { mediaUrl, supabase } from "@/lib/supabase";
import type { SearchResult } from "@/lib/types";

export default function Home() {
  const router = useRouter();
  const categories = useCategories();
  const [query, setQuery] = useState("");
  const [featured, setFeatured] = useState<SearchResult[]>([]);

  useEffect(() => {
    supabase()
      .rpc("search_pros", { p_limit: 6 })
      .then(({ data }) => setFeatured((data ?? []) as SearchResult[]));
  }, []);

  const go = (params: Record<string, string>) => router.push(`/buscar?${new URLSearchParams(params)}`);

  return (
    <>
      <SiteHeader />
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute -top-24 -right-40 h-[520px] w-[520px] rotate-45 rounded-[80px] bg-brand/90" />
        <div className="pointer-events-none absolute -right-10 bottom-0 hidden h-80 w-80 opacity-90 md:block">
          <Image src="/akos-glifo.png" alt="" fill className="object-contain" />
        </div>
        <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-20 md:pt-24 md:pb-28">
          <p className="pill bg-white/10 text-white">Profesionales cerca de ti</p>
          <h1 className="mt-4 max-w-2xl text-4xl leading-tight font-black md:text-6xl">
            El experto que necesitas, <span className="text-brand">a unos pasos.</span>
          </h1>
          <p className="mt-4 max-w-xl text-white/75 md:text-lg">
            Abogados, electricistas, plomeros, panaderías, wedding planners y mucho más. Mira sus trabajos y calificaciones en el mapa y
            agenda tu cita en minutos.
          </p>
          <form
            className="mt-8 flex max-w-2xl flex-col gap-2 rounded-3xl bg-white p-2 sm:flex-row sm:rounded-full"
            onSubmit={(event) => {
              event.preventDefault();
              go(query.trim() ? { q: query.trim() } : {});
            }}
          >
            <div className="flex flex-1 items-center gap-2 px-3 text-ink">
              <Search className="size-5 text-muted" />
              <input
                className="w-full bg-transparent py-2 text-base outline-none placeholder:text-muted/70"
                placeholder="¿Qué necesitas? Abogado familiar, electricista…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <button type="button" className="btn" onClick={() => go({ ...(query.trim() ? { q: query.trim() } : {}), cerca: "1" })}>
              <LocateFixed className="size-4" /> Cerca de mí
            </button>
            <button className="btn btn-primary">Buscar</button>
          </form>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4">
        <PromoStrip className="pt-10" />
        <section className="py-12">
          <h2 className="text-2xl font-extrabold">Explora por categoría</h2>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {topCategories(categories).map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => go({ cat: c.id })}
                className="card group flex cursor-pointer flex-col items-start gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:border-brand"
              >
                {c.image_path ? (
                  // eslint-disable-next-line @next/next/no-img-element -- imágenes del bucket de Supabase
                  <img src={mediaUrl(c.image_path) ?? ""} alt="" className="aspect-[4/3] w-full rounded-xl object-cover" loading="lazy" />
                ) : (
                  <span className="rounded-xl bg-ink p-2.5 text-white transition group-hover:bg-brand">
                    <CategoryIcon name={c.icon} />
                  </span>
                )}
                <span className="text-sm font-bold">{c.name}</span>
              </button>
            ))}
          </div>
        </section>

        {featured.length > 0 && (
          <section className="pb-12">
            <div className="flex items-end justify-between gap-3">
              <h2 className="text-2xl font-extrabold">Profesionales destacados</h2>
              <Link href="/buscar" className="text-sm font-bold text-brand">
                Ver el mapa →
              </Link>
            </div>
            <div className="mt-6 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {featured.map((pro) => (
                <ProListItem key={pro.id} pro={pro} />
              ))}
            </div>
          </section>
        )}

        <section className="grid gap-4 py-8 md:grid-cols-4">
          {[
            { icon: MapPinned, title: "Busca en el mapa", text: "Filtra por distancia, categoría, especialidad o nombre." },
            { icon: Star, title: "Compara", text: "Fotos de sus trabajos, servicios, precios y calificaciones reales." },
            { icon: CalendarCheck, title: "Agenda", text: "Elige día y hora según su horario. El profesional confirma tu cita." },
            { icon: CheckCircle2, title: "Califica", text: "Marca tu asistencia y deja tu opinión para ayudar a otros." },
          ].map(({ icon: Icon, title, text }, i) => (
            <div key={title} className="card">
              <div className="flex items-center gap-2">
                <span className="flex size-8 items-center justify-center rounded-full bg-brand text-sm font-black text-white">{i + 1}</span>
                <Icon className="size-5" />
              </div>
              <p className="mt-3 font-bold">{title}</p>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          ))}
        </section>

        <section className="my-12 overflow-hidden rounded-3xl bg-ink p-8 text-white md:p-12">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="max-w-xl">
              <h2 className="text-3xl font-black">¿Ofreces un servicio?</h2>
              <p className="mt-2 text-white/75">
                Regístrate gratis, aparece en el mapa, muestra tus trabajos y recibe citas con tu propio horario. Con el plan Pro sales
                primero en las búsquedas.
              </p>
            </div>
            <a href={PRO_URL} className="btn btn-primary btn-lg">
              Soy profesional
            </a>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
