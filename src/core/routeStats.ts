// Statistiques d'un parcours en cours de tracé : distance et dénivelé estimé
// à partir d'altitudes échantillonnées le long du tracé.
import { addElevation, newElevationTotals } from "@/core/elevation";
import { lineLengthM, type LatLon } from "@/core/geoLines";
import type { RoutePiece } from "@/core/routeRouter";
import { distanceMeters } from "@/utils/navigation";

/** Nombre maximal de points envoyés au service d'altitude. */
export const MAX_ELEVATION_SAMPLES = 100;

export interface RouteStats {
  distanceM: number;
  gainM: number | null;
  lossM: number | null;
  minEleM: number | null;
  maxEleM: number | null;
  knownCount: number;
  sampleCount: number;
}

/** Dénivelé et altitudes échantillonnées d'un parcours, persistés avec lui. */
export interface RouteElevation {
  gainM: number;
  lossM: number;
  minEleM: number | null;
  maxEleM: number | null;
  samples: Array<number | null>;
}

/** Points du parcours, sans doublons consécutifs entre deux portions. */
export function routePointsFromPieces(pieces: RoutePiece[]): LatLon[] {
  const points: LatLon[] = [];
  for (const piece of pieces) {
    for (const p of piece.points) {
      const last = points[points.length - 1];
      if (!last || last.lat !== p.lat || last.lon !== p.lon) points.push(p);
    }
  }
  return points;
}

/**
 * Réduit un tracé à `maxSamples` points répartis régulièrement en distance,
 * en conservant le départ et l'arrivée (interpolation sur les segments).
 */
export function sampleRoutePoints(
  points: LatLon[],
  maxSamples = MAX_ELEVATION_SAMPLES
): LatLon[] {
  if (points.length <= maxSamples) return points.slice();
  if (maxSamples < 2) return points.length > 0 ? [points[0]] : [];

  const cumulative = new Array<number>(points.length).fill(0);
  for (let i = 1; i < points.length; i++) {
    cumulative[i] =
      cumulative[i - 1] + distanceMeters(points[i - 1], points[i]);
  }
  const total = cumulative[cumulative.length - 1];
  if (total <= 0) return [points[0]];

  const step = total / (maxSamples - 1);
  const samples: LatLon[] = [points[0]];
  let segment = 1;
  for (let k = 1; k < maxSamples - 1; k++) {
    const target = step * k;
    while (segment < points.length - 1 && cumulative[segment] < target) {
      segment++;
    }
    const a = points[segment - 1];
    const b = points[segment];
    const length = cumulative[segment] - cumulative[segment - 1];
    const t = length > 0 ? (target - cumulative[segment - 1]) / length : 0;
    samples.push({
      lat: a.lat + (b.lat - a.lat) * t,
      lon: a.lon + (b.lon - a.lon) * t,
    });
  }
  samples.push(points[points.length - 1]);
  return samples;
}

/**
 * Distance exacte du tracé et dénivelé filtré (seuil de 3 m, comme le suivi)
 * à partir des altitudes des points échantillonnés. Les trous d'altitude
 * n'inventent aucun dénivelé.
 */
export function computeRouteStats(
  points: LatLon[],
  elevations: Array<number | null>
): RouteStats {
  const samples = sampleRoutePoints(points);
  const distanceM = lineLengthM(points);
  const totals = newElevationTotals();
  let minEleM: number | null = null;
  let maxEleM: number | null = null;
  let knownCount = 0;
  let previous: number | null = null;

  const count = Math.min(samples.length, elevations.length);
  for (let i = 0; i < count; i++) {
    const value = elevations[i];
    if (typeof value !== "number" || !Number.isFinite(value)) {
      previous = null;
      continue;
    }
    knownCount++;
    if (minEleM === null || value < minEleM) minEleM = value;
    if (maxEleM === null || value > maxEleM) maxEleM = value;
    if (previous !== null) addElevation(totals, previous, value);
    previous = value;
  }

  const enough = knownCount >= 2;
  return {
    distanceM,
    gainM: enough ? totals.gainM : null,
    lossM: enough ? totals.lossM : null,
    minEleM,
    maxEleM,
    knownCount,
    sampleCount: samples.length,
  };
}

/**
 * Altitudes pour chaque point du tracé, interpolées depuis les altitudes
 * échantillonnées (uniformes en distance quand le tracé a été réduit, ou
 * alignées point par point s'il n'a pas été réduit).
 */
export function spreadElevations(
  points: LatLon[],
  samples: Array<number | null>
): Array<number | null> {
  if (points.length === 0) return [];
  if (samples.length === 0) return points.map(() => null);
  if (samples.length === points.length) return samples.slice();
  if (points.length === 1) return [samples[0] ?? null];

  const cumulative = new Array<number>(points.length).fill(0);
  for (let i = 1; i < points.length; i++) {
    cumulative[i] =
      cumulative[i - 1] + distanceMeters(points[i - 1], points[i]);
  }
  const total = cumulative[cumulative.length - 1];
  if (total <= 0) return points.map(() => samples[0] ?? null);

  const maxIndex = samples.length - 1;
  return points.map((_, i) => {
    const position = (cumulative[i] / total) * maxIndex;
    const low = Math.min(maxIndex, Math.floor(position));
    const high = Math.min(maxIndex, low + 1);
    const a = samples[low];
    const b = samples[high];
    if (a === null || a === undefined) return b ?? null;
    if (b === null || b === undefined) return a;
    return a + (b - a) * (position - low);
  });
}
