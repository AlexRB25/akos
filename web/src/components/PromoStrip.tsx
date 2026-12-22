"use client";

import { MapPin, Megaphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { km } from "@/lib/format";
import { mediaUrl, supabase } from "@/lib/supabase";
import type { CarouselItem, NearbyPromo } from "@/lib/types";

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
const KIND: Record<CarouselItem["kind"], string> = { oferta: "Oferta", descuento: "Descuento", noticia: "Noticia", anuncio: "Anuncio" };

/** Carrusel de un punto (espacios del administrador en esa zona + promociones cercanas); sin el SQL del carrusel, solo promociones. */
async function loadItems(point: Point | null): Promise<CarouselItem[]> {
  const db = supabase();
  const { data, error } = await db.rpc("carousel", { p_lat: point?.lat ?? null, p_lng: point?.lng ?? null, p_limit: 10 });
  if (!error) return (data ?? []) as CarouselItem[];
  if (!point) return [];
  const promos = await db.rpc("nearby_promos", { p_lat: point.lat, p_lng: point.lng, p_limit: 8 });
  return ((promos.data ?? []) as NearbyPromo[]).map((p) => ({ ...p, source: "promo", kind: "oferta", url: "" }));
}

/**
 * Ofertas, descuentos y noticias de la zona del usuario, y promociones de profesionales cercanos
 * (cada una llega hasta el radio que eligió su profesional). Sin `near` busca la ubicación por su cuenta.
 */
export function PromoStrip({ near, className = "" }: { near?: Point | null; className?: string }) {
  const router = useRouter();
  const [items, setItems] = useState<CarouselItem[]>([]);
  const lat = near?.lat;
  const lng = near?.lng;

  useEffect(() => {
    let alive = true;
    void (async () => {
      const point = lat !== undefined && lng !== undefined ? { lat, lng } : await quietLocation();
      const rows = await loadItems(point);
      if (alive) setItems(rows);
    })();
    return () => {
      alive = false;
    };
  }, [lat, lng]);

  if (items.length === 0) return null;

  const open = (item: CarouselItem) => {
    void supabase().rpc(item.source === "banner" ? "banner_click" : "promo_click", { p_id: item.id });
    if (item.pro_id) router.push(`/p/${item.pro_id}`);
    else if (item.url) window.open(item.url, "_blank", "noopener");
  };

  return (
    <section className={className}>
      <h2 className="flex items-center gap-2 text-lg font-extrabold">
        <Megaphone className="size-5 text-brand" /> Ofertas y novedades cerca de ti
      </h2>
      <div className="mt-3 flex snap-x gap-3 overflow-x-auto pb-2">
        {items.map((item) => (
          <button
            key={`${item.source}-${item.id}`}
            type="button"
            onClick={() => open(item)}
            className="card group w-80 shrink-0 cursor-pointer snap-start overflow-hidden p-0 text-left transition hover:-translate-y-0.5 hover:border-brand"
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- imágenes del bucket de Supabase */}
            <img src={mediaUrl(item.image_path) ?? ""} alt="" className="aspect-[2/1] w-full object-cover" loading="lazy" />
            <div className="flex flex-col gap-1 p-3">
              <p className="text-[11px] font-bold text-brand uppercase">{KIND[item.kind]}</p>
              <p className="line-clamp-1 font-bold">{item.title}</p>
              {item.body && <p className="line-clamp-2 text-sm text-muted">{item.body}</p>}
              {item.pro_name && (
                <p className="mt-1 flex items-center gap-1 text-xs font-semibold text-muted">
                  <MapPin className="size-3" /> {item.pro_name}
                  {item.distance_km != null && item.source === "promo" && ` · ${km(item.distance_km)}`}
                </p>
              )}
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}
