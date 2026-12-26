import { describe, expect, it } from "vitest";
import { simplifyLinesKeepingJunctions, type LatLon } from "@/core/geoLines";
import { parseOverpassRoads } from "@/core/roads";
import {
  buildTrailGraph,
  routeAlongNetwork,
  snapToNetwork,
} from "@/core/routeRouter";
import { parseOsmTrailWays } from "@/core/trailNetwork";

const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number, eastM = 0): LatLon => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});

// Chemin A : le nœud à 7 m du départ est aussi le début du chemin B.
// Sans préservation des jonctions, la simplification à 12 m supprime ce nœud
// de A et le réseau devient discontinu.
const wayA = [at(0), at(7), at(14), at(21), at(28)];
const wayB = [at(7), at(7, 30)];

function assertConnected(ways: ReturnType<typeof parseOsmTrailWays>) {
  const graph = buildTrailGraph(ways);
  const from = snapToNetwork(graph, at(1));
  const to = snapToNetwork(graph, at(7, 25));
  expect(from).not.toBeNull();
  expect(to).not.toBeNull();
  const leg = routeAlongNetwork(graph, from!, to!);
  expect(leg).not.toBeNull();
  expect(leg!.pieces.map((piece) => piece.wayId)).toEqual([
    "osm-1",
    "osm-2",
  ]);
}

describe("connectivité du réseau après simplification", () => {
  it("garde les nœuds de jonction partagés entre plusieurs lignes", () => {
    const [a, b] = simplifyLinesKeepingJunctions([wayA, wayB], 12);
    expect(a.some((p) => p.lat === at(7).lat && p.lon === at(7).lon)).toBe(
      true
    );
    expect(b[0]).toEqual(at(7));
  });

  it("relie deux chemins OSM qui partagent un nœud intermédiaire", () => {
    const ways = parseOsmTrailWays(
      {
        elements: [
          { type: "way", id: 1, tags: { highway: "path" }, geometry: wayA },
          { type: "way", id: 2, tags: { highway: "path" }, geometry: wayB },
        ],
      },
      12
    );
    assertConnected(ways);
  });

  it("relie aussi les routes OSM de secours via leur nœud partagé", () => {
    const ways = parseOverpassRoads(
      {
        elements: [
          {
            type: "way",
            id: 1,
            tags: { highway: "residential" },
            geometry: wayA,
          },
          { type: "way", id: 2, tags: { highway: "path" }, geometry: wayB },
        ],
      },
      12
    ).map((road) => ({
      id: `osm-${road.id}`,
      kind: road.kind,
      name: road.name,
      points: road.points,
      access: "open" as const,
      lowTraffic: false,
    }));
    assertConnected(ways);
  });
});
