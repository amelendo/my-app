// Préparation de la trace de navigation et export GPX d'un parcours créé,
// avec ses altitudes et son bilan de dénivelé quand ils sont connus.
import { flattenLegs, type RoutePiece } from "@/core/routeRouter";
import type { SavedRoute } from "@/core/routeDraft";
import { buildGPXTrack, type GPXTrackOptions } from "@/core/routeQuality";
import {
  routePointsFromPieces,
  spreadElevations,
  type RouteElevation,
} from "@/core/routeStats";
import { saveReferenceTrack } from "@/lib/trackStore";
import { exportToGpx } from "@/utils/exportGpx";

/** Altitudes et bilan prêts pour une trace construite à partir de portions. */
export function trackOptionsForPieces(
  pieces: RoutePiece[],
  elevation?: RouteElevation | null
): GPXTrackOptions {
  if (!elevation) return {};
  const points = routePointsFromPieces(pieces);
  return {
    elevation,
    elevations: spreadElevations(points, elevation.samples),
  };
}

/** Altitudes et bilan enregistrés avec un parcours de la bibliothèque. */
export function trackOptionsForRoute(route: SavedRoute): GPXTrackOptions {
  return trackOptionsForPieces(flattenLegs(route.legs), route.elevation);
}

/** Enregistre le parcours comme trace de référence pour la navigation. */
export async function launchRouteTrack(
  name: string,
  pieces: RoutePiece[],
  options: GPXTrackOptions = {}
): Promise<void> {
  const track = buildGPXTrack(name, pieces, options);
  await saveReferenceTrack(track);
}

/** Exporte le tracé en GPX (téléchargement web, partage Android). */
export async function exportRouteGpx(
  name: string,
  pieces: RoutePiece[],
  options: GPXTrackOptions = {}
): Promise<void> {
  const track = buildGPXTrack(name, pieces, options);
  await exportToGpx(track.points, name.replace(/\s+/g, "_"), track.name);
}
