import { beforeEach, expect, it, vi } from "vitest";
import type { HikingLine } from "@/core/hikingRoutes";
import type { RoadWay } from "@/core/roads";

const trailData = vi.hoisted(() => ({
  fetchHikingAround: vi.fn(),
  fetchRoadsAround: vi.fn(),
}));
vi.mock("@/lib/trailData", () => trailData);

import { fetchTrailNetwork } from "@/lib/trailNetworkData";

const bounds = { west: 5.9, east: 6.0, south: 45.0, north: 45.1 };
const pts = [
  { lat: 45, lon: 6 },
  { lat: 45.001, lon: 6 },
];

beforeEach(() => {
  trailData.fetchHikingAround.mockReset();
  trailData.fetchRoadsAround.mockReset();
  vi.unstubAllGlobals();
});

it("combine itinéraires officiels et chemins OSM", async () => {
  const lines: HikingLine[] = [{ id: "h1", name: "GR 51", points: pts }];
  trailData.fetchHikingAround.mockResolvedValue(lines);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        elements: [
          {
            type: "way",
            id: 7,
            tags: { highway: "path", name: "Chemin du lac" },
            geometry: pts,
          },
        ],
      }),
    })
  );
  const ways = await fetchTrailNetwork(bounds);
  expect(ways.map((w) => w.id)).toEqual(
    expect.arrayContaining(["official-h1", "osm-7"])
  );
  expect(ways.find((w) => w.id === "official-h1")?.kind).toBe("official");
  expect(ways.find((w) => w.id === "osm-7")?.name).toBe("Chemin du lac");
});

it("bascule sur les sentiers BD TOPO si Overpass échoue", async () => {
  trailData.fetchHikingAround.mockResolvedValue([]);
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("hors ligne")));
  const roads: RoadWay[] = [{ id: "s1", kind: "path", points: pts }];
  trailData.fetchRoadsAround.mockResolvedValue(roads);
  const ways = await fetchTrailNetwork(bounds);
  expect(ways).toHaveLength(1);
  expect(ways[0].id).toBe("road-s1");
  expect(ways[0].lowTraffic).toBe(true);
  expect(trailData.fetchRoadsAround).toHaveBeenCalledWith(bounds);
});

it("ajoute les sentiers BD TOPO même quand OSM répond", async () => {
  trailData.fetchHikingAround.mockResolvedValue([]);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        elements: [
          {
            type: "way",
            id: 8,
            tags: { highway: "path", name: "Chemin OSM" },
            geometry: pts,
          },
        ],
      }),
    })
  );
  const roads: RoadWay[] = [{ id: "s2", kind: "path", points: pts }];
  trailData.fetchRoadsAround.mockResolvedValue(roads);

  const ways = await fetchTrailNetwork(bounds);
  expect(ways.map((w) => w.id)).toEqual(
    expect.arrayContaining(["osm-8", "road-s2"])
  );
});

it("échoue si aucune source ne répond", async () => {
  trailData.fetchHikingAround.mockRejectedValue(new Error("WFS indisponible"));
  trailData.fetchRoadsAround.mockRejectedValue(new Error("BD TOPO indisponible"));
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("hors ligne")));
  await expect(fetchTrailNetwork(bounds)).rejects.toThrow();
});
