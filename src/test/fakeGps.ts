import { vi } from "vitest";

/** Faux GPS : installe navigator.geolocation et permet d'émettre des positions. */
export function installFakeGps() {
  let onPosition: PositionCallback | null = null;
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: {
      watchPosition: vi.fn((cb: PositionCallback) => {
        onPosition = cb;
        return 1;
      }),
      clearWatch: vi.fn(() => {
        onPosition = null;
      }),
      getCurrentPosition: vi.fn(),
    },
  });
  return {
    emit(lat: number, lon: number, opts: { ele?: number; t?: number; accuracy?: number } = {}) {
      onPosition?.({
        coords: {
          latitude: lat,
          longitude: lon,
          altitude: opts.ele ?? null,
          accuracy: opts.accuracy ?? 5,
        },
        timestamp: opts.t ?? Date.now(),
      } as GeolocationPosition);
    },
  };
}

/** 1 mètre vers le nord, en degrés de latitude. */
export const METER = 1 / 111_195;
