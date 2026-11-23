/*
 * Posição no mapa (ROADMAP A3b). Arquivo puro (servidor e navegador).
 * A loja mais perto é calculada no aparelho do cliente: a localização dele não vai para o servidor.
 */
export type LatLng = { lat: number; lng: number };

/**
 * Lê a posição colada do Google Maps: "-21.87324, -51.84391" (também aceita espaço ou ponto e vírgula entre os dois).
 * Vazio → null. Fora do Brasil ou ilegível → "invalid".
 */
export function parseLatLng(raw: string | null | undefined): LatLng | null | "invalid" {
  const s = String(raw ?? "").trim();
  if (!s) return null;
  const m = s.match(/^(-?\d{1,3}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (!m) return "invalid";
  const lat = Number(m[1]);
  const lng = Number(m[2]);
  // Brasil, com folga: latitude de -34 a 6, longitude de -74 a -28
  if (lat < -34 || lat > 6 || lng < -74 || lng > -28) return "invalid";
  return { lat, lng };
}

/** Distância em linha reta, em km (fórmula de Haversine). */
export function distanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** O item mais perto de `from` (ou null se a lista estiver vazia). */
export function nearest<T extends LatLng>(items: T[], from: LatLng): { item: T; km: number } | null {
  let best: { item: T; km: number } | null = null;
  for (const item of items) {
    const km = distanceKm(from, item);
    if (!best || km < best.km) best = { item, km };
  }
  return best;
}
