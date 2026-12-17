"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { SiteHeader } from "@/components/SiteHeader";
import { Spinner } from "@/components/ui";
import { useSession } from "@/lib/session";

/** Regreso de Stripe Checkout y del portal de pagos. */
function Result() {
  const state = useSearchParams().get("estado");
  const { reload } = useSession();

  // El webhook puede tardar unos segundos: se recarga el plan dos veces.
  useEffect(() => {
    const timers = [setTimeout(() => void reload(), 2500), setTimeout(() => void reload(), 8000)];
    return () => timers.forEach(clearTimeout);
  }, [reload]);

  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <div className="card text-center">
        <h1>{state === "listo" ? "¡Listo! Tu plan está activo" : state === "cancelado" ? "Pago cancelado" : "Pagos actualizados"}</h1>
        <p className="mt-2 text-sm text-muted">
          {state === "listo"
            ? "Puede tardar unos segundos en verse en tu panel."
            : state === "cancelado"
              ? "No se hizo ningún cargo."
              : "Los cambios de tu suscripción se aplican en unos segundos."}
        </p>
        <Link href="/profesional/plan" className="btn btn-primary mt-6">
          Volver a mi plan
        </Link>
      </div>
    </main>
  );
}

export default function Page() {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<Spinner />}>
        <Result />
      </Suspense>
    </>
  );
}
