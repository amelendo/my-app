// Graphe du réseau de sentiers : fusion des nœuds proches, arêtes pondérées
// (sentiers balisés privilégiés) et accrochage d'un point sur le chemin proche.
import type { LatLon } from "@/core/geoLines";
import type { AccessLevel, TrailKind, TrailWay } from "@/core/trailNetwork";
import { distanceMeters, projectOnSegment } from "@/utils/navigation";

export interface EdgeMeta {
  wayId: string;
  kind: TrailKind;
  name?: string;
  access: AccessLevel;
  lowTraffic: boolean;
}

export interface SnapPoint {
  point: LatLon;
  wayId: string;
  segmentIndex: number;
  t: number;
  distanceM: number;
  meta: EdgeMeta;
}

export interface GraphEdge {
  to: number;
  lengthM: number;
  cost: number;
  meta: EdgeMeta;
}

export interface TrailGraph {
  nodes: LatLon[];
  adjacency: GraphEdge[][];
  ways: Map<string, TrailWay>;
  segmentNodes: Map<string, Array<[number, number]>>;
}

/** Accrochage précis : le clic doit être proche du sentier. */
export const SNAP_MAX_M = 60;
/** Accrochage élargi, utilisé seulement si le rayon précis échoue. */
export const SNAP_RELAXED_MAX_M = 150;
const MERGE_M = 4;
const GRID_DEG = 0.00006; // environ 6,7 m en latitude

/**
 * Coût d'un mètre sur une portion : le balisé reste le choix par défaut,
 * les chemins discrets ou incertains sont fortement pénalisés.
 */
export function edgeCostFactor(meta: EdgeMeta): number {
  let factor =
    meta.kind === "official"
      ? 1
      : meta.kind === "road"
      ? 1.6
      : meta.lowTraffic
      ? 2.4
      : 1.2;
  if (meta.access === "uncertain") factor *= 2.5;
  return factor;
}

export function metaFor(way: TrailWay): EdgeMeta {
  return {
    wayId: way.id,
    kind: way.kind,
    name: way.name,
    access: way.access,
    lowTraffic: way.lowTraffic,
  };
}

/* ---------- Construction du graphe ---------- */

export function buildTrailGraph(ways: TrailWay[]): TrailGraph {
  const nodes: LatLon[] = [];
  const adjacency: GraphEdge[][] = [];
  const grid = new Map<string, number[]>();
  const routableWays = new Map<string, TrailWay>();
  const segmentNodes = new Map<string, Array<[number, number]>>();

  const cellKey = (gx: number, gy: number) => `${gx}:${gy}`;
  const nodeId = (p: LatLon): number => {
    const gx = Math.floor(p.lat / GRID_DEG);
    const gy = Math.floor(p.lon / GRID_DEG);
    let best = -1;
    let bestM = MERGE_M;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const id of grid.get(cellKey(gx + dx, gy + dy)) ?? []) {
          const d = distanceMeters(nodes[id], p);
          if (d <= bestM) {
            best = id;
            bestM = d;
          }
        }
      }
    }
    if (best >= 0) return best;
    const id = nodes.length;
    nodes.push(p);
    adjacency.push([]);
    const key = cellKey(gx, gy);
    const bucket = grid.get(key);
    if (bucket) bucket.push(id);
    else grid.set(key, [id]);
    return id;
  };

  for (const way of ways) {
    if (way.access === "forbidden" || way.points.length < 2) continue;
    routableWays.set(way.id, way);
    const meta = metaFor(way);
    const factor = edgeCostFactor(meta);
    const ids = way.points.map(nodeId);
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < ids.length - 1; i++) {
      const u = ids[i];
      const v = ids[i + 1];
      pairs.push([u, v]);
      if (u === v) continue;
      const lengthM = distanceMeters(way.points[i], way.points[i + 1]);
      if (lengthM <= 0) continue;
      const edge: GraphEdge = { to: v, lengthM, cost: lengthM * factor, meta };
      adjacency[u].push(edge);
      adjacency[v].push({ ...edge, to: u });
    }
    segmentNodes.set(way.id, pairs);
  }

  return { nodes, adjacency, ways: routableWays, segmentNodes };
}

/* ---------- Accrochage ---------- */

interface Projection {
  point: LatLon;
  segmentIndex: number;
  t: number;
  distanceM: number;
}

function projectOnWay(way: TrailWay, point: LatLon): Projection | null {
  let best: Projection | null = null;
  for (let i = 0; i < way.points.length - 1; i++) {
    const a = way.points[i];
    const b = way.points[i + 1];
    const { ratio } = projectOnSegment(point, a, b);
    const snapped: LatLon = {
      lat: a.lat + (b.lat - a.lat) * ratio,
      lon: a.lon + (b.lon - a.lon) * ratio,
    };
    const d = distanceMeters(point, snapped);
    if (!best || d < best.distanceM) {
      best = { point: snapped, segmentIndex: i, t: ratio, distanceM: d };
    }
  }
  return best;
}

export function snapToNetwork(
  graph: TrailGraph,
  point: LatLon,
  maxM = SNAP_MAX_M
): SnapPoint | null {
  let best: SnapPoint | null = null;
  for (const way of graph.ways.values()) {
    const projection = projectOnWay(way, point);
    if (!projection || projection.distanceM > maxM) continue;
    if (!best || projection.distanceM < best.distanceM) {
      best = {
        point: projection.point,
        wayId: way.id,
        segmentIndex: projection.segmentIndex,
        t: projection.t,
        distanceM: projection.distanceM,
        meta: metaFor(way),
      };
    }
  }
  return best;
}

export interface NearestTrail {
  way: TrailWay;
  distanceM: number;
}

/**
 * Sentier le plus proche, y compris ceux exclus du routage (accès interdit) :
 * permet d'expliquer un refus d'accrochage au lieu de parler d'une distance.
 */
export function nearestTrailWay(
  ways: TrailWay[],
  point: LatLon,
  maxM = Infinity
): NearestTrail | null {
  let best: NearestTrail | null = null;
  for (const way of ways) {
    const projection = projectOnWay(way, point);
    if (!projection || projection.distanceM > maxM) continue;
    if (!best || projection.distanceM < best.distanceM) {
      best = { way, distanceM: projection.distanceM };
    }
  }
  return best;
}
