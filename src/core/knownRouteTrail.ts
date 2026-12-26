// Graphe des tronçons d'un itinéraire officiel : enchaînement continu des
// parties (parcours eulérien si possible, sinon plus long enchaînement).
import type { LatLon } from "@/core/geoLines";
import type { TrailWay } from "@/core/trailNetwork";
import { distanceMeters } from "@/utils/navigation";

/** Tolérance entre deux tronçons consécutifs d'un même itinéraire officiel. */
export const KNOWN_ENDPOINT_TOLERANCE_M = 20;
const MAX_DFS_STEPS = 40_000;

export interface KnownRoutePart {
  way: TrailWay;
  lengthM: number;
  u: number;
  v: number;
}

export interface KnownTrail {
  edges: number[];
  forwards: boolean[];
  lengthM: number;
}

interface Step {
  edge: number;
  to: number;
}

function lineLengthM(points: LatLon[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distanceMeters(points[i - 1], points[i]);
  }
  return total;
}

/** Fusionne les extrémités proches en nœuds et crée une arête par tronçon. */
export function buildKnownParts(
  ways: TrailWay[]
): { parts: KnownRoutePart[]; nodes: LatLon[] } {
  const parts: KnownRoutePart[] = [];
  const nodes: LatLon[] = [];
  const nodeFor = (point: LatLon): number => {
    for (let i = 0; i < nodes.length; i++) {
      if (distanceMeters(nodes[i], point) <= KNOWN_ENDPOINT_TOLERANCE_M) {
        return i;
      }
    }
    nodes.push(point);
    return nodes.length - 1;
  };
  for (const way of ways) {
    parts.push({
      way,
      lengthM: lineLengthM(way.points),
      u: nodeFor(way.points[0]),
      v: nodeFor(way.points[way.points.length - 1]),
    });
  }
  return { parts, nodes };
}

function buildAdjacency(parts: KnownRoutePart[], nodeCount: number): Step[][] {
  const adj: Step[][] = Array.from({ length: nodeCount }, () => []);
  parts.forEach((part, edge) => {
    adj[part.u].push({ edge, to: part.v });
    if (part.v !== part.u) adj[part.v].push({ edge, to: part.u });
  });
  return adj;
}

function isConnected(parts: KnownRoutePart[], adj: Step[][]): boolean {
  const start = parts[0]?.u;
  if (start === undefined) return false;
  const seen = new Set<number>([start]);
  const stack = [start];
  while (stack.length > 0) {
    const node = stack.pop()!;
    for (const step of adj[node]) {
      if (!seen.has(step.to)) {
        seen.add(step.to);
        stack.push(step.to);
      }
    }
  }
  return adj.every((steps, node) => steps.length === 0 || seen.has(node));
}

function degreeOf(parts: KnownRoutePart[], steps: Step[]): number {
  return steps.reduce(
    (sum, step) => sum + (parts[step.edge].u === parts[step.edge].v ? 2 : 1),
    0
  );
}

/** Parcours eulérien : passe une seule fois sur chaque tronçon, sans saut. */
function eulerTrail(parts: KnownRoutePart[], nodes: LatLon[]): KnownTrail | null {
  if (parts.length === 0) return null;
  const adj = buildAdjacency(parts, nodes.length);
  if (!isConnected(parts, adj)) return null;
  const odd = adj
    .map((steps, node) => ({ node, degree: degreeOf(parts, steps) }))
    .filter((entry) => entry.degree % 2 === 1);
  if (odd.length !== 0 && odd.length !== 2) return null;
  const start = odd.length === 2 ? odd[0].node : parts[0].u;
  const used = new Set<number>();
  const cursors = adj.map(() => 0);
  const stack: Array<{ node: number; edge: number | null; forward: boolean }> = [
    { node: start, edge: null, forward: true },
  ];
  const edges: number[] = [];
  const forwards: boolean[] = [];
  while (stack.length > 0) {
    const top = stack[stack.length - 1];
    const steps = adj[top.node];
    let cursor = cursors[top.node];
    while (cursor < steps.length && used.has(steps[cursor].edge)) cursor++;
    cursors[top.node] = cursor;
    if (cursor < steps.length) {
      const step = steps[cursor];
      used.add(step.edge);
      stack.push({
        node: step.to,
        edge: step.edge,
        forward: parts[step.edge].u === top.node,
      });
    } else {
      const done = stack.pop()!;
      if (done.edge !== null) {
        edges.push(done.edge);
        forwards.push(done.forward);
      }
    }
  }
  if (edges.length !== parts.length) return null;
  edges.reverse();
  forwards.reverse();
  const lengthM = edges.reduce((sum, edge) => sum + parts[edge].lengthM, 0);
  return { edges, forwards, lengthM };
}

/** Plus long enchaînement continu sans repasser sur un tronçon. */
function longestTrail(parts: KnownRoutePart[], nodes: LatLon[]): KnownTrail | null {
  if (parts.length === 0) return null;
  const adj = buildAdjacency(parts, nodes.length);
  adj.forEach((steps) =>
    steps.sort((a, b) => parts[b.edge].lengthM - parts[a.edge].lengthM)
  );
  const used = new Array<boolean>(parts.length).fill(false);
  const currentEdges: number[] = [];
  const currentForwards: boolean[] = [];
  let best: KnownTrail | null = null;
  let budget = MAX_DFS_STEPS;
  const walk = (node: number, lengthM: number) => {
    if (!best || lengthM > best.lengthM) {
      best = {
        edges: currentEdges.slice(),
        forwards: currentForwards.slice(),
        lengthM,
      };
    }
    if (budget <= 0) return;
    for (const step of adj[node]) {
      if (used[step.edge] || budget <= 0) continue;
      used[step.edge] = true;
      currentEdges.push(step.edge);
      currentForwards.push(parts[step.edge].u === node);
      budget--;
      walk(step.to, lengthM + parts[step.edge].lengthM);
      currentEdges.pop();
      currentForwards.pop();
      used[step.edge] = false;
    }
  };
  for (let node = 0; node < nodes.length && budget > 0; node++) {
    if (adj[node].length > 0) walk(node, 0);
  }
  return best;
}

/** Meilleur tracé continu : tous les tronçons une fois, ou le plus long enchaînement. */
export function findContinuousTrail(
  parts: KnownRoutePart[],
  nodes: LatLon[]
): KnownTrail | null {
  return eulerTrail(parts, nodes) ?? longestTrail(parts, nodes);
}
