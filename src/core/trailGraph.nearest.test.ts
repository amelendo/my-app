import { describe, expect, it } from "vitest";
import type { LatLon } from "@/core/geoLines";
import {
  buildTrailGraph,
  nearestTrailWay,
  snapToNetwork,
} from "@/core/routeRouter";
import type { TrailWay } from "@/core/trailNetwork";

const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number, eastM = 0): LatLon => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});

const privateWay: TrailWay = {
  id: "prive",
  kind: "path",
  points: [at(0), at(200)],
  access: "forbidden",
  lowTraffic: false,
};

describe("nearestTrailWay", () => {
  it("retrouve un sentier interdit pour expliquer le refus d'accrochage", () => {
    const graph = buildTrailGraph([privateWay]);
    expect(snapToNetwork(graph, at(100))).toBeNull();

    const nearest = nearestTrailWay([privateWay], at(100, 80), 150);
    expect(nearest?.way.id).toBe("prive");
    expect(nearest?.distanceM).toBeGreaterThan(70);
  });

  it("renvoie null au-delà du rayon demandé", () => {
    expect(nearestTrailWay([privateWay], at(100, 300), 150)).toBeNull();
  });
});
