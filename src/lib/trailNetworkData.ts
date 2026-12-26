// Téléchargement du réseau de sentiers d'une zone : itinéraires officiels
// GR/PR (BD TOPO et relations OSM), chemins OSM et routes/sentiers BD TOPO.
import type { GeoBounds } from "@/core/geoLines";
import {
  buildOsmHikingRoutesQuery,
  parseOsmHikingRoutes,
} from "@/core/osmHikingRoutes";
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

async function fetchOsmHikingRelations(bounds: GeoBounds): Promise<TrailWay[]> {
  const query = buildOsmHikingRoutesQuery(bounds);
  let lastError: unknown = null;
  let answered = false;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const payload = await fetchJson(
        `${endpoint}?data=${encodeURIComponent(query)}`,
        30_000
      );
      answered = true;
      const ways = parseOsmHikingRoutes(payload, 20);
      if (ways.length > 0) return ways;
    } catch (err) {
      lastError = err;
    }
  }
  if (answered) return [];
  throw lastError instanceof Error
    ? lastError
    : new Error("Overpass indisponible");
}

/**
 * Réseau complet autour d'une zone : itinéraires officiels (BD TOPO et
 * relations OSM), chemins OSM et routes/sentiers BD TOPO sont tentés en
 * parallèle. Les sources se complètent : la BD TOPO peut montrer un sentier
 * absent d'OSM, et les relations OSM nommées enrichissent les parcours connus.
 * L'une des sources suffit si les autres échouent.
 */
export async function fetchTrailNetwork(
  bounds: GeoBounds
): Promise<TrailWay[]> {
  const [osmResult, officialResult, roadsResult, osmRoutesResult] =
    await Promise.allSettled([
      Promise.resolve().then(() => fetchOsmNetwork(bounds)),
      Promise.resolve()
        .then(() => fetchHikingAround(bounds))
        .then(officialTrailWays),
      Promise.resolve()
        .then(() => fetchRoadsAround(bounds))
        .then(roadsToTrailWays),
      Promise.resolve().then(() => fetchOsmHikingRelations(bounds)),
    ]);
  const ways: TrailWay[] = [];
  if (officialResult.status === "fulfilled") ways.push(...officialResult.value);
  if (osmRoutesResult.status === "fulfilled") {
    ways.push(...osmRoutesResult.value);
  }
  if (osmResult.status === "fulfilled") ways.push(...osmResult.value);
  if (roadsResult.status === "fulfilled") ways.push(...roadsResult.value);
  if (ways.length === 0) {
    const firstError = [
      osmResult,
      officialResult,
      roadsResult,
      osmRoutesResult,
    ].find((result) => result.status === "rejected");
    if (firstError && firstError.status === "rejected") {
      const reason: unknown = firstError.reason;
      if (reason instanceof Error) throw reason;
    }
    throw new Error("Aucun sentier trouvé dans cette zone.");
  }
  return ways;
}
