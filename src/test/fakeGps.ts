import { vi } from "vitest";

/** Faux GPS : installe navigator.geolocation et permet d'émettre des positions. */
export function installFakeGps() {
  const watches = new Map<number, PositionCallback>();
  let nextId = 1;
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      watchPosition: vi.fn((cb: PositionCallback) => {
        watches.set(nextId, cb);
        return nextId++;
      }),
      clearWatch: vi.fn((id: number) => {
        watches.delete(id);
      }),
      getCurrentPosition: vi.fn(),
    },
  });
  return {
    emit(lat: number, lon: number, opts: { ele?: number; t?: number; accuracy?: number } = {}) {
      const position = {
        coords: {
          latitude: lat,
          longitude: lon,
          altitude: opts.ele ?? null,
          accuracy: opts.accuracy ?? 5,
        },
        timestamp: opts.t ?? Date.now(),
      } as GeolocationPosition;
      [...watches.values()].forEach((cb) => cb(position));
    },
  };
}

/** 1 mètre vers le nord, en degrés de latitude. */
export const METER = 1 / 111_195;
