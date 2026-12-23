import * as Location from "expo-location";

import { t } from "./i18n";

export type Place = { label: string; lat: number; lng: number };

/** Centro de México: dónde se abre el mapa si no hay ubicación. */
export const MEXICO: Place = { label: "México", lat: 19.4326, lng: -99.1332 };

/** Posición del teléfono (pide permiso). Lanza un mensaje para el usuario. */
export async function currentPlace(): Promise<Place> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== "granted") throw new Error(t("Permite el acceso a tu ubicación o escribe una dirección."));
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const { latitude: lat, longitude: lng } = position.coords;
  return { label: await placeLabel(lat, lng), lat, lng };
}

/** Calle, colonia y ciudad de unas coordenadas (o "Mi ubicación" si no se puede). */
export async function placeLabel(lat: number, lng: number) {
  try {
    const [address] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (address)
      return (
        [address.street && `${address.street} ${address.streetNumber ?? ""}`.trim(), address.district, address.city].filter(Boolean).join(", ") ||
        t("Mi ubicación")
      );
  } catch {
    // Sin geocodificación inversa bastan las coordenadas.
  }
  return t("Mi ubicación");
}

/** Ciudad de unas coordenadas (para el perfil del profesional). */
export async function cityOf(lat: number, lng: number) {
  try {
    const [address] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    return address?.city ?? address?.subregion ?? "";
  } catch {
    return "";
  }
}

/** Una dirección escrita → coordenadas, con el geocodificador del teléfono. */
export async function geocode(text: string): Promise<Place> {
  const query = text.trim();
  if (query.length < 3) throw new Error(t("Escribe calle, colonia o ciudad."));
  await Location.requestForegroundPermissionsAsync();
  const [result] = await Location.geocodeAsync(/méxico|mexico/i.test(query) ? query : `${query}, México`);
  if (!result) throw new Error(t("No encontramos esa dirección. Prueba con colonia y ciudad."));
  return { label: query, lat: result.latitude, lng: result.longitude };
}

/** Los avisos que empiezan con /profesional son de Akos Pro; los demás de Akos (misma regla que la web). */
export const appFor = (data: { url?: string } | null | undefined) => (/^\/profesional/.test(data?.url ?? "") ? "profesional" : "usuario");

/** Distancia en km entre dos puntos. */
export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = (x: number) => (x * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(h));
}
