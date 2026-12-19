// src/utils/navigation.ts
// Aides à la navigation sur une trace GPX importée :
// point le plus proche, distance restante, détection "hors trace".

import type { TrackPoint } from "@/utils/gpxParser";

export interface NavInfo {
  nearestIndex: number;      // index du point de trace le plus proche
  distanceToTrackM: number;  // écart latéral à la trace (m)
  remainingKm: number;       // distance restante jusqu'à l'arrivée (km)
  progressRatio: number;     // 0 → 1 (avancement sur la trace)
  currentCumDist: number;    // distance cumulée au point le plus proche (km)
  offTrack: boolean;         // true si écart > seuil
}

const OFF_TRACK_THRESHOLD_M = 40;

export function distanceMeters(a: TrackPoint, b: TrackPoint): number {
  const R = 6371000;
  const f1 = (a.lat * Math.PI) / 180;
  const f2 = (b.lat * Math.PI) / 180;
  const df = ((b.lat - a.lat) * Math.PI) / 180;
  const dl = ((b.lon - a.lon) * Math.PI) / 180;
  const h =
    Math.sin(df / 2) ** 2 + Math.cos(f1) * Math.cos(f2) * Math.sin(dl / 2) ** 2;
  return R * (2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)));
}

const METERS_PER_DEG = (6371000 * Math.PI) / 180;

/**
 * Écart entre une position et le segment [a, b], et place du point projeté
 * (0 = a, 1 = b). Calcul à plat : exact à l'échelle d'un segment de trace.
 */
export function projectOnSegment(position: TrackPoint, a: TrackPoint, b: TrackPoint) {
  const mLon = METERS_PER_DEG * Math.cos((position.lat * Math.PI) / 180);
  const bx = (b.lon - a.lon) * mLon;
  const by = (b.lat - a.lat) * METERS_PER_DEG;
  const px = (position.lon - a.lon) * mLon;
  const py = (position.lat - a.lat) * METERS_PER_DEG;
  const len2 = bx * bx + by * by;
  const ratio =
    len2 > 0 ? Math.min(1, Math.max(0, (px * bx + py * by) / len2)) : 0;
  return { distM: Math.hypot(px - ratio * bx, py - ratio * by), ratio };
}

/**
 * Calcule les informations de navigation pour une position donnée.
 *
 * `searchFrom` permet une recherche fenêtrée autour du dernier index connu
 * (bien plus rapide qu'un balayage complet sur une longue trace). En cas
 * d'écart important, on retombe sur un balayage complet pour se re-caler.
 */
export function computeNavInfo(
  position: TrackPoint,
  track: TrackPoint[],
  searchFrom = 0
): NavInfo | null {
  if (track.length === 0) return null;

  const totalKm = track[track.length - 1].cumDist ?? 0;

  // On mesure l'écart aux SEGMENTS, pas aux points : un itinéraire peut avoir
  // des points espacés de plusieurs centaines de mètres.
  const scan = (start: number, end: number) => {
    let bestIdx = start;
    let bestDist = Infinity;
    let bestRatio = 0;
    const last = Math.max(start + 1, Math.min(end, track.length - 1));
    for (let i = start; i < last; i++) {
      const next = track[i + 1] ?? track[i]; // trace d'un seul point
      const { distM, ratio } = projectOnSegment(position, track[i], next);
      if (distM < bestDist) {
        bestDist = distM;
        bestIdx = i;
        bestRatio = ratio;
      }
    }
    return { bestIdx, bestDist, bestRatio };
  };

  // Recherche fenêtrée autour du dernier point
  const WINDOW = 150;
  const lo = Math.max(0, searchFrom - WINDOW);
  const hi = Math.min(track.length, searchFrom + WINDOW);
  let best = scan(lo, hi);

  // Re-calage complet si on semble avoir quitté la fenêtre
  if (best.bestDist > OFF_TRACK_THRESHOLD_M) {
    const full = scan(0, track.length);
    if (full.bestDist < best.bestDist) best = full;
  }

  const { bestIdx, bestDist, bestRatio } = best;
  const fromKm = track[bestIdx].cumDist ?? 0;
  const toKm = track[bestIdx + 1]?.cumDist ?? fromKm;
  const currentCumDist = fromKm + bestRatio * (toKm - fromKm);
  const remainingKm = Math.max(0, totalKm - currentCumDist);

  return {
    nearestIndex: bestRatio > 0.5 ? bestIdx + 1 : bestIdx,
    distanceToTrackM: bestDist,
    remainingKm,
    progressRatio: totalKm > 0 ? currentCumDist / totalKm : 0,
    currentCumDist,
    offTrack: bestDist > OFF_TRACK_THRESHOLD_M,
  };
}
