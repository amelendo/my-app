import { describe, expect, it } from "vitest";
import { parseHikingRoutes } from "@/core/hikingRoutes";
import { listKnownRoutes } from "@/core/knownRoutes";
import {
  buildOsmHikingRoutesQuery,
  parseOsmHikingRoutes,
} from "@/core/osmHikingRoutes";
import type { TrailWay } from "@/core/trailNetwork";

const bounds = { west: 5.9, east: 6.0, south: 45.0, north: 45.1 };
const geo = [
  { lat: 45.0, lon: 6.0 },
  { lat: 45.001, lon: 6.0 },
  { lat: 45.002, lon: 6.0 },
];
const geo2 = [
  { lat: 45.002, lon: 6.0 },
  { lat: 45.003, lon: 6.0 },
];

function relation(id: number, tags: Record<string, string>, members: unknown[]) {
  return { type: "relation", id, tags, members };
}

function wayMember(ref: number, geometry: unknown = geo) {
  return { type: "way", ref, role: "", geometry };
}

describe("itinéraires OSM de randonnée", () => {
  it("construit une requête Overpass limitée aux relations pédestres nommées", () => {
    const query = buildOsmHikingRoutesQuery(bounds);
    expect(query).toContain("relation");
    expect(query).toContain("hiking|foot|walking");
    expect(query).toContain("45.000000,5.900000,45.100000,6.000000");
    expect(query).toContain("out geom");
  });

  it("convertit les relations nommées en tronçons officiels regroupables", () => {
    const ways = parseOsmHikingRoutes(
      {
        elements: [
          relation(
            101,
            { type: "route", route: "hiking", name: "Sentier des Crêtes" },
            [wayMember(1), wayMember(2, geo2)]
          ),
          relation(
            102,
            { type: "route", route: "foot", ref: "GR 51" },
            [wayMember(3)]
          ),
          { type: "way", id: 9, tags: { highway: "path" }, geometry: geo },
        ],
      },
      1
    );
    expect(ways.map((w) => w.id)).toEqual([
      "official-osm-101-0",
      "official-osm-101-1",
      "official-osm-102-0",
    ]);
    expect(ways[0].kind).toBe("official");
    expect(ways[0].name).toBe("Sentier des Crêtes");
    expect(ways[0].access).toBe("open");
    expect(ways[0].lowTraffic).toBe(false);
    expect(ways[2].name).toBe("GR 51");

    const routes = listKnownRoutes(ways);
    expect(routes.map((r) => r.name)).toContain("Sentier des Crêtes");
    const cretes = routes.find((r) => r.name === "Sentier des Crêtes");
    expect(cretes?.pieces).toHaveLength(2);
  });

  it("écarte les itinéraires d'escalade, sans nom et les membres inexploitables", () => {
    const ways = parseOsmHikingRoutes(
      {
        elements: [
          relation(
            201,
            { type: "route", route: "hiking", name: "Via ferrata du Coudon" },
            [wayMember(1)]
          ),
          relation(
            202,
            {
              type: "route",
              route: "hiking",
              name: "Sentier du Coudon",
              climbing: "yes",
            },
            [wayMember(2)]
          ),
          relation(
            203,
            { type: "route", route: "climbing", name: "Site d'escalade" },
            [wayMember(3)]
          ),
          relation(204, { type: "route", route: "hiking" }, [wayMember(4)]),
          relation(
            205,
            { type: "route", route: "hiking", name: "Sentier incomplet" },
            [
              { type: "way", ref: 5, role: "" },
              wayMember(6, [{ lat: 45, lon: 6 }]),
            ]
          ),
        ],
      },
      1
    );
    expect(ways).toEqual([]);
  });

  it("écarte aussi les itinéraires d'escalade de la BD TOPO et des parcours connus", () => {
    const feature = (id: string, name: string, nature?: string) => ({
      id,
      properties: { toponyme: name, ...(nature ? { nature } : {}) },
      geometry: {
        type: "LineString",
        coordinates: [
          [6.0, 45.0],
          [6.0, 45.001],
        ],
      },
    });
    const lines = parseHikingRoutes(
      {
        features: [
          feature("a", "Site du Coudon", "Itinéraire d'escalade"),
          feature("b", "Via ferrata du Coudon", "Itinéraire de randonnée pédestre"),
          feature("c", "Sentier du Coudon", "Itinéraire de randonnée pédestre"),
        ],
      },
      1
    );
    expect(lines.map((l) => l.name)).toEqual(["Sentier du Coudon"]);

    const official = (id: string, name: string): TrailWay => ({
      id: `official-${id}`,
      kind: "official",
      name,
      points: [
        { lat: 45.0, lon: 6.0 },
        { lat: 45.001, lon: 6.0 },
      ],
      access: "open",
      lowTraffic: false,
    });
    const routes = listKnownRoutes([
      official("esc-0", "Via ferrata du Coudon"),
      official("esc-1", "Site d'escalade du Coudon"),
      official("ok-0", "Sentier du Coudon"),
    ]);
    expect(routes.map((r) => r.name)).toEqual(["Sentier du Coudon"]);
  });
});
