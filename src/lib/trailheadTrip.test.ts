import { beforeEach, expect, it } from "vitest";
import {
  clearTrailheadTrip,
  loadTrailheadTrip,
  saveTrailheadTrip,
  TRAILHEAD_TRIP_KEY,
  TRAILHEAD_TRIP_TTL_MS,
  tripMatchesTrailhead,
} from "@/lib/trailheadTrip";

const NOW = 1_760_000_000_000;

beforeEach(() => {
  localStorage.clear();
});

it("enregistre et relit un aller vers le départ", () => {
  saveTrailheadTrip({ lat: 43.17422, lon: 5.57602, atMs: NOW });
  expect(loadTrailheadTrip(NOW + 1000)).toEqual({
    lat: 43.17422,
    lon: 5.57602,
    atMs: NOW,
  });
});

it("oublie un aller périmé ou illisible", () => {
  saveTrailheadTrip({ lat: 43.17422, lon: 5.57602, atMs: NOW });
  expect(loadTrailheadTrip(NOW + TRAILHEAD_TRIP_TTL_MS + 1)).toBeNull();

  localStorage.setItem(TRAILHEAD_TRIP_KEY, "{oups");
  expect(loadTrailheadTrip(NOW)).toBeNull();

  localStorage.setItem(
    TRAILHEAD_TRIP_KEY,
    JSON.stringify({ lat: "43", lon: 5.57, atMs: NOW })
  );
  expect(loadTrailheadTrip(NOW)).toBeNull();
});

it("vérifie que l'aller correspond au départ de la trace", () => {
  const trip = { lat: 43.17422, lon: 5.57602, atMs: NOW };
  expect(tripMatchesTrailhead(trip, { lat: 43.17422, lon: 5.57602 })).toBe(
    true
  );
  expect(tripMatchesTrailhead(trip, { lat: 43.17422, lon: 5.58602 })).toBe(
    false
  );
});

it("efface l'aller enregistré", () => {
  saveTrailheadTrip({ lat: 43.17422, lon: 5.57602, atMs: NOW });
  clearTrailheadTrip();
  expect(loadTrailheadTrip(NOW)).toBeNull();
});
