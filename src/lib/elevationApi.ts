// Altitudes du tracé via Open-Meteo (gratuit, sans clé), par lots de 100
// points et avec un cache mémoire pour éviter les appels redondants.
import type { LatLon } from "@/core/geoLines";

const API_URL = "https://api.open-meteo.com/v1/elevation";
const BATCH_SIZE = 100;
const CACHE_LIMIT = 5000;
const TIMEOUT_MS = 15_000;

const cache = new Map<string, number>();

/** Vide le cache (tests, changement de massif). */
export function clearElevationCache(): void {
  cache.clear();
}

export function elevationKey(point: LatLon): string {
  return `${point.lat.toFixed(4)},${point.lon.toFixed(4)}`;
}

/** URL Open-Meteo pour un lot d'au plus 100 points. */
export function buildElevationUrl(points: LatLon[]): string {
  const latitude = points.map((p) => p.lat.toFixed(4)).join(",");
  const longitude = points.map((p) => p.lon.toFixed(4)).join(",");
  return `${API_URL}?latitude=${latitude}&longitude=${longitude}`;
}

function parseElevations(payload: unknown, expected: number): Array<number | null> {
  if (typeof payload !== "object" || payload === null) {
    throw new Error("Réponse d'altitude invalide.");
  }
  const values = (payload as Record<string, unknown>).elevation;
  if (!Array.isArray(values) || values.length !== expected) {
    throw new Error("Réponse d'altitude incomplète.");
  }
  return values.map((value) =>
    typeof value === "number" && Number.isFinite(value) ? value : null
  );
}

async function requestChunk(points: LatLon[]): Promise<Array<number | null>> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(buildElevationUrl(points), { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Open-Meteo altitude HTTP ${res.status}`);
    const payload: unknown = await res.json();
    return parseElevations(payload, points.length);
  } finally {
    clearTimeout(timer);
  }
}

function remember(key: string, value: number): void {
  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

/**
 * Altitudes (m) dans le même ordre que `points`. Les points déjà en cache ne
 * sont pas redemandés ; une erreur réseau fait échouer l'appel pour ne pas
 * afficher un dénivelé partiel trompeur.
 */
export async function fetchElevations(
  points: LatLon[]
): Promise<Array<number | null>> {
  const result: Array<number | null> = points.map(
    (p) => cache.get(elevationKey(p)) ?? null
  );
  const missing: Array<{
    key: string;
    point: LatLon;
    indexes: number[];
  }> = [];
  const byKey = new Map<string, (typeof missing)[number]>();

  points.forEach((point, index) => {
    const key = elevationKey(point);
    if (result[index] !== null) return;
    const entry = byKey.get(key);
    if (entry) entry.indexes.push(index);
    else {
      const created = { key, point, indexes: [index] };
      byKey.set(key, created);
      missing.push(created);
    }
  });

  for (let start = 0; start < missing.length; start += BATCH_SIZE) {
    const chunk = missing.slice(start, start + BATCH_SIZE);
    const values = await requestChunk(chunk.map((entry) => entry.point));
    chunk.forEach((entry, i) => {
      const value = values[i];
      if (value === null) return;
      remember(entry.key, value);
      for (const index of entry.indexes) result[index] = value;
    });
  }

  return result;
}
