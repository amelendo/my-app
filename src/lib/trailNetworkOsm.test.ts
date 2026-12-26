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
const pts2 = [
  { lat: 45.001, lon: 6 },
  { lat: 45.002, lon: 6 },
];

beforeEach(() => {
  trailData.fetchHikingAround.mockReset();
  trailData.fetchRoadsAround.mockReset();
  vi.unstubAllGlobals();
});

it("ajoute les relations OSM de randonnée aux parcours officiels", async () => {
  const lines: HikingLine[] = [{ id: "h1", name: "GR 51", points: pts }];
  trailData.fetchHikingAround.mockResolvedValue(lines);
  trailData.fetchRoadsAround.mockResolvedValue([] as RoadWay[]);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const decoded = decodeURIComponent(String(url));
      if (decoded.includes("relation")) {
        return {
          ok: true,
          json: async () => ({
            elements: [
              {
                type: "relation",
                id: 501,
                tags: { type: "route", route: "hiking", name: "Sentier du Coudon" },
                members: [
                  { type: "way", ref: 1, role: "", geometry: pts },
                  { type: "way", ref: 2, role: "", geometry: pts2 },
                ],
              },
            ],
          }),
        };
      }
      return {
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
      };
    })
  );

  const ways = await fetchTrailNetwork(bounds);
  expect(ways.map((w) => w.id)).toEqual(
    expect.arrayContaining([
      "official-h1",
      "official-osm-501-0",
      "official-osm-501-1",
      "osm-7",
    ])
  );
  expect(ways.find((w) => w.id === "official-osm-501-0")?.kind).toBe("official");
  expect(ways.find((w) => w.id === "official-osm-501-0")?.name).toBe(
    "Sentier du Coudon"
  );
});
