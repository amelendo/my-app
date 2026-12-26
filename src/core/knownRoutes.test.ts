import { describe, expect, it } from "vitest";
import type { LatLon } from "@/core/geoLines";
import { knownRouteToLeg, listKnownRoutes } from "@/core/knownRoutes";
import { isClosedLoop } from "@/core/routeEdits";
import type { TrailWay } from "@/core/trailNetwork";
import { distanceMeters } from "@/utils/navigation";

const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (eastM: number, northM: number): LatLon => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});
const official = (
  id: string,
  name: string | undefined,
  points: LatLon[]
): TrailWay => ({
  id: `official-${id}`,
  kind: "official",
  name,
  points,
  access: "open",
  lowTraffic: false,
});
const lengthOf = (points: LatLon[]) =>
  points.slice(1).reduce((sum, p, i) => sum + distanceMeters(points[i], p), 0);

describe("parcours connus", () => {
  it("regroupe les tronçons officiels d'un même itinéraire et ignore le reste du réseau", () => {
    const routes = listKnownRoutes([
      official("iti-1-0", "Boucle des crêtes", [at(0, 0), at(0, 1000)]),
      official("iti-1-1", "Boucle des crêtes", [at(0, 1000), at(1000, 1000)]),
      {
        id: "osm-42",
        kind: "path",
        name: "Sentier OSM",
        points: [at(0, 0), at(0, 500)],
        access: "open",
        lowTraffic: false,
      },
    ]);
    expect(routes).toHaveLength(1);
    expect(routes[0].name).toBe("Boucle des crêtes");
    expect(routes[0].pieces).toHaveLength(2);
    expect(routes[0].distanceM).toBeCloseTo(2000, 0);
    expect(routes[0].officialM).toBeCloseTo(2000, 0);
  });

  it("ignore les tronçons officiels sans nom et les réseaux départementaux trop découpés", () => {
    const unnamed = official("x-0", undefined, [at(0, 0), at(0, 500)]);
    const network: TrailWay[] = [];
    for (let i = 0; i < 41; i++) {
      network.push(
        official(`pdipr-${i}`, "Pdipr 13", [at(i * 100, 0), at((i + 1) * 100, 0)])
      );
    }
    expect(listKnownRoutes([unnamed, ...network])).toEqual([]);
  });

  it("reconstitue un tracé continu et choisit le plus long enchaînement", () => {
    // Réseau de type PR : une boucle A-C-D-A, une impasse A-B et une impasse D-E.
    const A = at(0, 0);
    const B = at(0, -400);
    const C = at(0, 3000);
    const D = at(1000, 500);
    const E = at(1000, 1000);
    const ways = [
      official("pr-0", "Boucle du Sémaphore", [A, B]),
      official("pr-1", "Boucle du Sémaphore", [A, C]),
      official("pr-2", "Boucle du Sémaphore", [A, D]),
      official("pr-3", "Boucle du Sémaphore", [C, D]),
      official("pr-4", "Boucle du Sémaphore", [D, E]),
    ];
    const [route] = listKnownRoutes(ways);
    expect(route.pieces).toHaveLength(4);
    expect(route.distanceM).toBeGreaterThan(6000);
    expect(route.distanceM).toBeLessThan(route.officialM);
    for (let i = 1; i < route.pieces.length; i++) {
      const previous = route.pieces[i - 1].points;
      const next = route.pieces[i].points;
      expect(
        distanceMeters(previous[previous.length - 1], next[0])
      ).toBeLessThanOrEqual(20);
    }
    const recomposed = route.pieces.reduce(
      (sum, piece) => sum + lengthOf(piece.points),
      0
    );
    expect(route.distanceM).toBeCloseTo(recomposed, 3);
    expect(lengthOf(route.points)).toBeCloseTo(route.distanceM, 1);
  });

  it("transforme une boucle officielle en parcours prêt à éditer, fermé sur son départ", () => {
    const A = at(0, 0);
    const B = at(0, 800);
    const C = at(800, 800);
    const [route] = listKnownRoutes([
      official("lac-0", "Tour du lac", [A, B, C, A]),
    ]);
    const built = knownRouteToLeg(route);
    expect(built).not.toBeNull();
    expect(built!.leg.pieces).toHaveLength(1);
    expect(built!.leg.pieces[0].kind).toBe("official");
    expect(built!.waypoints).toHaveLength(2);
    expect(isClosedLoop(built!.waypoints)).toBe(true);
    expect(built!.leg.distanceM).toBeCloseTo(route.distanceM, 3);
    expect(built!.leg.points[0]).toEqual(
      built!.leg.points[built!.leg.points.length - 1]
    );
  });
});
