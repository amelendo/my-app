import { describe, expect, it } from "vitest";
import { parseHikingRoutes } from "@/core/hikingRoutes";

function feature(id: string, name: string, nature?: string) {
  return {
    id,
    properties: {
      toponyme: name,
      ...(nature ? { nature } : {}),
    },
    geometry: {
      type: "LineString",
      coordinates: [
        [6.86, 45.9],
        [6.861, 45.901],
      ],
    },
  };
}

describe("parseHikingRoutes : itinéraires pédestres", () => {
  it("garde les itinéraires pédestres et sans nature, ignore vélo et équestre", () => {
    const lines = parseHikingRoutes(
      {
        features: [
          feature("pedestre", "GR 51", "Itinéraire de randonnée pédestre"),
          feature("velo", "Ev8 : la Méditerranée à Vélo", "Itinéraire cyclable"),
          feature("equestre", "Chemin des crinières", "Itinéraire équestre"),
          feature("inconnu", "Sentier sans nature"),
        ],
      },
      15
    );
    expect(lines.map((line) => line.name)).toEqual([
      "GR 51",
      "Sentier sans nature",
    ]);
  });
});
