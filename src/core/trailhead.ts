// Départ d'une trace et itinéraire Google Maps pour s'y rendre.
import type { LatLon } from "@/core/geoLines";
import { distanceMeters } from "@/utils/navigation";

/** Écart sous lequel on considère être arrivé au départ de la trace. */
export const TRAILHEAD_NEAR_M = 40;

/** Aller vers le départ, mémorisé le temps du trajet dans Google Maps. */
export interface TrailheadTrip {
  lat: number;
  lon: number;
  atMs: number;
}

/** Premier point exploitable de la trace : c'est le départ à rejoindre. */
export function trailheadPoint(points: readonly LatLon[]): LatLon | null {
  const first = points.find(
    (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)
  );
  return first ? { lat: first.lat, lon: first.lon } : null;
}

/** Lien d'itinéraire Google Maps, sans mode imposé (voiture ou à pied). */
export function googleMapsDirectionsUrl(start: LatLon): string {
  const lat = start.lat.toFixed(6);
  const lon = start.lon.toFixed(6);
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
}

/** Distance horizontale entre la position et le départ de la trace. */
export function distanceToTrailheadM(position: LatLon, start: LatLon): number {
  return distanceMeters(position, start);
}

/** Vrai si la position est assez proche du départ pour dire « au départ ». */
export function isNearTrailhead(distanceM: number): boolean {
  return distanceM <= TRAILHEAD_NEAR_M;
}
