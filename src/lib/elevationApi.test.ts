import { beforeEach, expect, it, vi } from "vitest";
import type { LatLon } from "@/core/geoLines";
import {
  buildElevationUrl,
  clearElevationCache,
  fetchElevations,
} from "@/lib/elevationApi";

beforeEach(() => {
  clearElevationCache();
  vi.unstubAllGlobals();
});

function okResponse(values: number[]) {
  return {
    ok: true,
    json: async () => ({ elevation: values }),
  };
}

it("construit l'URL Open-Meteo avec les coordonnées arrondies", () => {
  const url = buildElevationUrl([
    { lat: 45.123456, lon: 6.987654 },
    { lat: 45.2, lon: 6.9 },
  ]);
  expect(url).toContain("https://api.open-meteo.com/v1/elevation?");
  expect(url).toContain("latitude=45.1235,45.2000");
  expect(url).toContain("longitude=6.9877,6.9000");
});

it("découpe en lots de 100 points et conserve l'ordre", async () => {
  const points: LatLon[] = [];
  for (let i = 0; i < 150; i++) points.push({ lat: 45 + i / 1000, lon: 6 });
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      okResponse(Array.from({ length: 100 }, (_, i) => 1000 + i))
    )
    .mockResolvedValueOnce(
      okResponse(Array.from({ length: 50 }, (_, i) => 2000 + i))
    );
  vi.stubGlobal("fetch", fetchMock);
  const elevations = await fetchElevations(points);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(elevations).toHaveLength(150);
  expect(elevations[0]).toBe(1000);
  expect(elevations[99]).toBe(1099);
  expect(elevations[100]).toBe(2000);
  expect(elevations[149]).toBe(2049);
});

it("réutilise le cache et ne demande que les nouveaux points", async () => {
  const points: LatLon[] = [
    { lat: 45.1, lon: 6.1 },
    { lat: 45.2, lon: 6.2 },
  ];
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(okResponse([1200, 1300]))
    .mockResolvedValueOnce(okResponse([1400]));
  vi.stubGlobal("fetch", fetchMock);
  const first = await fetchElevations(points);
  const second = await fetchElevations(points);
  expect(first).toEqual([1200, 1300]);
  expect(second).toEqual([1200, 1300]);
  expect(fetchMock).toHaveBeenCalledTimes(1);

  const mixed = await fetchElevations([points[0], { lat: 45.3, lon: 6.3 }]);
  expect(mixed).toEqual([1200, 1400]);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  const secondUrl = String(fetchMock.mock.calls[1][0]);
  expect(secondUrl).toContain("latitude=45.3000");
  expect(secondUrl).not.toContain("45.1000");
});

it("échoue clairement si un lot ne répond pas", async () => {
  const points: LatLon[] = [];
  for (let i = 0; i < 120; i++) points.push({ lat: 45 + i / 1000, lon: 6 });
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(okResponse(Array.from({ length: 100 }, () => 500)))
    .mockResolvedValueOnce({ ok: false, status: 503 });
  vi.stubGlobal("fetch", fetchMock);
  await expect(fetchElevations(points)).rejects.toThrow(/503/);
});

it("rejette une réponse incohérente", async () => {
  const points: LatLon[] = [
    { lat: 45.1, lon: 6.1 },
    { lat: 45.2, lon: 6.2 },
  ];
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ elevation: [1] }),
    })
  );
  await expect(fetchElevations(points)).rejects.toThrow();
});
