// Téléchargement réseau des routes/sentiers (point de repli) et des
// itinéraires de randonnée (calque GR/PR de la carte).
import {
  boundsAroundPoints,
  splitBounds,
  type GeoBounds,
  type LatLon,
} from "@/core/geoLines";
import {
  buildHikingWfsUrl,
  parseHikingRoutes,
  type HikingLine,
} from "@/core/hikingRoutes";
import {
  buildOverpassQuery,
  buildRoadsWfsUrl,
  countRoads,
  parseOverpassRoads,
  parseRoadsWfs,
  type RoadWay,
} from "@/core/roads";
import { saveRoadsCache } from "@/lib/trackStore";

async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    // JSON.parse rejette aussi les pages d'erreur XML renvoyées en 200.
    return (await res.json()) as unknown;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRoadsWfs(bounds: GeoBounds): Promise<RoadWay[]> {
  const payload = await fetchJson(buildRoadsWfsUrl(bounds), 30_000);
  return parseRoadsWfs(payload, 20);
}

const OVERPASS_ENDPOINTS = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

async function fetchRoadsOverpass(bounds: GeoBounds): Promise<RoadWay[]> {
  const query = buildOverpassQuery(bounds);
  let lastError: unknown = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const payload = await fetchJson(
        `${endpoint}?data=${encodeURIComponent(query)}`,
        20_000
      );
      const ways = parseOverpassRoads(payload, 20);
      if (ways.length > 0) return ways;
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Overpass indisponible");
}

/**
 * Routes et sentiers autour d'un rectangle : BD TOPO IGN (WFS, France)
 * d'abord, Overpass/OSM en secours.
 */
export async function fetchRoadsAround(bounds: GeoBounds): Promise<RoadWay[]> {
  try {
    const ways = await fetchRoadsWfs(bounds);
    if (ways.length > 0) return ways;
  } catch (err) {
    console.warn("BD TOPO routes indisponible :", err);
  }
  return fetchRoadsOverpass(bounds);
}

export interface PreparedRoads {
  roads: number;
  paths: number;
  fetchedAt: number;
}

/** Télécharge et met en cache les routes autour de points (trace ou position). */
export async function prepareRoads(
  points: LatLon[],
  bufferKm = 3
): Promise<PreparedRoads> {
  const bounds = boundsAroundPoints(points, bufferKm);
  if (!bounds) throw new Error("Aucun point pour préparer le repli.");
  const ways = await fetchRoadsAround(bounds);
  if (ways.length === 0) {
    throw new Error("Aucune route ou sentier trouvé autour de la trace.");
  }
  const fetchedAt = Date.now();
  await saveRoadsCache({ id: "current", bounds, ways, fetchedAt });
  const counts = countRoads(ways);
  return { roads: counts.roads, paths: counts.paths, fetchedAt };
}

/**
 * Sentiers de randonnée pédestre (BD TOPO) dans un rectangle. Le rectangle
 * est découpé en tuiles (0,12°, 12 max) pour garder des réponses légères.
 */
export async function fetchHikingAround(
  bounds: GeoBounds
): Promise<HikingLine[]> {
  const cells = splitBounds(bounds, 0.12, 12);
  const byId = new Map<string, HikingLine>();
  let lastError: unknown = null;
  for (const cell of cells) {
    try {
      const payload = await fetchJson(buildHikingWfsUrl(cell, 800), 35_000);
      for (const line of parseHikingRoutes(payload, 25)) {
        byId.set(line.id, line);
      }
    } catch (err) {
      lastError = err;
      console.warn("Tuile GR/PR indisponible :", err);
    }
  }
  if (byId.size === 0 && lastError) {
    throw lastError instanceof Error
      ? lastError
      : new Error("Sentiers GR/PR indisponibles");
  }
  return [...byId.values()];
}
