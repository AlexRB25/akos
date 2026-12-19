"use client";

import { MapPin, Megaphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { km } from "@/lib/format";
import { mediaUrl, supabase } from "@/lib/supabase";
import type { NearbyPromo } from "@/lib/types";

type Point = { lat: number; lng: number };

/** Ubicación sin molestar: la del navegador si ya dio permiso; si no, la aproximada por IP. */
async function quietLocation(): Promise<Point | null> {
  try {
    const status = await navigator.permissions?.query({ name: "geolocation" });
    if (status?.state === "granted") {
      const here = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 600000, timeout: 8000 }),
      );
      return { lat: here.coords.latitude, lng: here.coords.longitude };
    }
  } catch {
    // Sin permiso o sin GPS: se usa la IP.
  }
  try {
    const response = await fetch("/api/geo?ip=1", { cache: "no-store" });
    const data = (await response.json()) as Partial<Point>;
    return typeof data.lat === "number" && typeof data.lng === "number" ? { lat: data.lat, lng: data.lng } : null;
  } catch {
    return null;
  }
}

/**
 * Promociones de profesionales cerca del usuario (cada una llega hasta el radio que eligió su profesional).
 * Sin `near` busca la ubicación por su cuenta. No se muestra nada si no hay promociones.
 */
export function PromoStrip({ near, className = "" }: { near?: Point | null; className?: string }) {
  const router = useRouter();
  const [promos, setPromos] = useState<NearbyPromo[]>([]);
  const lat = near?.lat;
  const lng = near?.lng;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const point = lat !== undefined && lng !== undefined ? { lat, lng } : await quietLocation();
      if (!point) return;
      const { data } = await supabase().rpc("nearby_promos", { p_lat: point.lat, p_lng: point.lng, p_limit: 8 });
      if (alive) setPromos((data ?? []) as NearbyPromo[]);
    })();
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  if (promos.length === 0) return null;

  const open = (promo: NearbyPromo) => {
    void supabase().rpc("promo_click", { p_id: promo.id });
    router.push(`/p/${promo.pro_id}`);
  };

  return (
    <section className={className}>
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <Megaphone className="size-5 text-brand" /> Promociones cerca de ti
      </h2>
      <div className="mt-3 flex snap-x gap-3 overflow-x-auto pb-2">
        {promos.map((promo) => (
          <button
            key={promo.id}
            type="button"
            onClick={() => open(promo)}
            className="card group w-72 shrink-0 cursor-pointer snap-start overflow-hidden p-0 text-left transition hover:-translate-y-0.5 hover:border-brand"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- imágenes del bucket de Supabase */}
            <img src={mediaUrl(promo.image_path) ?? ""} alt="" className="aspect-[16/9] w-full object-cover" loading="lazy" />
            <div className="flex flex-col gap-1 p-3">
              <p className="line-clamp-1 font-bold">{promo.title}</p>
              {promo.body && <p className="line-clamp-2 text-sm text-muted">{promo.body}</p>}
              <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-muted">
                <MapPin className="size-3" /> {promo.pro_name} · {km(promo.distance_km)}
              </p>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
