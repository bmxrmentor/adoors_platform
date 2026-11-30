/**
 * Nominatim (OpenStreetMap) desde el navegador. Política de uso: máximo 1 petición por segundo.
 * Solo viaja el texto de la dirección buscada o las coordenadas tocadas: nunca datos del cliente.
 */
const BASE = 'https://nominatim.openstreetmap.org';
export const MIN_GAP_MS = 1000;

export interface Suggestion { label: string; lat: number; lon: number }

let last = 0;
/** Espera lo necesario para que dos peticiones queden separadas al menos `MIN_GAP_MS`. */
export const waitTurn = async (now: () => number = Date.now, sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))) => {
  const t = now();
  const startAt = Math.max(t, last + MIN_GAP_MS);
  last = startAt;
  if (startAt > t) await sleep(startAt - t);
};
export const resetTurn = () => { last = 0; };

export const coordsLabel = (lat: number, lon: number) => `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
/** Enlace de Google Maps cuando la dirección viene del GPS. */
export const mapsLink = (lat: number, lon: number) => `https://maps.google.com/?q=${lat},${lon}`;

export async function searchAddress(text: string, signal?: AbortSignal): Promise<Suggestion[]> {
  await waitTurn();
  if (signal?.aborted) return [];
  const url = `${BASE}/search?format=json&limit=5&countrycodes=mx&accept-language=es&q=${encodeURIComponent(text)}`;
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`Nominatim ${res.status}`);
  const rows = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
  return rows.map((r) => ({ label: r.display_name, lat: Number(r.lat), lon: Number(r.lon) })).filter((s) => Number.isFinite(s.lat) && Number.isFinite(s.lon));
}

/** Dirección de un punto del mapa; si falla devuelve las coordenadas (el mapa es ayuda, no requisito). */
export async function reverseAddress(lat: number, lon: number): Promise<string> {
  try {
    await waitTurn();
    const res = await fetch(`${BASE}/reverse?format=json&accept-language=es&lat=${lat}&lon=${lon}`);
    if (!res.ok) throw new Error();
    const body = (await res.json()) as { display_name?: string };
    return body.display_name ?? coordsLabel(lat, lon);
  } catch {
    return coordsLabel(lat, lon);
  }
}
