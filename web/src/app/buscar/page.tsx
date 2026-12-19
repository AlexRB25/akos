"use client";

import { List, Map as MapIcon, SlidersHorizontal, X } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { ResultsMap } from "@/components/LeafletMap";
import { currentPosition, LocationPicker, type Place } from "@/components/LocationPicker";
import { ProListItem } from "@/components/ProListItem";
import { PromoStrip } from "@/components/PromoStrip";
import { SiteHeader } from "@/components/SiteHeader";
import { Empty, Spinner } from "@/components/ui";
import { categoryById, childrenOf, topCategories, useCategories } from "@/lib/catalog";
import { MODE_LABEL } from "@/lib/format";
import { dbError, supabase } from "@/lib/supabase";
import type { Mode, SearchResult } from "@/lib/types";

const RADII = [2, 5, 10, 25, 50, 100];
const MEXICO = { lat: 23.6345, lng: -102.5528 };

function Search() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const categories = useCategories();

  const q = params.get("q") ?? "";
  const cat = params.get("cat") ?? "";
  const radius = Number(params.get("radio") ?? 25);
  const mode = (params.get("modo") ?? "") as Mode | "";
  const minRating = params.get("min") ?? "";
  const sort = params.get("orden") ?? "relevancia";
  const lat = params.get("lat") ? Number(params.get("lat")) : null;
  const lng = params.get("lng") ? Number(params.get("lng")) : null;
  const placeLabel = params.get("lugar") ?? "";
  const located = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);

  const [text, setText] = useState(q);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [error, setError] = useState("");
  const [approx, setApprox] = useState<Set<string>>(new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<"lista" | "mapa">("lista");
  const [showFilters, setShowFilters] = useState(false);

  const update = useCallback(
    (changes: Record<string, string | number | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [key, value] of Object.entries(changes)) {
        if (value === null || value === "") next.delete(key);
        else next.set(key, String(value));
      }
      router.replace(`${path}?${next}`, { scroll: false });
    },
    [params, path, router],
  );

  const setPlace = useCallback(
    (place: Place) => update({ lat: place.lat.toFixed(5), lng: place.lng.toFixed(5), lugar: place.label, cerca: null }),
    [update],
  );

  // "Cerca de mí" desde la portada: pide la ubicación una vez.
  useEffect(() => {
    if (params.get("cerca") !== "1" || located) return;
    currentPosition()
      .then(setPlace)
      .catch((caught: Error) => {
        setError(caught.message);
        update({ cerca: null });
      });
  }, [params, located, setPlace, update]);

  useEffect(() => {
    let cancelled = false;
    supabase()
      .rpc("search_pros", {
        p_lat: located ? lat : null,
        p_lng: located ? lng : null,
        p_radius_km: radius,
        p_query: q || null,
        p_category: cat || null,
        p_mode: mode || null,
        p_min_rating: minRating ? Number(minRating) : null,
        p_sort: sort,
        p_limit: 150,
      })
      .then(async ({ data, error }) => {
        if (cancelled) return;
        if (error) setError(dbError(error));
        else setError("");
        const rows = (data ?? []) as SearchResult[];
        // Quién oculta su ubicación exacta: en el mapa sale como un círculo.
        const hidden = new Set<string>();
        if (rows.length) {
          const { data: cards } = await supabase().from("pro_cards").select("id").eq("show_exact_location", false).in("id", rows.map((r) => r.id));
          for (const card of cards ?? []) hidden.add(card.id as string);
        }
        if (!cancelled) {
          setApprox(hidden);
          setResults(rows);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [q, cat, radius, mode, minRating, sort, lat, lng, located]);

  const current = categoryById(categories, cat);
  const parentId = current?.parent_id ?? current?.id ?? "";
  const subs = childrenOf(categories, parentId);

  const markers = useMemo(
    () => (results ?? []).map((r) => ({ id: r.id, lat: r.lat, lng: r.lng, label: r.name, featured: r.featured, approx: approx.has(r.id) })),
    [results, approx],
  );
  const center = located ? { lat: lat!, lng: lng! } : results?.[0] ? { lat: results[0].lat, lng: results[0].lng } : MEXICO;

  const select = (id: string) => {
    setSelected(id);
    document.getElementById(`pro-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const activeFilters = [cat, mode, minRating, sort !== "relevancia" ? sort : ""].filter(Boolean).length;

  const filters = (
    <div className="flex flex-col gap-4">
      <label className="label">
        Categoría
        <select className="input" value={parentId} onChange={(event) => update({ cat: event.target.value || null })}>
          <option value="">Todas</option>
          {topCategories(categories).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      {subs.length > 0 && (
        <div className="label">
          Especialidad
          <div className="flex flex-wrap gap-1.5">
            <button type="button" className={`chip py-1 ${cat === parentId ? "chip-on" : ""}`} onClick={() => update({ cat: parentId })}>
              Todas
            </button>
            {subs.map((s) => (
              <button key={s.id} type="button" className={`chip py-1 ${cat === s.id ? "chip-on" : ""}`} onClick={() => update({ cat: s.id })}>
                {s.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="label">
        Dónde te atiende
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className={`chip py-1 ${!mode ? "chip-on" : ""}`} onClick={() => update({ modo: null })}>
            Cualquiera
          </button>
          {(Object.keys(MODE_LABEL) as Mode[]).map((m) => (
            <button key={m} type="button" className={`chip py-1 ${mode === m ? "chip-on" : ""}`} onClick={() => update({ modo: m })}>
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>
      </div>
      <label className="label">
        Distancia máxima {located ? "" : "(elige tu ubicación)"}
        <select className="input" value={radius} disabled={!located} onChange={(event) => update({ radio: event.target.value })}>
          {RADII.map((r) => (
            <option key={r} value={r}>
              {r} km
            </option>
          ))}
        </select>
      </label>
      <label className="label">
        Calificación mínima
        <select className="input" value={minRating} onChange={(event) => update({ min: event.target.value || null })}>
          <option value="">Cualquiera</option>
          <option value="3">3 ★ o más</option>
          <option value="4">4 ★ o más</option>
          <option value="4.5">4.5 ★ o más</option>
        </select>
      </label>
      <label className="label">
        Ordenar por
        <select className="input" value={sort} onChange={(event) => update({ orden: event.target.value === "relevancia" ? null : event.target.value })}>
          <option value="relevancia">Recomendados</option>
          <option value="distancia" disabled={!located}>
            Más cercanos
          </option>
          <option value="calificacion">Mejor calificados</option>
        </select>
      </label>
      {activeFilters > 0 && (
        <button type="button" className="btn btn-sm" onClick={() => update({ cat: null, modo: null, min: null, orden: null })}>
          Quitar filtros
        </button>
      )}
    </div>
  );

  return (
    <div className="flex h-[calc(100dvh-61px)] flex-col">
      <div className="border-b border-line bg-panel">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 py-3 lg:flex-row lg:items-start">
          <form
            className="flex flex-1 gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              update({ q: text.trim() || null });
            }}
          >
            <input className="input" placeholder="Nombre, servicio o especialidad" value={text} onChange={(event) => setText(event.target.value)} />
            <button className="btn btn-primary">Buscar</button>
          </form>
          <div className="lg:w-[440px]">
            <LocationPicker value={located ? { label: placeLabel || "Ubicación elegida", lat: lat!, lng: lng! } : null} onChange={setPlace} placeholder="Tu colonia o ciudad" />
          </div>
          <div className="flex gap-2 lg:hidden">
            <button type="button" className="btn btn-sm flex-1" onClick={() => setShowFilters(true)}>
              <SlidersHorizontal className="size-3.5" /> Filtros {activeFilters ? `(${activeFilters})` : ""}
            </button>
            <button type="button" className="btn btn-sm btn-dark flex-1" onClick={() => setView(view === "lista" ? "mapa" : "lista")}>
              {view === "lista" ? <MapIcon className="size-3.5" /> : <List className="size-3.5" />} {view === "lista" ? "Ver mapa" : "Ver lista"}
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto grid min-h-0 w-full max-w-[1400px] flex-1 lg:grid-cols-[240px_minmax(0,460px)_1fr]">
        <aside className="hidden overflow-y-auto border-r border-line p-4 lg:block">{filters}</aside>
        <section className={`min-h-0 overflow-y-auto p-4 ${view === "mapa" ? "hidden lg:block" : ""}`}>
          {error && <p className="error mb-3">{error}</p>}
          <PromoStrip near={located ? { lat: lat!, lng: lng! } : null} className="mb-4" />
          {results === null ? (
            <Spinner label="Buscando profesionales…" />
          ) : results.length === 0 ? (
            <Empty title="No encontramos profesionales con esos filtros">
              Prueba con otra categoría, una distancia mayor o quitando filtros.
            </Empty>
          ) : (
            <>
              <p className="mb-3 text-xs font-semibold text-muted">
                {results.length} {results.length === 1 ? "profesional" : "profesionales"}
                {located ? ` a menos de ${radius} km` : ""}
                {current ? ` · ${current.name}` : ""}
              </p>
              <div className="flex flex-col gap-3">
                {results.map((pro) => (
                  <ProListItem key={pro.id} pro={pro} selected={pro.id === selected} onHover={setSelected} />
                ))}
              </div>
            </>
          )}
        </section>
        <section className={`relative min-h-0 ${view === "lista" ? "hidden lg:block" : ""}`}>
          <ResultsMap
            markers={markers}
            center={center}
            me={located ? { lat: lat!, lng: lng! } : null}
            radiusKm={located ? radius : undefined}
            selectedId={selected}
            onSelect={(id) => {
              select(id);
              if (window.innerWidth < 1024) router.push(`/p/${id}`);
            }}
          />
        </section>
      </div>

      {showFilters && (
        <div className="fixed inset-0 z-[2000] flex items-end bg-black/40 lg:hidden" onClick={() => setShowFilters(false)}>
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-2xl bg-panel p-5" onClick={(event) => event.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2>Filtros</h2>
              <button type="button" className="btn btn-sm" onClick={() => setShowFilters(false)} aria-label="Cerrar">
                <X className="size-4" />
              </button>
            </div>
            {filters}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <>
      <SiteHeader />
      <Suspense fallback={<Spinner />}>
        <Search />
      </Suspense>
    </>
  );
}
