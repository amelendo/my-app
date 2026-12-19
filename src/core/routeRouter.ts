// Plus court chemin sur le graphe de sentiers : accrochage et construction du
// graphe réexportés depuis trailGraph, portions ordonnées pour le parcours.
import type { LatLon } from "@/core/geoLines";
import {
  edgeCostFactor,
  type EdgeMeta,
  type SnapPoint,
  type TrailGraph,
} from "@/core/trailGraph";
import { distanceMeters } from "@/utils/navigation";

export * from "@/core/trailGraph";

export interface RoutePiece {
  wayId: string;
  kind: EdgeMeta["kind"];
  name?: string;
  access: EdgeMeta["access"];
  lowTraffic: boolean;
  points: LatLon[];
  distanceM: number;
}

export interface RouteLeg {
  points: LatLon[];
  pieces: RoutePiece[];
  distanceM: number;
  cost: number;
}

interface HeapEntry {
  node: number;
  cost: number;
}

function heapPush(heap: HeapEntry[], entry: HeapEntry): void {
  heap.push(entry);
  let i = heap.length - 1;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (heap[parent].cost <= heap[i].cost) break;
    [heap[parent], heap[i]] = [heap[i], heap[parent]];
    i = parent;
  }
}

function heapPop(heap: HeapEntry[]): HeapEntry | undefined {
  if (heap.length === 0) return undefined;
  const top = heap[0];
  const last = heap.pop()!;
  if (heap.length > 0) {
    heap[0] = last;
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let smallest = i;
      if (left < heap.length && heap[left].cost < heap[smallest].cost)
        smallest = left;
      if (right < heap.length && heap[right].cost < heap[smallest].cost)
        smallest = right;
      if (smallest === i) break;
      [heap[i], heap[smallest]] = [heap[smallest], heap[i]];
      i = smallest;
    }
  }
  return top;
}

function sameMeta(a: EdgeMeta, b: EdgeMeta): boolean {
  return (
    a.wayId === b.wayId &&
    a.kind === b.kind &&
    a.name === b.name &&
    a.access === b.access &&
    a.lowTraffic === b.lowTraffic
  );
}

interface Part {
  meta: EdgeMeta;
  points: LatLon[];
  lengthM: number;
}

function assembleLeg(parts: Part[], cost: number): RouteLeg {
  const points: LatLon[] = [];
  const pieces: RoutePiece[] = [];
  let distanceM = 0;
  for (const part of parts) {
    if (part.points.length < 2 || part.lengthM <= 0.01) continue;
    for (const p of part.points) {
      const last = points[points.length - 1];
      if (!last || last.lat !== p.lat || last.lon !== p.lon) {
        points.push(p);
      }
    }
    distanceM += part.lengthM;
    const prev = pieces[pieces.length - 1];
    if (prev && sameMeta(prev, part.meta)) {
      for (const p of part.points) {
        const last = prev.points[prev.points.length - 1];
        if (last && last.lat === p.lat && last.lon === p.lon) continue;
        prev.points.push(p);
      }
      prev.distanceM += part.lengthM;
    } else {
      pieces.push({
        wayId: part.meta.wayId,
        kind: part.meta.kind,
        name: part.meta.name,
        access: part.meta.access,
        lowTraffic: part.meta.lowTraffic,
        points: part.points.slice(),
        distanceM: part.lengthM,
      });
    }
  }
  return { points, pieces, distanceM, cost };
}

export function routeAlongNetwork(
  graph: TrailGraph,
  from: SnapPoint,
  to: SnapPoint
): RouteLeg | null {
  const fMeta = from.meta;
  const tMeta = to.meta;
  if (fMeta.wayId === tMeta.wayId && from.segmentIndex === to.segmentIndex) {
    const d = distanceMeters(from.point, to.point);
    if (d <= 0.01) {
      return { points: [from.point], pieces: [], distanceM: 0, cost: 0 };
    }
    const part: Part = {
      meta: fMeta,
      points: [from.point, to.point],
      lengthM: d,
    };
    return assembleLeg([part], d * edgeCostFactor(fMeta));
  }

  const segFrom = graph.segmentNodes.get(from.wayId)?.[from.segmentIndex];
  const segTo = graph.segmentNodes.get(to.wayId)?.[to.segmentIndex];
  if (!segFrom || !segTo) return null;
  const [uA, vA] = segFrom;
  const [uB, vB] = segTo;
  const fFactor = edgeCostFactor(fMeta);
  const tFactor = edgeCostFactor(tMeta);

  const n = graph.nodes.length;
  const dist = new Array<number>(n).fill(Infinity);
  const prev = new Array<number>(n).fill(-1);
  const prevMeta: Array<EdgeMeta | null> = new Array<EdgeMeta | null>(n).fill(
    null
  );
  const heap: HeapEntry[] = [];

  const seed = (node: number) => {
    const d = distanceMeters(from.point, graph.nodes[node]) * fFactor;
    if (d < dist[node]) {
      dist[node] = d;
      heapPush(heap, { node, cost: d });
    }
  };
  seed(uA);
  seed(vA);

  while (heap.length > 0) {
    const cur = heapPop(heap)!;
    if (cur.cost > dist[cur.node]) continue;
    for (const edge of graph.adjacency[cur.node]) {
      const nextCost = cur.cost + edge.cost;
      if (nextCost < dist[edge.to]) {
        dist[edge.to] = nextCost;
        prev[edge.to] = cur.node;
        prevMeta[edge.to] = edge.meta;
        heapPush(heap, { node: edge.to, cost: nextCost });
      }
    }
  }

  let endNode = -1;
  let endCost = Infinity;
  for (const cand of [uB, vB]) {
    if (!Number.isFinite(dist[cand])) continue;
    const total =
      dist[cand] + distanceMeters(graph.nodes[cand], to.point) * tFactor;
    if (total < endCost) {
      endCost = total;
      endNode = cand;
    }
  }
  if (endNode < 0) return null;

  const chain: number[] = [];
  let cur = endNode;
  while (cur !== -1) {
    chain.push(cur);
    if (prev[cur] === -1) break;
    cur = prev[cur];
  }
  chain.reverse();
  const sourceNode = chain[0];
  if (sourceNode !== uA && sourceNode !== vA) return null;

  const parts: Part[] = [];
  const startDist = distanceMeters(from.point, graph.nodes[sourceNode]);
  if (startDist > 0.01) {
    parts.push({
      meta: fMeta,
      points: [from.point, graph.nodes[sourceNode]],
      lengthM: startDist,
    });
  }
  for (let i = 1; i < chain.length; i++) {
    const a = chain[i - 1];
    const b = chain[i];
    const meta = prevMeta[b];
    if (!meta) continue;
    const lengthM = distanceMeters(graph.nodes[a], graph.nodes[b]);
    parts.push({
      meta,
      points: [graph.nodes[a], graph.nodes[b]],
      lengthM,
    });
  }
  const endDist = distanceMeters(graph.nodes[endNode], to.point);
  if (endDist > 0.01) {
    parts.push({
      meta: tMeta,
      points: [graph.nodes[endNode], to.point],
      lengthM: endDist,
    });
  }
  return assembleLeg(parts, endCost);
}

/** Portions ordonnées de toutes les jambes du parcours. */
export function flattenLegs(legs: RouteLeg[]): RoutePiece[] {
  const pieces: RoutePiece[] = [];
  for (const leg of legs) pieces.push(...leg.pieces);
  return pieces;
}
