"use client";

import { LocateFixed, MapPin, Search } from "lucide-react";
import { useState } from "react";

export type Place = { label: string; lat: number; lng: number; city?: string };

/** La ubicación actual del navegador. */
export function currentPosition(): Promise<Place> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Tu navegador no comparte la ubicación."));
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ label: "Mi ubicación", lat: position.coords.latitude, lng: position.coords.longitude }),
      () => reject(new Error("No pudimos leer tu ubicación. Permite el acceso o escribe tu colonia o ciudad.")),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  });
}

/** Elegir un lugar: la ubicación del dispositivo, o escribir dirección/ciudad y elegir uno de los resultados. */
export function LocationPicker({ value, onChange, placeholder = "Colonia, calle o ciudad" }: { value: Place | null; onChange: (place: Place) => void; placeholder?: string }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Place[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function search() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/geo?q=${encodeURIComponent(query)}`);
      const json = await response.json();
      if (!response.ok) throw new Error(json.error);
      setResults(json.results);
      if (!json.results.length) setError("No encontramos esa dirección. Prueba con colonia y ciudad.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2">
        <form
          className="relative flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            if (query.trim().length >= 3) void search();
          }}
        >
          <input className="input pr-10" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder} />
          <button type="submit" disabled={busy} className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer text-muted" aria-label="Buscar">
            <Search className="size-4" />
          </button>
        </form>
        <button
          type="button"
          className="btn"
          onClick={async () => {
            setError("");
            try {
              onChange(await currentPosition());
              setResults([]);
            } catch (caught) {
              setError(caught instanceof Error ? caught.message : String(caught));
            }
          }}
        >
          <LocateFixed className="size-4" /> <span className="hidden sm:inline">Mi ubicación</span>
        </button>
      </div>
      {error && <p className="text-xs text-bad">{error}</p>}
      {results.length > 0 && (
        <ul className="overflow-hidden rounded-xl border border-line bg-panel text-sm">
          {results.map((place) => (
            <li key={`${place.lat},${place.lng}`}>
              <button
                type="button"
                className="flex w-full cursor-pointer items-start gap-2 px-3 py-2 text-left hover:bg-paper"
                onClick={() => {
                  onChange(place);
                  setResults([]);
                  setQuery("");
                }}
              >
                <MapPin className="mt-0.5 size-4 shrink-0 text-muted" /> {place.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      {value && (
        <p className="flex items-center gap-1 text-xs text-muted">
          <MapPin className="size-3.5" /> {value.label}
        </p>
      )}
    </div>
  );
}
