// Point de repli : direction et distance vers la route la plus proche ou le
// point bas de la trace. Fonctions pures, sans réseau ni React.
import type { LatLon } from "@/core/geoLines";
import type { RoadKind, RoadWay } from "@/core/roads";
import type { TrackPoint } from "@/utils/gpxParser";
import { distanceMeters, projectOnSegment } from "@/utils/navigation";

export type FallbackKind = RoadKind | "track" | "low";

export interface FallbackTarget {
  kind: FallbackKind;
  lat: number;
  lon: number;
  distanceM: number;
  bearingDeg: number; // 0 = nord, 90 = est
  ele?: number;
  name?: string;
}

const CARDINALS = [
  "nord",
  "nord-est",
  "est",
  "sud-est",
  "sud",
  "sud-ouest",
  "ouest",
  "nord-ouest",
];

/** Cap initial (en degrés, 0 = nord, sens horaire) du point `from` vers `to`. */
export function bearingDegrees(from: LatLon, to: LatLon): number {
  if (from.lat === to.lat && from.lon === to.lon) return 0;
  const rad = Math.PI / 180;
  const f1 = from.lat * rad;
  const f2 = to.lat * rad;
  const dl = (to.lon - from.lon) * rad;
  const y = Math.sin(dl) * Math.cos(f2);
  const x =
    Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return ((Math.atan2(y, x) / rad) + 360) % 360;
}

/** Direction cardinale française à 8 secteurs : « nord », « sud-est »... */
export function cardinalDirection(deg: number): string {
  const normalized = ((deg % 360) + 360) % 360;
  return CARDINALS[Math.round(normalized / 45) % 8];
}

function targetFrom(
  position: LatLon,
  kind: FallbackKind,
  point: LatLon,
  extra: { ele?: number; name?: string } = {}
): FallbackTarget {
  return {
    kind,
    lat: point.lat,
    lon: point.lon,
    distanceM: distanceMeters(position, point),
    bearingDeg: bearingDegrees(position, point),
    ele: extra.ele,
    name: extra.name,
  };
}

/**
 * Point le plus proche sur des routes/sentiers (distance aux segments).
 * `kind` permet de chercher seulement une route carrossable ou un sentier.
 */
export function findNearestWay(
  position: LatLon,
  ways: RoadWay[],
  kind?: RoadKind
): FallbackTarget | null {
  let best: { way: RoadWay; distM: number; lat: number; lon: number } | null =
    null;
  for (const way of ways) {
    if (kind && way.kind !== kind) continue;
    if (way.points.length < 2) continue;
    for (let i = 0; i < way.points.length - 1; i++) {
      const a = way.points[i];
      const b = way.points[i + 1];
      const { distM, ratio } = projectOnSegment(position, a, b);
      if (!best || distM < best.distM) {
        best = {
          way,
          distM,
          lat: a.lat + ratio * (b.lat - a.lat),
          lon: a.lon + ratio * (b.lon - a.lon),
        };
      }
    }
  }
  if (!best) return null;
  return {
    kind: best.way.kind,
    lat: best.lat,
    lon: best.lon,
    distanceM: best.distM,
    bearingDeg: bearingDegrees(position, { lat: best.lat, lon: best.lon }),
    name: best.way.name,
  };
}

/** Point le plus proche de la trace (projection sur les segments). */
export function findNearestPointOnTrack(
  position: LatLon,
  track: LatLon[]
): FallbackTarget | null {
  if (track.length === 0) return null;
  if (track.length === 1) return targetFrom(position, "track", track[0]);
  let best = { distM: Infinity, lat: 0, lon: 0 };
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    const { distM, ratio } = projectOnSegment(position, a, b);
    if (distM < best.distM) {
      best = {
        distM,
        lat: a.lat + ratio * (b.lat - a.lat),
        lon: a.lon + ratio * (b.lon - a.lon),
      };
    }
  }
  return targetFrom(position, "track", { lat: best.lat, lon: best.lon });
}

/**
 * Point le plus bas (altitude minimale) parmi les points qui ont une altitude.
 * À altitude égale, le plus proche de la position actuelle gagne.
 */
export function findLowestPoint(
  position: LatLon,
  track: TrackPoint[]
): FallbackTarget | null {
  let best: TrackPoint | null = null;
  let bestDist = Infinity;
  for (const point of track) {
    if (typeof point.ele !== "number" || !Number.isFinite(point.ele)) continue;
    if (!best) {
      best = point;
      bestDist = distanceMeters(position, point);
      continue;
    }
    const bestEle = best.ele as number;
    if (point.ele < bestEle) {
      best = point;
      bestDist = distanceMeters(position, point);
    } else if (point.ele === bestEle) {
      const d = distanceMeters(position, point);
      if (d < bestDist) {
        best = point;
        bestDist = d;
      }
    }
  }
  if (!best) return null;
  return targetFrom(position, "low", best, {
    ele: best.ele,
    name: "Point bas",
  });
}

/** Libellé français d'un type de repli. */
export function fallbackKindLabel(kind: FallbackKind): string {
  if (kind === "road") return "Route";
  if (kind === "path") return "Sentier";
  if (kind === "track") return "Trace";
  return "Point bas";
}

/**
 * Toutes les issues de repli disponibles depuis une position : meilleure
 * route, meilleur sentier, point de trace le plus proche et point bas,
 * classées par distance croissante.
 */
export function buildFallbackTargets(
  position: LatLon,
  ways: RoadWay[],
  track: TrackPoint[]
): FallbackTarget[] {
  const targets: FallbackTarget[] = [];
  const road = findNearestWay(position, ways, "road");
  if (road) targets.push(road);
  const path = findNearestWay(position, ways, "path");
  if (path) targets.push(path);
  const onTrack = findNearestPointOnTrack(position, track);
  if (onTrack) targets.push(onTrack);
  const low = findLowestPoint(position, track);
  if (low) targets.push(low);
  return targets.sort((a, b) => a.distanceM - b.distanceM);
}
