import { expect, it } from "vitest";
import type { LatLon } from "@/core/geoLines";
import {
  computeRouteStats,
  routePointsFromPieces,
  sampleRoutePoints,
  spreadElevations,
} from "@/core/routeStats";
import type { RoutePiece } from "@/core/routeRouter";

const DEG_M = 111195;
const north = (m: number): LatLon => ({ lat: 45 + m / DEG_M, lon: 6 });

it("calcule distance, D+ et D− à partir des altitudes", () => {
  const points = [north(0), north(300), north(600), north(1000)];
  const stats = computeRouteStats(points, [1000, 1010, 1005, 1020]);
  expect(stats.distanceM).toBeCloseTo(1000, 0);
  expect(stats.gainM).toBeCloseTo(25, 0);
  expect(stats.lossM).toBeCloseTo(5, 0);
  expect(stats.minEleM).toBe(1000);
  expect(stats.maxEleM).toBe(1020);
  expect(stats.knownCount).toBe(4);
});

it("filtre le bruit d'altitude inférieur au seuil", () => {
  const stats = computeRouteStats(
    [north(0), north(100), north(200)],
    [1000, 1001.5, 1000.5]
  );
  expect(stats.gainM).toBe(0);
  expect(stats.lossM).toBe(0);
});

it("tolère des altitudes manquantes sans inventer de dénivelé", () => {
  const points = [north(0), north(100), north(200), north(300)];
  const partial = computeRouteStats(points, [
    1000,
    null,
    1005,
    null,
  ] as Array<number | null>);
  expect(partial.distanceM).toBeCloseTo(300, 0);
  expect(partial.gainM).toBe(0);
  expect(partial.minEleM).toBe(1000);
  expect(partial.maxEleM).toBe(1005);
  expect(partial.knownCount).toBe(2);

  const none = computeRouteStats(points, [null, null, null, null]);
  expect(none.gainM).toBeNull();
  expect(none.lossM).toBeNull();
  expect(none.minEleM).toBeNull();
  expect(none.distanceM).toBeCloseTo(300, 0);
});

it("échantillonne au plus 100 points en gardant départ et arrivée", () => {
  const points: LatLon[] = [];
  for (let i = 0; i <= 500; i++) points.push(north(i));
  const samples = sampleRoutePoints(points);
  expect(samples.length).toBeLessThanOrEqual(100);
  expect(samples[0]).toEqual(points[0]);
  expect(samples[samples.length - 1]).toEqual(points[points.length - 1]);
  const stats = computeRouteStats(
    points,
    samples.map((_, i) => 1000 + (i % 2 === 0 ? 0 : 30))
  );
  expect(stats.distanceM).toBeCloseTo(500, 0);
  expect(stats.knownCount).toBe(samples.length);
  expect(stats.gainM).toBeGreaterThan(0);
});

it("extrait les points d'un parcours en supprimant les doublons", () => {
  const pieces: RoutePiece[] = [
    {
      wayId: "w1",
      kind: "official",
      access: "open",
      lowTraffic: false,
      points: [north(0), north(100)],
      distanceM: 100,
    },
    {
      wayId: "w2",
      kind: "path",
      access: "open",
      lowTraffic: false,
      points: [north(100), north(200)],
      distanceM: 100,
    },
  ];
  const points = routePointsFromPieces(pieces);
  expect(points).toHaveLength(3);
  expect(points[2]).toEqual(north(200));
});

it("répartit les altitudes échantillonnées sur tous les points", () => {
  const points = [north(0), north(50), north(100)];
  const spread = spreadElevations(points, [1000, 1100]);
  expect(spread[0]).toBe(1000);
  expect(spread[1]).toBeCloseTo(1050, 6);
  expect(spread[2]).toBe(1100);
});

it("garde les altitudes telles quelles quand l'échantillon couvre les points", () => {
  const points = [north(0), north(50)];
  expect(spreadElevations(points, [1000, null])).toEqual([1000, null]);
});

it("renvoie des altitudes inconnues sans échantillon", () => {
  expect(spreadElevations([north(0), north(100)], [])).toEqual([null, null]);
});
