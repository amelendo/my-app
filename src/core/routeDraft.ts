// Modèle d'un parcours créé et opérations pures sur ses signalements.
import type { RouteLeg, SnapPoint } from "@/core/routeRouter";
import type { PieceReview } from "@/core/routeQuality";
import type { RouteElevation } from "@/core/routeStats";
import { flattenLegs } from "@/core/routeRouter";

export type RouteStatus = "draft" | "proposed";

export interface SavedRoute {
  id: string;
  name: string;
  waypoints: SnapPoint[];
  legs: RouteLeg[];
  reviews: PieceReview[];
  elevation?: RouteElevation;
  status: RouteStatus;
  createdAt: number;
  updatedAt: number;
  proposedAt?: number;
}

/** Brouillon en cours d'édition dans le planificateur. */
export interface PlannerDraft {
  id: string | null;
  name: string;
  waypoints: SnapPoint[];
  legs: RouteLeg[];
  reviews: PieceReview[];
  elevation?: RouteElevation;
  status: RouteStatus;
  createdAt: number;
  updatedAt: number;
  proposedAt?: number;
}

export function newPlannerDraft(name = ""): PlannerDraft {
  const now = Date.now();
  return {
    id: null,
    name,
    waypoints: [],
    legs: [],
    reviews: [],
    status: "draft",
    createdAt: now,
    updatedAt: now,
  };
}

/** Recharge un parcours enregistré comme brouillon d'édition cohérent. */
export function toPlannerDraft(route: SavedRoute): PlannerDraft {
  const count = flattenLegs(route.legs).length;
  return { ...route, reviews: normalizeReviews(route.reviews, count) };
}

/** Instantané prêt à enregistrer, au statut demandé. */
export function buildSavedRoute(
  draft: PlannerDraft,
  status: RouteStatus,
  id = draft.id ?? crypto.randomUUID()
): SavedRoute {
  const now = Date.now();
  return {
    id,
    name: draft.name.trim(),
    waypoints: draft.waypoints,
    legs: draft.legs,
    reviews: draft.reviews,
    elevation: draft.elevation,
    status,
    createdAt: draft.createdAt,
    updatedAt: now,
    proposedAt: status === "proposed" ? now : undefined,
  };
}

export function normalizeReviews(
  reviews: PieceReview[],
  pieceCount: number
): PieceReview[] {
  return Array.from({ length: pieceCount }, (_, i) => ({ ...(reviews[i] ?? {}) }));
}

export function setReviewFlag(
  reviews: PieceReview[],
  index: number,
  flag: keyof PieceReview,
  value: boolean
): PieceReview[] {
  const count = Math.max(reviews.length, index + 1);
  const next = normalizeReviews(reviews, count);
  const current = { ...next[index] };
  if (value) current[flag] = true;
  else delete current[flag];
  next[index] = current;
  return next;
}

export function clearReview(
  reviews: PieceReview[],
  index: number
): PieceReview[] {
  const count = Math.max(reviews.length, index + 1);
  const next = normalizeReviews(reviews, count);
  next[index] = {};
  return next;
}
