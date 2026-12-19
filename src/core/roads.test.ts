import { describe, expect, it } from "vitest";
import {
  buildOverpassQuery,
  buildRoadsWfsUrl,
  classifyHighway,
  classifyRoadNature,
  countRoads,
  parseOverpassRoads,
  parseRoadsWfs,
} from "@/core/roads";

describe("roads", () => {
  it("classe les natures BD TOPO", () => {
    expect(classifyRoadNature("Route à 1 chaussée")).toBe("road");
    expect(classifyRoadNature("Route empierrée")).toBe("road");
    expect(classifyRoadNature("Rond-point")).toBe("road");
    expect(classifyRoadNature("Sentier")).toBe("path");
    expect(classifyRoadNature("Chemin")).toBe("path");
    expect(classifyRoadNature("Escalier")).toBe("path");
    expect(classifyRoadNature("Type autoroutier")).toBeNull();
    expect(classifyRoadNature("Bretelle")).toBeNull();
    expect(classifyRoadNature(42)).toBeNull();
  });

  it("classe les tags highway OSM", () => {
    expect(classifyHighway("track")).toBe("road");
    expect(classifyHighway("path")).toBe("path");
    expect(classifyHighway("motorway")).toBeNull();
  });

  it("construit la requête WFS BD TOPO", () => {
    const url = buildRoadsWfsUrl({
      west: 6.84,
      south: 45.9,
      east: 6.9,
      north: 45.94,
    });
    expect(url).toContain("data.geopf.fr/wfs");
    expect(url).toContain("BDTOPO_V3%3Atroncon_de_route");
    expect(url).toContain("BBOX=45.900000,6.840000,45.940000,6.900000");
    expect(url).toContain("urn:ogc:def:crs:EPSG::4326");
    expect(url).toContain("nom_collaboratif_gauche");
  });

  it("lit les tronçons WFS (LineString et MultiLineString)", () => {
    const payload = {
      type: "FeatureCollection",
      features: [
        {
          id: "road.1",
          type: "Feature",
          properties: {
            nature: "Route à 1 chaussée",
            nom_collaboratif_gauche: "RTE DU MONT",
          },
          geometry: {
            type: "LineString",
            coordinates: [
              [6.84, 45.91, -1000],
              [6.84005, 45.91, -1000],
              [6.841, 45.911, -1000],
            ],
          },
        },
        {
          id: "road.2",
          type: "Feature",
          properties: { nature: "Sentier" },
          geometry: {
            type: "MultiLineString",
            coordinates: [
              [
                [6.85, 45.92],
                [6.8505, 45.9205],
              ],
            ],
          },
        },
        {
          id: "road.3",
          type: "Feature",
          properties: { nature: "Type autoroutier" },
          geometry: {
            type: "LineString",
            coordinates: [
              [6.86, 45.93],
              [6.861, 45.931],
            ],
          },
        },
      ],
    };
    const ways = parseRoadsWfs(payload, 15);
    expect(ways).toHaveLength(2);
    expect(ways[0].kind).toBe("road");
    expect(ways[0].name).toBe("RTE DU MONT");
    expect(ways[0].points).toHaveLength(2); // point intermédiaire trop proche
    expect(ways[1].kind).toBe("path");
    expect(ways[1].name).toBeUndefined();
    expect(countRoads(ways)).toEqual({ roads: 1, paths: 1, points: 4 });
  });

  it("lit une réponse Overpass de secours", () => {
    const query = buildOverpassQuery({
      west: 6.8,
      south: 45.8,
      east: 6.9,
      north: 45.9,
    });
    expect(query).toContain("[out:json]");
    expect(query).toContain("(45.800000,6.800000,45.900000,6.900000)");
    expect(query).toContain("out geom");

    const ways = parseOverpassRoads({
      elements: [
        {
          type: "way",
          id: 10,
          tags: { highway: "path", name: "Sentier du Lac" },
          geometry: [
            { lat: 45.9, lon: 6.86 },
            { lat: 45.9001, lon: 6.86 },
            { lat: 45.901, lon: 6.86 },
          ],
        },
        {
          type: "way",
          id: 11,
          tags: { highway: "motorway" },
          geometry: [
            { lat: 45.9, lon: 6.86 },
            { lat: 45.91, lon: 6.86 },
          ],
        },
        { type: "node", id: 12 },
      ],
    });
    expect(ways).toHaveLength(1);
    expect(ways[0]).toMatchObject({ id: "10", kind: "path", name: "Sentier du Lac" });
    expect(parseOverpassRoads(null)).toEqual([]);
  });
});
