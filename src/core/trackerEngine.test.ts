import { describe, expect, it } from "vitest";
import * as engine from "@/core/trackerEngine";
import { METER } from "@/test/fakeGps";

const T0 = 1_760_000_000_000;
const fix = (meters: number, s: number, extra = {}) => ({
  lat: 43 + meters * METER,
  lon: 5.9,
  accuracyM: 5,
  timeMs: T0 + s * 1000,
  ...extra,
});

describe("trackerEngine", () => {
  it("ne compte ni la distance ni le temps d'une pause", () => {
    const run = engine.start(T0);
    for (let i = 0; i <= 10; i++) engine.addFix(run, fix(i * 3, i));
    const before = run.distanceKm;
    engine.pause(run, T0 + 10_000);
    expect(engine.addFix(run, fix(500, 300))).toBe("paused");
    engine.resume(run, T0 + 600_000);
    engine.addFix(run, fix(1000, 600));
    expect(run.distanceKm).toBe(before);
    expect(engine.stats(run, T0 + 605_000).movingMs).toBe(15_000);
  });

  it("signale sans l'enregistrer une position imprécise", () => {
    const run = engine.start(T0);
    expect(engine.addFix(run, fix(0, 0, { accuracyM: 80 }))).toBe("weak");
    expect(run.points).toHaveLength(0);
  });

  it("filtre le bruit d'altitude et compte une vraie montée", () => {
    const run = engine.start(T0);
    for (let i = 0; i < 50; i++)
      engine.addFix(run, fix(i * 3, i, { ele: 100 + (i % 2) * 2 }));
    expect(run.elevation.gainM).toBe(0);
    for (let i = 0; i < 50; i++)
      engine.addFix(run, fix(150 + i * 3, 50 + i, { ele: 100 + i * 2 }));
    expect(run.elevation.gainM).toBeGreaterThan(90);
  });

  it("retrouve distance, D+ et heure de départ après une interruption", () => {
    const run = engine.start(T0);
    for (let i = 0; i < 200; i++)
      engine.addFix(run, fix(i * 3, i, { ele: 100 + i }));
    const back = engine.restore(run.points, T0 + 900_000);
    expect(back.distanceKm).toBeCloseTo(run.distanceKm, 9);
    expect(back.elevation.gainM).toBeCloseTo(run.elevation.gainM, 9);
    expect(back.startedAtMs).toBe(T0);
    expect(back.movingMs).toBe(199_000);
    engine.addFix(back, fix(2000, 900)); // déplacement pendant l'interruption
    expect(back.distanceKm).toBeCloseTo(run.distanceKm, 9);
  });
});
