import { describe, expect, it } from "vitest";
import { totalsFor } from "@/core/runStats";

describe("totaux des sorties", () => {
  it("retourne des zéros sans sortie", () => {
    expect(totalsFor([])).toEqual({
      count: 0,
      distanceKm: 0,
      elevationM: 0,
      durationS: 0,
    });
  });

  it("additionne distance, dénivelé et durée", () => {
    expect(
      totalsFor([
        { distanceKm: 12.5, elevationM: 800, durationS: 7200 },
        { distanceKm: 7.25, elevationM: 450.4, durationS: 3600 },
      ])
    ).toEqual({
      count: 2,
      distanceKm: 19.75,
      elevationM: 1250.4,
      durationS: 10800,
    });
  });

  it("ignore les valeurs absentes, négatives ou non finies sans perdre la sortie", () => {
    expect(
      totalsFor([
        { distanceKm: null, elevationM: undefined, durationS: null },
        { distanceKm: -5, elevationM: Number.NaN, durationS: 100 },
        { distanceKm: 3, elevationM: 120, durationS: Number.POSITIVE_INFINITY },
      ])
    ).toEqual({
      count: 3,
      distanceKm: 3,
      elevationM: 120,
      durationS: 100,
    });
  });
});
