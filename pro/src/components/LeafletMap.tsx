"use client";

import type * as Leaflet from "leaflet";
import { useEffect, useRef } from "react";

// Mapas con Leaflet + OpenStreetMap (sin llaves). Leaflet usa window, así que se carga solo en el navegador.

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  featured?: boolean;
  /** Ubicación aproximada: se dibuja un círculo de ~1 km en vez de un pin. */
  approx?: boolean;
};

type LeafletModule = typeof Leaflet;
let loading: Promise<LeafletModule> | undefined;
const loadLeaflet = () => (loading ??= import("leaflet").then((module) => (module.default ?? module) as LeafletModule));

const TILES = "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

function pin(L: LeafletModule, featured?: boolean, selected?: boolean) {
  return L.divIcon({
    className: `akos-pin${featured ? " featured" : ""}${selected ? " selected" : ""}`,
    html: "<span><i></i></span>",
    iconSize: featured ? [36, 36] : [30, 30],
    iconAnchor: featured ? [18, 40] : [15, 34],
  });
}

const escape = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Mapa con marcadores de profesionales y, si se da, la ubicación del usuario y el radio de búsqueda. */
export function ResultsMap({
  markers,
  center,
  me,
  radiusKm,
  selectedId,
  onSelect,
  className = "h-full w-full",
}: {
  markers: MapMarker[];
  center: { lat: number; lng: number };
  me?: { lat: number; lng: number } | null;
  radiusKm?: number;
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const onSelectRef = useRef(onSelect);
  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Crea el mapa una vez.
  useEffect(() => {
    let cancelled = false;
    void loadLeaflet().then((L) => {
      if (cancelled || !box.current || map.current) return;
      map.current = L.map(box.current, { zoomControl: true, scrollWheelZoom: true }).setView([center.lat, center.lng], 13);
      L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map.current);
      layer.current = L.layerGroup().addTo(map.current);
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redibuja marcadores y encuadra cuando cambian los resultados.
  const key = markers.map((m) => m.id).join(",");
  useEffect(() => {
    let cancelled = false;
    void loadLeaflet().then((L) => {
      if (cancelled || !map.current || !layer.current) return;
      layer.current.clearLayers();
      const points: Leaflet.LatLngExpression[] = [];
      if (me) {
        L.marker([me.lat, me.lng], { icon: L.divIcon({ className: "akos-me", iconSize: [16, 16] }), interactive: false }).addTo(layer.current);
        if (radiusKm) {
          L.circle([me.lat, me.lng], { radius: radiusKm * 1000, color: "#1d1d1b", weight: 1, fillOpacity: 0.03, interactive: false }).addTo(layer.current);
        }
        points.push([me.lat, me.lng]);
      }
      for (const m of markers) {
        const tooltip = `<strong>${escape(m.label)}</strong>${m.approx ? "<br/><small>Ubicación aproximada</small>" : ""}`;
        if (m.approx) {
          L.circle([m.lat, m.lng], { radius: 700, color: m.featured ? "#d0131a" : "#1d1d1b", weight: 2, fillOpacity: 0.15 })
            .bindTooltip(tooltip)
            .on("click", () => onSelectRef.current?.(m.id))
            .addTo(layer.current);
        }
        L.marker([m.lat, m.lng], { icon: pin(L, m.featured, m.id === selectedId), opacity: m.approx ? 0.75 : 1, zIndexOffset: m.featured ? 500 : 0 })
          .bindTooltip(tooltip, { direction: "top", offset: [0, -30] })
          .on("click", () => onSelectRef.current?.(m.id))
          .addTo(layer.current);
        points.push([m.lat, m.lng]);
      }
      if (points.length > 1) map.current.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
      else map.current.setView(points[0] ?? [center.lat, center.lng], 14);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, me?.lat, me?.lng, radiusKm, selectedId]);

  // Centra en el seleccionado.
  useEffect(() => {
    const m = markers.find((item) => item.id === selectedId);
    if (m && map.current) map.current.panTo([m.lat, m.lng]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return <div ref={box} className={`${className} z-0`} />;
}

/** Mapa pequeño de una ubicación (perfil del profesional). */
export function SpotMap({ lat, lng, approx, className = "h-56 w-full rounded-2xl" }: { lat: number; lng: number; approx?: boolean; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let map: Leaflet.Map | null = null;
    let cancelled = false;
    void loadLeaflet().then((L) => {
      if (cancelled || !box.current) return;
      map = L.map(box.current, { scrollWheelZoom: false }).setView([lat, lng], approx ? 13 : 15);
      L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
      if (approx) L.circle([lat, lng], { radius: 900, color: "#d0131a", weight: 2, fillOpacity: 0.15 }).addTo(map);
      else L.marker([lat, lng], { icon: pin(L, true) }).addTo(map);
    });
    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [lat, lng, approx]);
  return <div ref={box} className={`${className} z-0 overflow-hidden`} />;
}

/** Mapa para elegir un punto: clic o arrastrar el pin. */
export function PickMap({
  value,
  onChange,
  className = "h-64 w-full rounded-2xl",
}: {
  value: { lat: number; lng: number } | null;
  onChange: (point: { lat: number; lng: number }) => void;
  className?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const marker = useRef<Leaflet.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    let cancelled = false;
    void loadLeaflet().then((L) => {
      if (cancelled || !box.current || map.current) return;
      const start = value ?? { lat: 19.4326, lng: -99.1332 };
      map.current = L.map(box.current).setView([start.lat, start.lng], value ? 16 : 5);
      L.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map.current);
      marker.current = L.marker([start.lat, start.lng], { icon: pin(L, true), draggable: true, opacity: value ? 1 : 0 }).addTo(map.current);
      marker.current.on("dragend", () => {
        const p = marker.current!.getLatLng();
        onChangeRef.current({ lat: p.lat, lng: p.lng });
      });
      map.current.on("click", (event: Leaflet.LeafletMouseEvent) => {
        marker.current?.setLatLng(event.latlng).setOpacity(1);
        onChangeRef.current({ lat: event.latlng.lat, lng: event.latlng.lng });
      });
    });
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cuando el valor cambia desde fuera (búsqueda de dirección), mueve el pin.
  useEffect(() => {
    if (!value || !map.current || !marker.current) return;
    const current = marker.current.getLatLng();
    if (Math.abs(current.lat - value.lat) < 1e-7 && Math.abs(current.lng - value.lng) < 1e-7 && marker.current.options.opacity === 1) return;
    marker.current.setLatLng([value.lat, value.lng]).setOpacity(1);
    map.current.setView([value.lat, value.lng], Math.max(map.current.getZoom(), 15));
  }, [value]);

  return <div ref={box} className={`${className} z-0 overflow-hidden`} />;
}
