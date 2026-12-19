import { describe, expect, it } from "vitest";
import { formatTimeHHMM, parseStartTimeToday } from "@/core/weather";
import { splitBounds } from "@/core/geoLines";

describe("weather : heure de départ saisie", () => {
  const now = new Date(2026, 11, 17, 9, 30, 15).getTime();

  it("formate une heure au format HH:MM", () => {
    expect(formatTimeHHMM(new Date(2026, 11, 17, 7, 5).getTime())).toBe("07:05");
    expect(formatTimeHHMM(new Date(2026, 11, 17, 15, 0).getTime())).toBe("15:00");
  });

  it("lit une heure saisie pour aujourd'hui", () => {
    expect(parseStartTimeToday("06:45", now)).toBe(
      new Date(2026, 11, 17, 6, 45, 0, 0).getTime()
    );
    expect(parseStartTimeToday("7:05", now)).toBe(
      new Date(2026, 11, 17, 7, 5, 0, 0).getTime()
    );
    expect(parseStartTimeToday("", now)).toBeNull();
    expect(parseStartTimeToday("25:00", now)).toBeNull();
    expect(parseStartTimeToday("abc", now)).toBeNull();
  });
});

describe("geoLines : découpage en tuiles WFS", () => {
  it("garde un petit rectangle en une seule tuile", () => {
    const box = { west: 6.8, east: 6.9, south: 45.8, north: 45.9 };
    expect(splitBounds(box, 0.12, 16)).toEqual([box]);
  });

  it("découpe un grand rectangle sans trou ni dépassement", () => {
    const box = { west: 6.6, east: 7.2, south: 45.8, north: 46.1 };
    const cells = splitBounds(box, 0.12, 16);
    expect(cells.length).toBeGreaterThan(1);
    expect(cells.length).toBeLessThanOrEqual(16);
    const area = cells.reduce(
      (sum, c) => sum + (c.east - c.west) * (c.north - c.south),
      0
    );
    expect(area).toBeCloseTo(
      (box.east - box.west) * (box.north - box.south),
      8
    );
    const west = Math.min(...cells.map((c) => c.west));
    const east = Math.max(...cells.map((c) => c.east));
    const south = Math.min(...cells.map((c) => c.south));
    const north = Math.max(...cells.map((c) => c.north));
    expect({ west, east, south, north }).toEqual({
      west: box.west,
      east: box.east,
      south: box.south,
      north: box.north,
    });
  });
});
