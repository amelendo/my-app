// Parcours connus : itinéraires officiels (BD TOPO IGN et relations OSM)
// réunis par itinéraire et reconstitués en un tracé continu utilisable comme
// base dans l'atelier. Les itinéraires d'escalade sont écartés.
import type { LatLon } from "@/core/geoLines";
import { isClimbingRoute } from "@/core/routeExclusions";
import {
  buildKnownParts,
  findContinuousTrail,
  type KnownRoutePart,
  type KnownTrail,
} from "@/core/knownRouteTrail";
import type { RouteLeg, RoutePiece } from "@/core/routeRouter";
import { metaFor, type SnapPoint } from "@/core/trailGraph";
import type { TrailWay } from "@/core/trailNetwork";

/** Au-delà, c'est un réseau départemental, pas un parcours unique. */
const MAX_KNOWN_PARTS = 40;

export interface KnownRoutePiece {
  wayId: string;
  name?: string;
  points: LatLon[];
  distanceM: number;
}

export interface KnownRoute {
  id: string;
  name: string;
  /** Longueur du tracé continu proposé (tronçons enchaînés). */
  distanceM: number;
  /** Longueur cumulée de tous les tronçons officiels de l'itinéraire. */
  officialM: number;
  pieces: KnownRoutePiece[];
  points: LatLon[];
}

/** Identifiant de l'itinéraire d'origine : `official-<base>-<tronçon>`. */
function baseId(way: TrailWay): string {
  return way.id.replace(/^official-/, "").replace(/-\d+$/, "");
}

function groupOfficialWays(ways: TrailWay[]): Map<string, TrailWay[]> {
  const groups = new Map<string, TrailWay[]>();
  for (const way of ways) {
    if (
      way.kind !== "official" ||
      way.access === "forbidden" ||
      way.points.length < 2
    ) {
      continue;
    }
    const key = baseId(way);
    const list = groups.get(key);
    if (list) list.push(way);
    else groups.set(key, [way]);
  }
  return groups;
}

function composeRoute(
  id: string,
  name: string,
  parts: KnownRoutePart[],
  trail: KnownTrail
): KnownRoute {
  const pieces: KnownRoutePiece[] = [];
  const points: LatLon[] = [];
  let distanceM = 0;
  trail.edges.forEach((edgeIndex, index) => {
    const part = parts[edgeIndex];
    const piecePoints = trail.forwards[index]
      ? part.way.points
      : [...part.way.points].reverse();
    pieces.push({
      wayId: part.way.id,
      name: part.way.name,
      points: piecePoints,
      distanceM: part.lengthM,
    });
    distanceM += part.lengthM;
    for (const point of piecePoints) {
      const last = points[points.length - 1];
      if (!last || last.lat !== point.lat || last.lon !== point.lon) {
        points.push(point);
      }
    }
  });
  const officialM = parts.reduce((sum, part) => sum + part.lengthM, 0);
  return { id, name, distanceM, officialM, pieces, points };
}

/**
 * Liste les parcours connus (itinéraires officiels nommés, BD TOPO ou OSM)
 * d'un réseau.
 */
export function listKnownRoutes(ways: TrailWay[]): KnownRoute[] {
  const routes: KnownRoute[] = [];
  for (const [id, group] of groupOfficialWays(ways)) {
    if (group.length > MAX_KNOWN_PARTS) continue;
    const name = group
      .map((way) => way.name?.trim())
      .find((value): value is string => Boolean(value));
    if (!name || isClimbingRoute(name)) continue;
    const { parts, nodes } = buildKnownParts(group);
    const trail = findContinuousTrail(parts, nodes);
    if (!trail || trail.edges.length === 0) continue;
    routes.push(composeRoute(id, name, parts, trail));
  }
  return routes.sort(
    (a, b) => a.distanceM - b.distanceM || a.name.localeCompare(b.name, "fr")
  );
}

function metaForPiece(piece: KnownRoutePiece) {
  return metaFor({
    id: piece.wayId,
    kind: "official",
    name: piece.name,
    points: piece.points,
    access: "open",
    lowTraffic: false,
  });
}

/** Prépare un parcours connu pour l'atelier : une jambe et deux points d'étape. */
export function knownRouteToLeg(
  route: KnownRoute
): { leg: RouteLeg; waypoints: SnapPoint[] } | null {
  const first = route.pieces[0];
  const last = route.pieces[route.pieces.length - 1];
  if (!first || !last || first.points.length < 2 || last.points.length < 2) {
    return null;
  }
  const legPieces: RoutePiece[] = route.pieces.map((piece) => ({
    wayId: piece.wayId,
    kind: "official",
    name: piece.name,
    access: "open",
    lowTraffic: false,
    points: piece.points,
    distanceM: piece.distanceM,
  }));
  const start = first.points[0];
  const end = last.points[last.points.length - 1];
  const waypoints: SnapPoint[] = [
    {
      point: start,
      wayId: first.wayId,
      segmentIndex: 0,
      t: 0,
      distanceM: 0,
      meta: metaForPiece(first),
    },
    {
      point: end,
      wayId: last.wayId,
      segmentIndex: last.points.length - 2,
      t: 1,
      distanceM: 0,
      meta: metaForPiece(last),
    },
  ];
  return {
    leg: {
      points: route.points,
      pieces: legPieces,
      distanceM: route.distanceM,
      cost: route.distanceM,
    },
    waypoints,
  };
}
