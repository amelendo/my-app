import { describe, expect, it } from "vitest";
import {
  googleMapsDirectionsUrl,
  isNearTrailhead,
  TRAILHEAD_NEAR_M,
  trailheadPoint,
} from "@/core/trailhead";

describe("trailhead", () => {
  it("prend le premier point valide de la trace", () => {
    expect(
      trailheadPoint([
        { lat: 43.21, lon: 5.58 },
        { lat: 43.22, lon: 5.59 },
      ])
    ).toEqual({ lat: 43.21, lon: 5.58 });
    expect(
      trailheadPoint([
        { lat: Number.NaN, lon: 5.58 },
        { lat: 43.22, lon: 5.59 },
      ])
    ).toEqual({ lat: 43.22, lon: 5.59 });
    expect(trailheadPoint([])).toBeNull();
  });

  it("construit le lien d'itinéraire Google Maps vers le départ", () => {
    expect(googleMapsDirectionsUrl({ lat: 43.17422, lon: 5.57602 })).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=43.174220,5.576020"
    );
    expect(googleMapsDirectionsUrl({ lat: -33.86, lon: 151.2 })).toBe(
      "https://www.google.com/maps/dir/?api=1&destination=-33.860000,151.200000"
    );
  });

  it("signale le départ à moins de 40 m", () => {
    expect(TRAILHEAD_NEAR_M).toBe(40);
    expect(isNearTrailhead(0)).toBe(true);
    expect(isNearTrailhead(39)).toBe(true);
    expect(isNearTrailhead(40)).toBe(true);
    expect(isNearTrailhead(40.5)).toBe(false);
  });
});
