import { describe, expect, it } from "vitest";
import type { LatLon } from "@/core/geoLines";
import { findBacktrackedWaypoint } from "@/core/routeCoherence";
import {
  buildTrailGraph,
  routeAlongNetwork,
  snapToNetwork,
} from "@/core/routeRouter";
import type { TrailWay } from "@/core/trailNetwork";

// Repère local en mètres autour de (45, 6).
const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number, eastM = 0): LatLon => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});

function way(id: string, points: LatLon[]): TrailWay {
  return {
    id,
    kind: "official",
    points,
    access: "open",
    lowTraffic: false,
  };
}

describe("findBacktrackedWaypoint", () => {
  it("signale une branche qui revient au point de départ", () => {
    const graph = buildTrailGraph([
      way("a", [at(0), at(100, 100)]),
      way("b", [at(0), at(100, -100)]),
    ]);
    const start = snapToNetwork(graph, at(2))!;
    const branchA = snapToNetwork(graph, at(80, 80))!;
    const branchB = snapToNetwork(graph, at(80, -80))!;

    const leg = routeAlongNetwork(graph, branchA, branchB)!;
    expect(findBacktrackedWaypoint(leg, [start, branchA])).toBe(0);
  });

  it("accepte une continuation sur la même branche", () => {
    const graph = buildTrailGraph([
      way("ligne", [at(0), at(100), at(200), at(300)]),
    ]);
    const start = snapToNetwork(graph, at(10))!;
    const middle = snapToNetwork(graph, at(110))!;
    const next = snapToNetwork(graph, at(210))!;

    const leg = routeAlongNetwork(graph, middle, next)!;
    expect(findBacktrackedWaypoint(leg, [start, middle])).toBeNull();
  });

  it("ignore les points d'étape très proches du départ de la jambe", () => {
    const graph = buildTrailGraph([
      way("ligne", [at(0), at(100), at(200)]),
    ]);
    const first = snapToNetwork(graph, at(10))!;
    const second = snapToNetwork(graph, at(30))!;
    const third = snapToNetwork(graph, at(50))!;

    const leg = routeAlongNetwork(graph, second, third)!;
    expect(findBacktrackedWaypoint(leg, [first, second])).toBeNull();
  });
});
