import { describe, expect, it } from "vitest";
import {
  buildFallbackTargets,
  fallbackKindLabel,
} from "@/core/fallback";
import type { RoadWay } from "@/core/roads";

const LAT = 45;
const LON = 6;
const lonDeg = (meters: number) =>
  meters / (111_195 * Math.cos((LAT * Math.PI) / 180));
const ORIGIN = { lat: LAT, lon: LON };

const ways: RoadWay[] = [
  {
    id: "road",
    kind: "road",
    name: "Route du Col",
    points: [
      { lat: LAT + 0.003, lon: LON - 0.001 },
      { lat: LAT + 0.003, lon: LON + 0.001 },
    ],
  },
  {
    id: "path",
    kind: "path",
    name: "Sentier des Crêtes",
    points: [
      { lat: LAT - 0.001, lon: LON + lonDeg(100) },
      { lat: LAT + 0.001, lon: LON + lonDeg(100) },
    ],
  },
];

const track = [
  { lat: LAT - 0.001, lon: LON - lonDeg(50), ele: 1400 },
  { lat: LAT + 0.001, lon: LON - lonDeg(50), ele: 1400 },
  { lat: LAT - 0.007, lon: LON, ele: 900 },
];

describe("fallback : cibles classées", () => {
  it("nomme les types de repli en français", () => {
    expect(fallbackKindLabel("road")).toBe("Route");
    expect(fallbackKindLabel("path")).toBe("Sentier");
    expect(fallbackKindLabel("track")).toBe("Trace");
    expect(fallbackKindLabel("low")).toBe("Point bas");
  });

  it("classe trace, sentier, route et point bas par distance", () => {
    const targets = buildFallbackTargets(ORIGIN, ways, track);
    expect(targets.map((t) => t.kind)).toEqual(["track", "path", "road", "low"]);
    expect(targets[0].distanceM).toBeCloseTo(43.7, 0);
    expect(targets[1].name).toBe("Sentier des Crêtes");
    expect(targets[1].distanceM).toBeCloseTo(100, 0);
    expect(targets[2].name).toBe("Route du Col");
    expect(targets[2].distanceM).toBeCloseTo(334, 0);
    expect(targets[3].ele).toBe(900);
    expect(targets[3].distanceM).toBeCloseTo(778.4, 0);
  });

  it("se contente de la trace et du point bas sans routes", () => {
    const targets = buildFallbackTargets(ORIGIN, [], track);
    expect(targets.map((t) => t.kind)).toEqual(["track", "low"]);
    expect(buildFallbackTargets(ORIGIN, [], [])).toEqual([]);
  });
});
