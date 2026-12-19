import { describe, expect, it } from "vitest";
import {
  routeGeoJson,
  selectedPieceGeoJson,
  trailNetworkGeoJson,
  waypointsGeoJson,
} from "@/core/plannerGeoJson";
import type { PieceAssessment } from "@/core/routeQuality";
import type { SnapPoint } from "@/core/routeRouter";
import type { TrailWay } from "@/core/trailNetwork";

const pt = { lat: 45, lon: 6 };
const pt2 = { lat: 45.001, lon: 6.001 };

it("convertit le réseau en lignes GeoJSON", () => {
  const ways: TrailWay[] = [
    {
      id: "w1",
      kind: "official",
      name: "GR 51",
      points: [pt, pt2],
      access: "open",
      lowTraffic: false,
    },
  ];
  const fc = trailNetworkGeoJson(ways);
  expect(fc.features).toHaveLength(1);
  const geometry = fc.features[0].geometry;
  expect(geometry.type).toBe("LineString");
  if (geometry.type === "LineString") {
    expect(geometry.coordinates).toEqual([
      [6, 45],
      [6.001, 45.001],
    ]);
  }
  expect(fc.features[0].properties?.kind).toBe("official");
});

it("convertit les portions avec leur catégorie et la sélection", () => {
  const assessment = {
    index: 0,
    status: "scout",
    category: "scout",
    piece: {
      wayId: "w",
      kind: "path",
      access: "open",
      lowTraffic: true,
      points: [pt, pt2],
      distanceM: 150,
    },
  } as unknown as PieceAssessment;
  const fc = routeGeoJson([assessment]);
  expect(fc.features[0].properties).toMatchObject({
    index: 0,
    category: "scout",
    lowTraffic: true,
  });
  expect(selectedPieceGeoJson(undefined).features).toEqual([]);
  expect(selectedPieceGeoJson(assessment).features).toHaveLength(1);
});

it("convertit les points d'accrochage", () => {
  const wp = { point: pt } as SnapPoint;
  const fc = waypointsGeoJson([wp, { point: pt2 } as SnapPoint]);
  expect(fc.features).toHaveLength(2);
  expect(fc.features[1].geometry).toEqual({
    type: "Point",
    coordinates: [6.001, 45.001],
  });
  expect(fc.features[0].properties).toEqual({ index: 0 });
});

it("marque le point d'étape sélectionné", () => {
  const wp = { point: pt } as SnapPoint;
  const wp2 = { point: pt2 } as SnapPoint;
  const fc = waypointsGeoJson([wp, wp2], 1);
  expect(fc.features[0].properties).toEqual({ index: 0, selected: false });
  expect(fc.features[1].properties).toEqual({ index: 1, selected: true });
  expect(waypointsGeoJson([wp]).features[0].properties).toEqual({ index: 0 });
});
