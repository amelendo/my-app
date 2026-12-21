// Mémorise l'aller vers le départ pour retrouver la trace au retour de
// Google Maps, même si Android a fermé l'application entre-temps.
import type { LatLon } from "@/core/geoLines";
import { TRAILHEAD_NEAR_M, type TrailheadTrip } from "@/core/trailhead";
import { distanceMeters } from "@/utils/navigation";

export const TRAILHEAD_TRIP_KEY = "trail-navigator.trailheadTrip.v1";

/** Au-delà, l'aller n'est plus d'actualité (trajet abandonné). */
export const TRAILHEAD_TRIP_TTL_MS = 6 * 60 * 60 * 1000;

export function saveTrailheadTrip(trip: TrailheadTrip): void {
  try {
    localStorage.setItem(TRAILHEAD_TRIP_KEY, JSON.stringify(trip));
  } catch {
    // stockage indisponible : le bandeau de retour ne sera pas restauré
  }
}

export function clearTrailheadTrip(): void {
  try {
    localStorage.removeItem(TRAILHEAD_TRIP_KEY);
  } catch {
    // stockage indisponible : rien à effacer
  }
}

export function loadTrailheadTrip(nowMs = Date.now()): TrailheadTrip | null {
  try {
    const raw = localStorage.getItem(TRAILHEAD_TRIP_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return null;
    const { lat, lon, atMs } = parsed as Record<string, unknown>;
    if (
      typeof lat !== "number" ||
      typeof lon !== "number" ||
      typeof atMs !== "number" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      !Number.isFinite(atMs)
    ) {
      return null;
    }
    const ageMs = nowMs - atMs;
    if (ageMs > TRAILHEAD_TRIP_TTL_MS || ageMs < -60_000) {
      clearTrailheadTrip();
      return null;
    }
    return { lat, lon, atMs };
  } catch {
    return null;
  }
}

/** Vrai si un aller enregistré visait bien le départ de la trace affichée. */
export function tripMatchesTrailhead(
  trip: TrailheadTrip,
  start: LatLon
): boolean {
  return distanceMeters(trip, start) <= TRAILHEAD_NEAR_M;
}
