// Modifications pures d'un parcours : inverser le sens, créer un aller-retour,
// fermer une boucle sur le réseau et supprimer un point d'étape.
import { normalizeReviews } from "@/core/routeDraft";
import type { PieceReview } from "@/core/routeQuality";
import {
  flattenLegs,
  type RouteLeg,
  type RoutePiece,
  type SnapPoint,
} from "@/core/routeRouter";
import { distanceMeters } from "@/utils/navigation";

const SAME_SNAP_M = 0.5;

export interface RouteShape {
  waypoints: SnapPoint[];
  legs: RouteLeg[];
  reviews: PieceReview[];
}

/** Recalcule une jambe entre deux points d'étape, ou null si aucun chemin. */
export type RerouteFn = (from: SnapPoint, to: SnapPoint) => RouteLeg | null;

export type RouteEditFailure = "index" | "route" | "empty" | "closed";

export type RouteEditResult =
  | { ok: true; route: RouteShape }
  | { ok: false; reason: RouteEditFailure };

function clonePiece(piece: RoutePiece, reverse: boolean): RoutePiece {
  return {
    ...piece,
    points: reverse ? [...piece.points].reverse() : piece.points.slice(),
  };
}

function reverseLeg(leg: RouteLeg): RouteLeg {
  return {
    ...leg,
    points: [...leg.points].reverse(),
    pieces: [...leg.pieces].reverse().map((p) => clonePiece(p, true)),
  };
}

function normalizeShape(shape: RouteShape): RouteShape {
  const count = flattenLegs(shape.legs).length;
  return { ...shape, reviews: normalizeReviews(shape.reviews, count) };
}

/** Vrai si le dernier point rejoint le point de départ. */
export function isClosedLoop(waypoints: SnapPoint[]): boolean {
  if (waypoints.length < 2) return false;
  const first = waypoints[0];
  const last = waypoints[waypoints.length - 1];
  return distanceMeters(first.point, last.point) <= SAME_SNAP_M;
}

/** Inverse le sens de parcours : points, jambes, portions et signalements. */
export function reverseRoute(route: RouteShape): RouteShape {
  const count = flattenLegs(route.legs).length;
  return {
    waypoints: [...route.waypoints].reverse(),
    legs: [...route.legs].reverse().map(reverseLeg),
    reviews: [...normalizeReviews(route.reviews, count)].reverse(),
  };
}

/** Aller-retour : ajoute le trajet inverse après le point d'arrivée. */
export function outAndBackRoute(route: RouteShape): RouteShape {
  if (route.waypoints.length < 2) return normalizeShape(route);
  const count = flattenLegs(route.legs).length;
  const forward = normalizeReviews(route.reviews, count);
  const reverse = reverseRoute(route);
  return {
    waypoints: [
      ...route.waypoints,
      ...route.waypoints.slice(0, -1).reverse(),
    ],
    legs: [...route.legs, ...reverse.legs],
    reviews: [...forward.map((r) => ({ ...r })), ...reverse.reviews],
  };
}

function pieceOffsets(legs: RouteLeg[]): number[] {
  const offsets = [0];
  for (const leg of legs) {
    offsets.push(offsets[offsets.length - 1] + leg.pieces.length);
  }
  return offsets;
}

function emptyReviews(count: number): PieceReview[] {
  return Array.from({ length: count }, () => ({}));
}

/**
 * Supprime le point d'étape `index`. Aux extrémités la suppression est directe ;
 * entre deux points voisins, le trajet est recalculé sur le réseau.
 */
export function removeWaypointAt(
  route: RouteShape,
  index: number,
  reroute: RerouteFn
): RouteEditResult {
  const { waypoints, legs } = route;
  if (!Number.isInteger(index) || index < 0 || index >= waypoints.length) {
    return { ok: false, reason: "index" };
  }
  if (waypoints.length === 1) {
    return { ok: true, route: { waypoints: [], legs: [], reviews: [] } };
  }
  const offsets = pieceOffsets(legs);
  const total = offsets[offsets.length - 1];
  const reviews = normalizeReviews(route.reviews, total);
  const nextWaypoints = waypoints.filter((_, i) => i !== index);

  if (index === 0) {
    const nextLegs = legs.slice(1);
    return {
      ok: true,
      route: {
        waypoints: nextWaypoints,
        legs: nextLegs,
        reviews: reviews.slice(offsets[1]),
      },
    };
  }
  if (index === waypoints.length - 1) {
    const nextLegs = legs.slice(0, -1);
    return {
      ok: true,
      route: {
        waypoints: nextWaypoints,
        legs: nextLegs,
        reviews: reviews.slice(0, offsets[legs.length - 1]),
      },
    };
  }

  const from = waypoints[index - 1];
  const to = waypoints[index + 1];
  if (distanceMeters(from.point, to.point) <= SAME_SNAP_M) {
    const removed = offsets[index + 1] - offsets[index - 1];
    return {
      ok: true,
      route: {
        waypoints: waypoints.filter(
          (_, i) => i !== index && i !== index + 1
        ),
        legs: legs.filter((_, i) => i !== index - 1 && i !== index),
        reviews: normalizeReviews(
          [
            ...reviews.slice(0, offsets[index - 1]),
            ...reviews.slice(offsets[index + 1]),
          ],
          total - removed
        ),
      },
    };
  }

  const leg = reroute(from, to);
  if (!leg) return { ok: false, reason: "route" };
  const nextLegs = [...legs];
  nextLegs.splice(index - 1, 2, leg);
  const nextReviews = [
    ...reviews.slice(0, offsets[index - 1]),
    ...emptyReviews(leg.pieces.length),
    ...reviews.slice(offsets[index + 1]),
  ];
  return {
    ok: true,
    route: normalizeShape({
      waypoints: nextWaypoints,
      legs: nextLegs,
      reviews: nextReviews,
    }),
  };
}

/** Ferme la boucle en reliant le dernier point au point de départ. */
export function appendLoopRoute(
  route: RouteShape,
  reroute: RerouteFn
): RouteEditResult {
  const { waypoints } = route;
  if (waypoints.length < 2) return { ok: false, reason: "empty" };
  if (isClosedLoop(waypoints)) return { ok: false, reason: "closed" };
  const first = waypoints[0];
  const last = waypoints[waypoints.length - 1];
  const leg = reroute(last, first);
  if (!leg) return { ok: false, reason: "route" };
  const count = flattenLegs(route.legs).length;
  return {
    ok: true,
    route: {
      waypoints: [...waypoints, { ...first }],
      legs: [...route.legs, leg],
      reviews: [
        ...normalizeReviews(route.reviews, count),
        ...emptyReviews(leg.pieces.length),
      ],
    },
  };
}
