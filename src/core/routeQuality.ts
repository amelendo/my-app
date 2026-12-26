// Contrôle qualité d'un parcours créé : portions à reconnaître (peu fréquentées
// ou accès incertain), accès interdits et conditions pour faire ou proposer.
import type { LatLon } from "@/core/geoLines";
import type { RoutePiece } from "@/core/routeRouter";
import type { RouteElevation } from "@/core/routeStats";
import type { TrailKind } from "@/core/trailNetwork";
import type { GPXTrack, TrackPoint } from "@/utils/gpxParser";
import { distanceMeters } from "@/utils/navigation";

export interface PieceReview {
  forbidden?: boolean;
  uncertain?: boolean;
  scout?: boolean;
  acknowledged?: boolean;
}

export type PieceStatus = "ok" | "scout" | "acknowledged" | "forbidden";
export type RouteMapCategory =
  | "official"
  | "path"
  | "road"
  | "scout"
  | "acknowledged"
  | "forbidden";

export interface PieceAssessment {
  index: number;
  piece: RoutePiece;
  review: PieceReview;
  status: PieceStatus;
  category: RouteMapCategory;
  reasons: string[];
  startM: number;
  endM: number;
  distanceM: number;
  needsScout: boolean;
  acknowledged: boolean;
}

export type RouteLevel =
  | "empty"
  | "blocked"
  | "to_scout"
  | "can_do"
  | "can_propose";

export interface RouteQuality {
  assessments: PieceAssessment[];
  totalM: number;
  officialM: number;
  pathM: number;
  roadM: number;
  scoutM: number;
  forbiddenM: number;
  hardBlockers: string[];
  toScout: PieceAssessment[];
  canDo: boolean;
  canPropose: boolean;
  level: RouteLevel;
}

export const MIN_ROUTE_M = 100;

export function pieceStatusToCategory(
  status: PieceStatus,
  kind: TrailKind
): RouteMapCategory {
  if (status === "forbidden") return "forbidden";
  if (status === "scout") return "scout";
  if (status === "acknowledged") return "acknowledged";
  return kind;
}

function geometryLengthM(points: LatLon[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distanceMeters(points[i - 1], points[i]);
  }
  return total;
}

export function analyzeRoute(
  pieces: RoutePiece[],
  reviews: PieceReview[]
): RouteQuality {
  const assessments: PieceAssessment[] = [];
  let totalM = 0;
  let officialM = 0;
  let pathM = 0;
  let roadM = 0;
  let scoutM = 0;
  let forbiddenM = 0;
  let forbiddenCount = 0;

  pieces.forEach((piece, index) => {
    const review = reviews[index] ?? {};
    const distanceM = geometryLengthM(piece.points);
    const startM = totalM;
    const endM = startM + distanceM;
    totalM = endM;
    if (piece.kind === "official") officialM += distanceM;
    else if (piece.kind === "path") pathM += distanceM;
    else roadM += distanceM;

    const reasons: string[] = [];
    if (piece.lowTraffic) reasons.push("Peu fréquenté (estimé)");
    if (review.scout) reasons.push("À reconnaître (signalé)");
    if (piece.access === "uncertain") reasons.push("Accès incertain (données)");
    if (review.uncertain) reasons.push("Accès incertain (signalé)");
    if (piece.access === "forbidden") reasons.push("Accès interdit (données)");
    if (review.forbidden) reasons.push("Accès interdit (signalé)");

    const forbidden =
      piece.access === "forbidden" || review.forbidden === true;
    const needsScout =
      piece.lowTraffic ||
      piece.access === "uncertain" ||
      review.scout === true ||
      review.uncertain === true;
    const status: PieceStatus = forbidden
      ? "forbidden"
      : needsScout
      ? review.acknowledged === true
        ? "acknowledged"
        : "scout"
      : "ok";

    if (forbidden) {
      forbiddenM += distanceM;
      forbiddenCount++;
    }
    if (needsScout) scoutM += distanceM;

    assessments.push({
      index,
      piece,
      review,
      status,
      category: pieceStatusToCategory(status, piece.kind),
      reasons,
      startM,
      endM,
      distanceM,
      needsScout,
      acknowledged: review.acknowledged === true,
    });
  });

  const hardBlockers: string[] = [];
  if (pieces.length === 0) hardBlockers.push("Parcours vide");
  else if (totalM < MIN_ROUTE_M) {
    hardBlockers.push(
      `Parcours trop court (${Math.round(totalM)} m, minimum ${MIN_ROUTE_M} m)`
    );
  }
  if (forbiddenCount > 0) {
    hardBlockers.push(
      `${forbiddenCount} portion${forbiddenCount > 1 ? "s" : ""} en accès interdit`
    );
  }

  const baseOk = hardBlockers.length === 0;
  const toScout = assessments.filter(
    (a) => a.needsScout && !a.acknowledged
  );
  const anyScout = assessments.some((a) => a.needsScout);
  const canDo = baseOk && toScout.length === 0;
  const canPropose = baseOk && !anyScout;

  const level: RouteLevel =
    pieces.length === 0
      ? "empty"
      : !baseOk
      ? "blocked"
      : toScout.length > 0
      ? "to_scout"
      : canPropose
      ? "can_propose"
      : "can_do";

  return {
    assessments,
    totalM,
    officialM,
    pathM,
    roadM,
    scoutM,
    forbiddenM,
    hardBlockers,
    toScout,
    canDo,
    canPropose,
    level,
  };
}

/** Le contrôle qualité est optionnel : un parcours non vide reste téléchargeable. */
export function canDownloadRoute(quality: RouteQuality): boolean {
  return quality.level !== "empty" && quality.assessments.length > 0;
}

function formatMeters(m: number): string {
  return `${Math.round(m).toLocaleString("fr-FR")} m`;
}

/**
 * Avertissement à confirmer avant de télécharger un parcours dont le contrôle
 * qualité n'est pas complet. `null` si le parcours est faisable ou vide.
 */
export function routeDownloadWarning(quality: RouteQuality): string | null {
  if (!canDownloadRoute(quality) || quality.canDo) return null;
  const parts = [...quality.hardBlockers];
  if (quality.toScout.length > 0) {
    const toScoutM = quality.toScout.reduce((sum, a) => sum + a.distanceM, 0);
    parts.push(
      `${quality.toScout.length} portion${
        quality.toScout.length > 1 ? "s" : ""
      } à reconnaître (${formatMeters(toScoutM)})`
    );
  }
  const details = parts.length > 0 ? `${parts.join(" ; ")}. ` : "";
  return (
    `${details}Le contrôle qualité est incomplet, mais la navigation reste ` +
    "possible sur ce parcours non vérifié : vérifiez l'accès et le tracé " +
    "avant de partir, et signalez tout problème rencontré."
  );
}

export interface GPXTrackOptions {
  /** Bilan de dénivelé (gain/perte) attaché à la trace. */
  elevation?: RouteElevation;
  /** Altitudes alignées sur les points du tracé (sans doublons consécutifs). */
  elevations?: Array<number | null>;
}

/** Trace GPX prête pour la navigation, avec distances cumulées et altitudes. */
export function buildGPXTrack(
  name: string,
  pieces: RoutePiece[],
  options: GPXTrackOptions = {}
): GPXTrack {
  const elevations = options.elevations;
  const points: TrackPoint[] = [];
  let cumDistM = 0;
  let index = 0;
  for (const piece of pieces) {
    for (const p of piece.points) {
      const last = points[points.length - 1];
      if (last && last.lat === p.lat && last.lon === p.lon) continue;
      if (last) cumDistM += distanceMeters(last, p);
      const ele = elevations?.[index];
      points.push({
        lat: p.lat,
        lon: p.lon,
        cumDist: cumDistM / 1000,
        ...(typeof ele === "number" && Number.isFinite(ele)
          ? { ele: Math.round(ele * 10) / 10 }
          : {}),
      });
      index++;
    }
  }
  return {
    name,
    points,
    distance: Math.round((cumDistM / 1000) * 100) / 100,
    elevationGain: Math.round(options.elevation?.gainM ?? 0),
    elevationLoss: Math.round(options.elevation?.lossM ?? 0),
  };
}
