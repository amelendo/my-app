// Moteur d'enregistrement d'une sortie : filtres GPS, distance, D+, pauses.
// Ni React, ni navigateur : l'heure et les positions sont fournies par l'appelant.
// L'état est modifié sur place, pour ne pas recopier le tracé à chaque position.

import { addElevation, newElevationTotals, type ElevationTotals } from "@/core/elevation";
import type { LocationFix } from "@/core/locationSource";
import type { TrackPoint } from "@/utils/gpxParser";
import { distanceMeters } from "@/utils/navigation";

export const ACCURACY_MAX_M = 25; // rejet des positions trop imprécises
const JUMP_MAX_M = 100; // au-delà, l'écart doit rester plausible
const JUMP_MAX_SPEED_MS = 12; // vitesse max (m/s) d'un écart plausible
const JUMP_RESYNC_STREAK = 5; // rejets cohérents entre eux avant re-calage
const EMA_ALPHA = 0.35; // lissage exponentiel de la position

export interface TrackerState {
  startedAtMs: number;
  points: TrackPoint[];
  distanceKm: number;
  elevation: ElevationTotals;
  paused: boolean;
  movingMs: number; // segments terminés
  segmentStartMs: number | null; // début du segment en cours
  reanchor: boolean; // le prochain point ne compte pas de distance
  smoothed: { lat: number; lon: number } | null;
  weakStreak: number; // positions imprécises d'affilée
  lastRejected: TrackPoint | null;
  rejectedStreak: number;
}

export type FixResult = "accepted" | "paused" | "weak" | "rejected";

export interface TrackerStats {
  distanceKm: number;
  elevationM: number;
  avgSpeedKmh: number;
  movingMs: number;
}

/** Démarre une sortie vide. */
export function start(nowMs: number): TrackerState {
  return {
    startedAtMs: nowMs,
    points: [],
    distanceKm: 0,
    elevation: newElevationTotals(),
    paused: false,
    movingMs: 0,
    segmentStartMs: nowMs,
    reanchor: false,
    smoothed: null,
    weakStreak: 0,
    lastRejected: null,
    rejectedStreak: 0,
  };
}

/** Repart d'un tracé sauvegardé, en recalculant distance et D+. */
export function restore(saved: TrackPoint[], nowMs: number): TrackerState {
  const state = start(nowMs);
  for (const point of saved) append(state, { ...point }, true);
  state.elevation.bufferM = 0;
  state.reanchor = true; // on a pu se déplacer pendant l'interruption

  // Temps en mouvement approché, d'après les horodatages
  const firstMs = Number(saved[0]?.time);
  if (firstMs > 0) state.startedAtMs = firstMs;
  const spanMs = Number(saved[saved.length - 1]?.time) - firstMs;
  state.movingMs = spanMs > 0 ? spanMs : 0;
  return state;
}

/** Ajoute un point et, si demandé, compte le segment qui y mène. */
function append(state: TrackerState, point: TrackPoint, count: boolean) {
  const prev = state.points[state.points.length - 1];
  if (prev && count) {
    state.distanceKm += distanceMeters(prev, point) / 1000;
    addElevation(state.elevation, prev.ele, point.ele);
  }
  point.cumDist = state.distanceKm;
  state.points.push(point);
}

/** Vrai si l'on a pu aller de `from` à `to` dans le temps écoulé. */
function isPlausibleMove(from: TrackPoint, to: TrackPoint): boolean {
  const gapM = distanceMeters(from, to);
  if (gapM <= JUMP_MAX_M) return true;
  const elapsedS = (Number(to.time) - Number(from.time)) / 1000;
  return elapsedS > 0 && gapM / elapsedS <= JUMP_MAX_SPEED_MS;
}

/** Traite une position. Seul "accepted" ajoute un point au tracé. */
export function addFix(state: TrackerState, fix: LocationFix): FixResult {
  if (state.paused) return "paused";

  if (fix.accuracyM > ACCURACY_MAX_M) {
    state.weakStreak++;
    return "weak";
  }
  state.weakStreak = 0;

  // Saut GPS : jugé sur la position BRUTE et AVANT le lissage, pour qu'un
  // point aberrant ne le fausse pas. Le critère est la vitesse : après un trou
  // de signal (écran verrouillé), un grand écart est normal et doit passer.
  const last = state.points[state.points.length - 1];
  const raw: TrackPoint = { lat: fix.lat, lon: fix.lon, time: fix.timeMs };
  if (last && !state.reanchor) {
    if (!isPlausibleMove(last, raw)) {
      const consistent =
        state.lastRejected && isPlausibleMove(state.lastRejected, raw);
      state.rejectedStreak = consistent ? state.rejectedStreak + 1 : 1;
      state.lastRejected = raw;
      if (state.rejectedStreak < JUMP_RESYNC_STREAK) return "rejected";
      // Plusieurs positions cohérentes entre elles : c'est le dernier point
      // gardé qui était faux. On repart d'ici sans compter l'écart.
      state.reanchor = true;
      state.smoothed = null;
    } else if (distanceMeters(last, raw) > JUMP_MAX_M) {
      state.smoothed = null; // trou de signal : on repart du point brut
    }
  }
  state.lastRejected = null;
  state.rejectedStreak = 0;

  const s = state.smoothed;
  state.smoothed = s
    ? {
        lat: EMA_ALPHA * fix.lat + (1 - EMA_ALPHA) * s.lat,
        lon: EMA_ALPHA * fix.lon + (1 - EMA_ALPHA) * s.lon,
      }
    : { lat: fix.lat, lon: fix.lon };

  append(
    state,
    { ...state.smoothed, ele: fix.ele, time: fix.timeMs },
    !state.reanchor
  );
  state.reanchor = false;
  return "accepted";
}

/** Fige le temps en mouvement et suspend l'enregistrement. */
export function pause(state: TrackerState, nowMs: number): void {
  state.movingMs = movingMsAt(state, nowMs);
  state.segmentStartMs = null;
  state.paused = true;
}

export function resume(state: TrackerState, nowMs: number): void {
  state.paused = false;
  state.segmentStartMs = nowMs;
  state.reanchor = true; // pas de segment parasite au redémarrage
  state.smoothed = null;
}

/** Temps en mouvement, hors pauses. */
export function movingMsAt(state: TrackerState, nowMs: number): number {
  return (
    state.movingMs +
    (state.segmentStartMs !== null ? nowMs - state.segmentStartMs : 0)
  );
}

export function stats(state: TrackerState, nowMs: number): TrackerStats {
  const movingMs = movingMsAt(state, nowMs);
  return {
    distanceKm: state.distanceKm,
    elevationM: state.elevation.gainM,
    avgSpeedKmh: movingMs > 0 ? state.distanceKm / (movingMs / 3_600_000) : 0,
    movingMs,
  };
}
