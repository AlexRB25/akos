"use client";

import { BadgeCheck, CalendarClock, Check, Images, MapPinned, Rocket, Star } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { CategoryIcon } from "@/components/CategoryIcon";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { topCategories, useCategories } from "@/lib/catalog";
import { money } from "@/lib/format";
import { benefitText, useAppSettings } from "@/lib/plan";
import { useSession } from "@/lib/session";
import { supabase } from "@/lib/supabase";
import type { Plan, PlanFeature } from "@/lib/types";

const BENEFITS = [
  { icon: MapPinned, title: "Aparece en el mapa", text: "Las personas de tu zona te encuentran por distancia, categoría y especialidad." },
  { icon: CalendarClock, title: "Agenda con tu horario", text: "Defines días, horas, descansos y días libres. Tú aceptas o rechazas cada cita." },
  { icon: Images, title: "Muestra tu trabajo", text: "Sube fotos de tus trabajos, tus servicios con precio y duración." },
  { icon: Star, title: "Calificaciones reales", text: "Solo quien terminó una cita contigo puede calificarte. Tú puedes responder." },
  { icon: BadgeCheck, title: "Insignia de verificado", text: "Registra tu cédula o licencia y obtén la insignia cuando la revisemos." },
  { icon: Rocket, title: "Sal primero con Pro", text: "Con el plan Pro apareces antes que los demás en las búsquedas de tu zona." },
];

export default function ProLanding() {
  const { session } = useSession();
  const categories = useCategories();
  const settings = useAppSettings();
  const [plans, setPlans] = useState<Plan[]>([]);
  const [features, setFeatures] = useState<PlanFeature[]>([]);

  useEffect(() => {
    const db = supabase();
    void Promise.all([
      db.from("plans").select("*").eq("active", true).order("sort"),
      db.from("plan_features").select("*").eq("active", true).order("sort"),
    ]).then(([p, f]) => {
      setFeatures((f.data ?? []) as PlanFeature[]);
      setPlans((p.data ?? []) as Plan[]);
    });
  }, []);
  const trialDays = settings?.trial_days ?? 0;

  const start = session ? "/profesional" : "/registro?siguiente=/profesional";

  return (
    <>
      <SiteHeader />
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="pointer-events-none absolute -top-24 -right-40 h-[520px] w-[520px] rotate-45 rounded-[80px] bg-brand/90" />
        <div className="pointer-events-none absolute -right-10 bottom-0 hidden h-80 w-80 md:block">
          <Image src="/akos-glifo.png" alt="" fill className="object-contain" />
        </div>
        <div className="relative mx-auto max-w-6xl px-4 pt-16 pb-20 md:pt-24 md:pb-28">
          <p className="pill bg-white/10 text-white">Para profesionales y negocios</p>
          <h1 className="mt-4 max-w-2xl text-4xl leading-tight font-black md:text-6xl">
            Más clientes cerca de ti, <span className="text-brand">con tu propia agenda.</span>
          </h1>
          <p className="mt-4 max-w-xl text-white/75 md:text-lg">
            Abogados, electricistas, plomeros, panaderías, wedding planners… Crea tu perfil gratis en minutos y recibe citas en la web y en la
            app Akos Pro.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={start} className="btn btn-primary btn-lg">
              {session ? "Ir a mi panel" : "Registrarme gratis"}
            </Link>
            <Link href="#precios" className="btn btn-ghost-light btn-lg">
              Ver precios
            </Link>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-4">
        <section className="grid gap-4 py-14 sm:grid-cols-2 lg:grid-cols-3">
          {BENEFITS.map(({ icon: Icon, title, text }) => (
            <div key={title} className="card">
              <span className="inline-flex rounded-xl bg-ink p-2.5 text-white">
                <Icon className="size-5" />
              </span>
              <p className="mt-3 font-bold">{title}</p>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          ))}
        </section>

        <section className="pb-14">
          <h2 className="text-2xl font-extrabold">¿Cómo funciona?</h2>
          <ol className="mt-6 grid gap-4 md:grid-cols-4">
            {[
              "Crea tu cuenta y tu perfil: categorías, ubicación, servicios y horario.",
              "Un cliente te encuentra en el mapa y te manda una solicitud de cita.",
              "La aceptas (o se acepta sola si lo prefieres) y le llega el aviso.",
              "Al terminar marcas la cita y tu cliente te califica.",
            ].map((text, i) => (
              <li key={text} className="card flex gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-black text-white">{i + 1}</span>
                <span className="text-sm">{text}</span>
              </li>
            ))}
          </ol>
        </section>

        <section id="precios" className="scroll-mt-20 pb-14">
          <h2 className="text-2xl font-extrabold">Precios</h2>
          <p className="mt-1 text-sm text-muted">
            {trialDays > 0 ? `Prueba Akos gratis ${trialDays} días.` : "Empieza gratis."} Cambia de plan cuando quieras; cancelas cuando quieras.
          </p>
          <div className="mt-6 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {plans.map((plan) => (
              <div key={plan.id} className={`card flex flex-col gap-4 ${plan.search_boost > 0 ? "border-brand ring-2 ring-brand/15" : ""}`}>
                <div className="flex items-center justify-between">
                  <p className="text-sm font-bold text-muted uppercase">{plan.name}</p>
                  {plan.search_boost > 0 && <span className="pill pill-brand">Recomendado</span>}
                </div>
                <p className="text-4xl font-black">
                  {Number(plan.price_mxn) ? money(plan.price_mxn) : "Gratis"}
                  {Number(plan.price_mxn) > 0 && <span className="text-sm font-semibold text-muted"> / {plan.billing_interval === "year" ? "año" : "mes"}</span>}
                </p>
                {plan.description && <p className="-mt-2 text-sm text-muted">{plan.description}</p>}
                <ul className="flex flex-1 flex-col gap-2 text-sm">
                  {features.flatMap((feature) => {
                    const text = benefitText(feature, plan.benefits?.[feature.key]);
                    return text
                      ? [
                          <li key={feature.key} className="flex gap-2">
                            <Check className="size-4 shrink-0 text-brand" /> {text}
                          </li>,
                        ]
                      : [];
                  })}
                  {plan.features.map((f) => (
                    <li key={f} className="flex gap-2">
                      <Check className="size-4 shrink-0 text-brand" /> {f}
                    </li>
                  ))}
                </ul>
                <Link href={Number(plan.price_mxn) > 0 ? (session ? "/profesional/plan" : "/registro?siguiente=/profesional/plan") : start} className={`btn ${plan.search_boost > 0 ? "btn-primary" : ""}`}>
                  {Number(plan.price_mxn) > 0 ? `Quiero ${plan.name}` : trialDays > 0 ? `Probar ${trialDays} días gratis` : "Empezar gratis"}
                </Link>
              </div>
            ))}
          </div>
        </section>

        {categories.length > 0 && (
          <section className="pb-8">
            <h2 className="text-2xl font-extrabold">Categorías en Akos</h2>
            <div className="mt-4 flex flex-wrap gap-2">
              {topCategories(categories).map((c) => (
                <span key={c.id} className="pill gap-1.5 bg-panel px-3 py-1.5 text-sm text-ink">
                  <CategoryIcon name={c.icon} className="size-4 text-brand" /> {c.name}
                </span>
              ))}
            </div>
            <p className="mt-3 text-sm text-muted">¿No ves la tuya? Elige «Otros servicios» y escríbenos para agregarla.</p>
          </section>
        )}
      </main>
      <SiteFooter />
    </>
  );
}
