import { describe, expect, it } from "vitest";
import { computeNavInfo } from "@/utils/navigation";
import { METER } from "@/test/fakeGps";

const P = (m: number, cumDist = m / 1000) => ({ lat: 43 + m * METER, lon: 5.9, cumDist });

describe("computeNavInfo", () => {
  it("donne la distance restante", () => {
    const track = Array.from({ length: 101 }, (_, i) => P(i * 10));
    const nav = computeNavInfo(P(500), track);
    expect(nav?.remainingKm).toBeCloseTo(0.5, 2);
    expect(nav?.offTrack).toBe(false);
  });

  // LOT 1-G : GPX d'itinéraire avec des points espacés de 400 m
  it("n'annonce pas hors trace entre deux points éloignés", () => {
    const nav = computeNavInfo(P(200), [P(0), P(400), P(800)]);
    expect(nav?.offTrack).toBe(false);
    expect(nav?.remainingKm).toBeCloseTo(0.6, 1);
  });

  it("signale un vrai écart à la trace", () => {
    const track = Array.from({ length: 101 }, (_, i) => P(i * 10));
    const nav = computeNavInfo({ lat: 43 + 500 * METER, lon: 5.9 + 100 * METER * 1.37 }, track);
    expect(nav?.offTrack).toBe(true);
  });
});
