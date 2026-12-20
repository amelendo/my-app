// Cohérence du tracé : refuse une nouvelle jambe qui revient sur un point
// d'étape déjà posé au lieu de poursuivre sur la même branche.
import type { RouteLeg, SnapPoint } from "@/core/routeRouter";
import { distanceMeters } from "@/utils/navigation";

/** Tolérance d'accrochage : les points sont déjà projetés sur le réseau. */
export const BACKTRACK_TOLERANCE_M = 15;
/** Les premiers mètres de la jambe sont ignorés (point de départ). */
const START_CLEARANCE_M = 25;

/**
 * Indice du point d'étape que la jambe rejoindrait en revenant sur ses pas,
 * ou null si elle continue le tracé. Le point de départ de la jambe (dernier
 * point d'étape) n'est pas testé : il est normal de partir de là.
 */
export function findBacktrackedWaypoint(
  leg: RouteLeg,
  waypoints: SnapPoint[],
  toleranceM = BACKTRACK_TOLERANCE_M
): number | null {
  if (waypoints.length < 2 || leg.points.length === 0) return null;
  const start = leg.points[0];
  const previousIndex = waypoints.length - 1;
  for (let i = 0; i < previousIndex; i++) {
    const target = waypoints[i].point;
    for (const point of leg.points) {
      if (distanceMeters(point, start) <= START_CLEARANCE_M) continue;
      if (distanceMeters(point, target) <= toleranceM) return i;
    }
  }
  return null;
}
