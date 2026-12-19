// Téléchargement du réseau de sentiers d'une zone : itinéraires officiels
// GR/PR (BD TOPO IGN) + chemins OSM (Overpass, avec accès et fréquentation).
import type { GeoBounds } from "@/core/geoLines";
import {
  buildTrailNetworkQuery,
  officialTrailWays,
  parseOsmTrailWays,
  roadsToTrailWays,
  type TrailWay,
} from "@/core/trailNetwork";
import { fetchHikingAround, fetchRoadsAround } from "@/lib/trailData";

const OVERPASS_ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchOsmNetwork(bounds: GeoBounds): Promise<TrailWay[]> {
  const query = buildTrailNetworkQuery(bounds);
  let lastError: unknown = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const payload = await fetchJson(
        `${endpoint}?data=${encodeURIComponent(query)}`,
        25_000
      );
      const ways = parseOsmTrailWays(payload, 12);
      if (ways.length > 0) return ways;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Overpass indisponible");
}

/** OSM d'abord ; si Overpass échoue, routes et sentiers BD TOPO en secours. */
async function fetchOsmWithFallback(bounds: GeoBounds): Promise<TrailWay[]> {
  try {
    return await fetchOsmNetwork(bounds);
  } catch (osmError) {
    try {
      const roads = await fetchRoadsAround(bounds);
      const ways = roadsToTrailWays(roads);
      if (ways.length > 0) return ways;
    } catch {
      // on conserve l'erreur Overpass d'origine
    }
    throw osmError;
  }
}

/**
 * Réseau complet autour d'une zone : les deux sources sont tentées en
 * parallèle ; l'une suffit si l'autre échoue. Les itinéraires officiels sont
 * prioritaires dans le routage.
 */
export async function fetchTrailNetwork(
  bounds: GeoBounds
): Promise<TrailWay[]> {
  const [osmResult, officialResult] = await Promise.allSettled([
    fetchOsmWithFallback(bounds),
    fetchHikingAround(bounds).then(officialTrailWays),
  ]);
  const ways: TrailWay[] = [];
  if (officialResult.status === "fulfilled") ways.push(...officialResult.value);
  if (osmResult.status === "fulfilled") ways.push(...osmResult.value);
  if (ways.length === 0) {
    const err =
      osmResult.status === "rejected"
        ? osmResult.reason
        : officialResult.status === "rejected"
        ? officialResult.reason
        : null;
    throw err instanceof Error
      ? err
      : new Error("Aucun sentier trouvé dans cette zone.");
  }
  return ways;
}
