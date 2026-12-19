import { fail } from "@/lib/server";

/**
 * Dirección o ciudad → coordenadas con Nominatim de OpenStreetMap (gratis, sin llave): ?q=Av. Reforma 222, CDMX.
 * Al revés (coordenadas → dirección): ?lat=19.24&lng=-103.72.
 * Su política pide un User-Agent que identifique al sitio y máximo una petición por segundo; con mucho tráfico conviene
 * un geocodificador de pago.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  // Ubicación aproximada por IP (ciudad) que Vercel pone en cada petición; sirve para las promociones cercanas.
  if (params.has("ip")) {
    const ipLat = Number(request.headers.get("x-vercel-ip-latitude"));
    const ipLng = Number(request.headers.get("x-vercel-ip-longitude"));
    const ok = request.headers.has("x-vercel-ip-latitude") && Number.isFinite(ipLat) && Number.isFinite(ipLng);
    return Response.json(ok ? { lat: ipLat, lng: ipLng, city: decodeURIComponent(request.headers.get("x-vercel-ip-city") ?? "") } : {}, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const headers = { "User-Agent": `Akos/1.0 (${process.env.SITE_URL ?? "localhost"})` };
  const lat = Number(params.get("lat"));
  const lng = Number(params.get("lng"));
  if (params.has("lat") && params.has("lng")) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return fail(400, "Coordenadas no válidas.");
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=17&accept-language=es&lat=${lat}&lon=${lng}`;
    const response = await fetch(url, { headers, next: { revalidate: 86400 } });
    if (!response.ok) return fail(502, "No se pudo leer la dirección.");
    const row = (await response.json()) as { display_name?: string; address?: Record<string, string> };
    const a = row.address ?? {};
    return Response.json({
      label: row.display_name ?? "",
      city: a.city || a.town || a.village || a.municipality || a.county || "",
    });
  }
  const q = params.get("q")?.trim() ?? "";
  if (q.length < 3 || q.length > 200) return fail(400, "Escribe una dirección o ciudad.");
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=mx&accept-language=es&q=${encodeURIComponent(q)}`;
  const response = await fetch(url, { headers, next: { revalidate: 86400 } });
  if (!response.ok) return fail(502, "No se pudo buscar la dirección. Intenta de nuevo.");
  const rows = (await response.json()) as { display_name: string; lat: string; lon: string; address?: Record<string, string> }[];
  return Response.json({
    results: rows.map((row) => ({
      label: row.display_name,
      lat: Number(row.lat),
      lng: Number(row.lon),
      city: row.address?.city || row.address?.town || row.address?.village || row.address?.municipality || "",
    })),
  });
}
