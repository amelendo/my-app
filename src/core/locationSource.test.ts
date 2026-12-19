import { describe, expect, it, vi } from "vitest";
import type { BackgroundGeolocationPlugin } from "@capacitor-community/background-geolocation";
import {
  createNativeLocationSource,
  type LocationError,
  type LocationFix,
} from "@/core/locationSource";

type NativePlugin = Pick<
  BackgroundGeolocationPlugin,
  "addWatcher" | "removeWatcher"
>;

type WatcherCallback = Parameters<BackgroundGeolocationPlugin["addWatcher"]>[1];

function fakeNativePlugin() {
  let options: Parameters<BackgroundGeolocationPlugin["addWatcher"]>[0] | null =
    null;
  let callback: WatcherCallback | null = null;
  const removeWatcher = vi.fn(async (_options: { id: string }) => {});
  const addWatcher = vi.fn(
    async (
      watcherOptions: Parameters<BackgroundGeolocationPlugin["addWatcher"]>[0],
      watcherCallback: WatcherCallback
    ) => {
      options = watcherOptions;
      callback = watcherCallback;
      return "watcher-1";
    }
  );
  const plugin: NativePlugin = { addWatcher, removeWatcher };
  return {
    plugin,
    addWatcher,
    removeWatcher,
    get options() {
      return options;
    },
    emit(
      position?: Parameters<WatcherCallback>[0],
      error?: Parameters<WatcherCallback>[1]
    ) {
      callback?.(position, error);
    },
  };
}

const position: Parameters<WatcherCallback>[0] = {
  latitude: 45.12,
  longitude: 6.34,
  accuracy: 4,
  altitude: 1200,
  altitudeAccuracy: 3,
  simulated: false,
  bearing: null,
  speed: null,
  time: 1_760_000_000_000,
};

describe("createNativeLocationSource", () => {
  it("demande le suivi en arrière-plan avec les réglages du lot 3", async () => {
    const fake = fakeNativePlugin();
    const source = createNativeLocationSource(fake.plugin);
    await source.start(vi.fn(), vi.fn());
    expect(fake.options).toMatchObject({
      backgroundTitle: "Trail Navigator",
      backgroundMessage: expect.any(String),
      requestPermissions: true,
      stale: false,
      distanceFilter: 3,
    });
    expect(fake.options?.backgroundMessage).not.toBe("");
  });

  it("convertit une position native en point utilisable", async () => {
    const fake = fakeNativePlugin();
    const source = createNativeLocationSource(fake.plugin);
    const onFix = vi.fn<(fix: LocationFix) => void>();
    await source.start(onFix, vi.fn());
    fake.emit(position);
    expect(onFix).toHaveBeenCalledWith({
      lat: 45.12,
      lon: 6.34,
      ele: 1200,
      accuracyM: 4,
      timeMs: 1_760_000_000_000,
    });
  });

  it("supporte l'absence d'altitude et d'heure", async () => {
    const fake = fakeNativePlugin();
    const source = createNativeLocationSource(fake.plugin);
    const onFix = vi.fn<(fix: LocationFix) => void>();
    await source.start(onFix, vi.fn());
    const before = Date.now();
    fake.emit({ ...position, altitude: null, time: null });
    const fix = onFix.mock.calls[0][0];
    expect(fix.ele).toBeUndefined();
    expect(fix.timeMs).toBeGreaterThanOrEqual(before);
  });

  it("signale un refus d'autorisation de localisation", async () => {
    const fake = fakeNativePlugin();
    const source = createNativeLocationSource(fake.plugin);
    const onError = vi.fn<(error: LocationError) => void>();
    await source.start(vi.fn(), onError);
    fake.emit(undefined, {
      name: "Error",
      message: "User denied location permission",
      code: "NOT_AUTHORIZED",
    });
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "denied" })
    );
    expect(onError.mock.calls[0][0].message).toContain("refusée");
  });

  it("distingue une localisation du téléphone désactivée", async () => {
    const fake = fakeNativePlugin();
    const source = createNativeLocationSource(fake.plugin);
    const onError = vi.fn<(error: LocationError) => void>();
    await source.start(vi.fn(), onError);
    fake.emit(undefined, {
      name: "Error",
      message: "Location services disabled.",
      code: "NOT_AUTHORIZED",
    });
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "unavailable" })
    );
  });

  it("retire le guetteur natif à l'arrêt", async () => {
    const fake = fakeNativePlugin();
    const source = createNativeLocationSource(fake.plugin);
    await source.start(vi.fn(), vi.fn());
    await source.stop();
    expect(fake.removeWatcher).toHaveBeenCalledWith({ id: "watcher-1" });
    await source.stop(); // sans effet une deuxième fois
    expect(fake.removeWatcher).toHaveBeenCalledTimes(1);
  });
});
