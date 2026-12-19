import { describe, expect, it } from "vitest";
import {
  buildHikingWfsUrl,
  parseHikingRoutes,
} from "@/core/hikingRoutes";

describe("hikingRoutes", () => {
  it("construit la requête WFS des itinéraires pédestres", () => {
    const url = buildHikingWfsUrl({
      west: 6.84,
      south: 45.9,
      east: 6.9,
      north: 45.94,
    });
    expect(url).toContain("BDTOPO_V3%3Aitineraire_autre");
    expect(url).toContain("BBOX=45.900000,6.840000,45.940000,6.900000");
    expect(url).toContain("COUNT=1500");
  });

  it("lit une FeatureCollection WFS MultiLineString", () => {
    const lines = parseHikingRoutes(
      {
        features: [
          {
            id: "iti.1",
            properties: { toponyme: "Tour du Mont Blanc" },
            geometry: {
              type: "MultiLineString",
              coordinates: [
                [
                  [6.86, 45.9],
                  [6.861, 45.901],
                ],
                [
                  [6.87, 45.91],
                  [6.871, 45.911],
                  [6.872, 45.912],
                ],
              ],
            },
          },
          {
            id: "iti.2",
            properties: { toponyme: null, numero: "GR 5" },
            geometry: {
              type: "LineString",
              coordinates: [
                [6.88, 45.92],
                [6.881, 45.921],
              ],
            },
          },
          {
            properties: { toponyme: "Invalide" },
            geometry: { type: "Point", coordinates: [6.8, 45.9] },
          },
        ],
      },
      15
    );
    expect(lines).toHaveLength(3);
    expect(lines[0].name).toBe("Tour du Mont Blanc");
    expect(lines[1].id).toBe("iti.1-1");
    expect(lines[2].name).toBe("GR 5");
    expect(parseHikingRoutes({})).toEqual([]);
  });
});
