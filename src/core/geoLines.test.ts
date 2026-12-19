import { describe, expect, it } from "vitest";
import {
  boundsAroundPoint,
  boundsAroundPoints,
  boundsContain,
  boundsCover,
  expandBounds,
  lineLengthM,
  simplifyLine,
  type GeoBounds,
} from "@/core/geoLines";

const BOX: GeoBounds = { west: 2, east: 3, south: 45, north: 46 };

describe("geoLines", () => {
  it("agrandit un rectangle en kilomètres", () => {
    const e = expandBounds(BOX, 1);
    expect(e.west).toBeLessThan(2);
    expect(e.east).toBeGreaterThan(3);
    expect(e.south).toBeLessThan(45);
    expect(e.north).toBeGreaterThan(46);
    // ~1 km en latitude ≈ 0,009°
    expect(45 - e.south).toBeCloseTo(0.00904, 4);
    expect(boundsContain(e, { lat: 45, lon: 2 })).toBe(true);
  });

  it("englobe des points avec une marge", () => {
    const b = boundsAroundPoints(
      [
        { lat: 45, lon: 2 },
        { lat: 46, lon: 3 },
      ],
      2
    )!;
    expect(b.south).toBeLessThan(45);
    expect(b.north).toBeGreaterThan(46);
    expect(boundsContain(b, { lat: 46.01, lon: 3.01 })).toBe(true);
    expect(boundsAroundPoints([], 2)).toBeNull();
  });

  it("construit un carré autour d'un point", () => {
    const b = boundsAroundPoint({ lat: 45, lon: 6 }, 3);
    expect(boundsContain(b, { lat: 45, lon: 6 })).toBe(true);
    expect(boundsContain(b, { lat: 45.01, lon: 6 })).toBe(true);
  });

  it("teste la marge et la couverture d'un rectangle", () => {
    const p = { lat: 45 - 0.005, lon: 2 };
    expect(boundsContain(BOX, p)).toBe(false);
    expect(boundsContain(BOX, p, 1)).toBe(true);
    expect(
      boundsCover(BOX, { west: 2.1, east: 2.9, south: 45.1, north: 45.9 })
    ).toBe(true);
    expect(boundsCover(BOX, { west: 1, east: 3, south: 45, north: 46 })).toBe(
      false
    );
  });

  it("simplifie une ligne en gardant les extrémités", () => {
    // ~5 m, ~22 m, ~44 m vers le nord
    const line = [
      { lat: 45, lon: 6 },
      { lat: 45.00005, lon: 6 },
      { lat: 45.0002, lon: 6 },
      { lat: 45.0004, lon: 6 },
    ];
    const s = simplifyLine(line, 15);
    expect(s).toHaveLength(3);
    expect(s[0]).toBe(line[0]);
    expect(s[s.length - 1]).toBe(line[3]);
    expect(simplifyLine(line.slice(0, 2), 15)).toHaveLength(2);
    expect(lineLengthM(line)).toBeCloseTo(44.5, 0);
  });
});
