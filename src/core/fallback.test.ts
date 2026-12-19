import { describe, expect, it } from "vitest";
import {
  bearingDegrees,
  cardinalDirection,
  findLowestPoint,
  findNearestPointOnTrack,
  findNearestWay,
} from "@/core/fallback";
import type { RoadWay } from "@/core/roads";

const METER = 1 / 111_195;
const LAT = 45;
/** Degrés de longitude pour `meters` mètres à la latitude `lat`. */
const lonDeg = (meters: number, lat: number) =>
  meters / (111_195 * Math.cos((lat * Math.PI) / 180));
const ORIGIN = { lat: LAT, lon: 6 };

describe("fallback", () => {
  it("calcule un cap et une direction cardinale", () => {
    const north = { lat: ORIGIN.lat + 0.01, lon: ORIGIN.lon };
    const east = { lat: ORIGIN.lat, lon: ORIGIN.lon + 0.01 };
    const south = { lat: ORIGIN.lat - 0.01, lon: ORIGIN.lon };
    const west = { lat: ORIGIN.lat, lon: ORIGIN.lon - 0.01 };
    expect(bearingDegrees(ORIGIN, north)).toBeCloseTo(0, 1);
    expect(bearingDegrees(ORIGIN, east)).toBeCloseTo(90, 0);
    expect(bearingDegrees(ORIGIN, south)).toBeCloseTo(180, 1);
    expect(bearingDegrees(ORIGIN, west)).toBeCloseTo(270, 0);
    expect(bearingDegrees(ORIGIN, ORIGIN)).toBe(0);
    expect(cardinalDirection(0)).toBe("nord");
    expect(cardinalDirection(45)).toBe("nord-est");
    expect(cardinalDirection(90)).toBe("est");
    expect(cardinalDirection(-45)).toBe("nord-ouest");
    expect(cardinalDirection(350)).toBe("nord");
  });

  it("trouve la route ou le sentier le plus proche", () => {
    const road: RoadWay = {
      id: "r1",
      kind: "road",
      name: "Route du Col",
      points: [
        { lat: ORIGIN.lat + 500 * METER, lon: 6 - 0.001 },
        { lat: ORIGIN.lat + 500 * METER, lon: 6 + 0.001 },
      ],
    };
    const path: RoadWay = {
      id: "p1",
      kind: "path",
      name: "Sentier des Crêtes",
      points: [
        { lat: ORIGIN.lat - 0.001, lon: 6 + lonDeg(150, LAT) },
        { lat: ORIGIN.lat + 0.001, lon: 6 + lonDeg(150, LAT) },
      ],
    };
    const ways = [road, path];
    const nearestRoad = findNearestWay(ORIGIN, ways, "road")!;
    expect(nearestRoad.kind).toBe("road");
    expect(nearestRoad.name).toBe("Route du Col");
    expect(nearestRoad.distanceM).toBeCloseTo(500, 0);
    expect(nearestRoad.bearingDeg).toBeCloseTo(0, 0);
    expect(cardinalDirection(nearestRoad.bearingDeg)).toBe("nord");

    const nearestPath = findNearestWay(ORIGIN, ways, "path")!;
    expect(nearestPath.kind).toBe("path");
    expect(nearestPath.distanceM).toBeCloseTo(150, 0);
    expect(cardinalDirection(nearestPath.bearingDeg)).toBe("est");

    expect(findNearestWay(ORIGIN, [], "road")).toBeNull();
    expect(findNearestWay(ORIGIN, ways)!.kind).toBe("path");
  });

  it("projette la position sur la trace", () => {
    const track = [
      { lat: 45, lon: 6 },
      { lat: 45.002, lon: 6 },
    ];
    const t = findNearestPointOnTrack(
      { lat: 45.001, lon: 6 + lonDeg(100, LAT) },
      track
    )!;
    expect(t.kind).toBe("track");
    expect(t.distanceM).toBeCloseTo(100, 0);
    expect(t.lat).toBeCloseTo(45.001, 4);
    expect(cardinalDirection(t.bearingDeg)).toBe("ouest");
    expect(findNearestPointOnTrack(ORIGIN, [])).toBeNull();
    expect(findNearestPointOnTrack(ORIGIN, [track[0]])!.distanceM).toBe(0);
  });

  it("trouve le point bas de la trace", () => {
    const track = [
      { lat: 45.001, lon: 6, ele: 1200 },
      { lat: 45.003, lon: 6, ele: 800 },
      { lat: 45.004, lon: 6, ele: 950 },
      { lat: 45.002, lon: 6, ele: 800 }, // même altitude, plus proche
      { lat: 45.009, lon: 6 }, // sans altitude
    ];
    const low = findLowestPoint({ lat: 45.0015, lon: 6 }, track)!;
    expect(low.kind).toBe("low");
    expect(low.ele).toBe(800);
    expect(low.name).toBe("Point bas");
    expect(low.lat).toBeCloseTo(45.002, 5);
    expect(findLowestPoint(ORIGIN, [{ lat: 45, lon: 6 }])).toBeNull();
  });
});
