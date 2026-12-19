// Source de positions interchangeable : navigateur sur le web, GPS natif
// Android (arrière-plan autorisé) dans l'application.
import { Capacitor, registerPlugin } from "@capacitor/core";
import type {
  BackgroundGeolocationPlugin,
  Location as NativeLocation,
} from "@capacitor-community/background-geolocation";

export interface LocationFix {
  lat: number;
  lon: number;
  ele?: number; // m
  accuracyM: number;
  timeMs: number;
}

export interface LocationError {
  kind: "denied" | "unavailable" | "timeout";
  message: string;
}

export interface LocationSource {
  start(
    onFix: (fix: LocationFix) => void,
    onError: (err: LocationError) => void
  ): Promise<void>;
  stop(): Promise<void>;
}

type NativePlugin = Pick<
  BackgroundGeolocationPlugin,
  "addWatcher" | "removeWatcher"
>;

const ERRORS: Record<number, LocationError> = {
  1: {
    kind: "denied",
    message: "Localisation refusée. Autorisez-la dans les réglages du navigateur.",
  },
  2: {
    kind: "unavailable",
    message:
      "Position introuvable. Vérifiez que la localisation du téléphone est activée.",
  },
  3: { kind: "timeout", message: "En attente du GPS…" },
};

export function createBrowserLocationSource(
  options: PositionOptions
): LocationSource {
  let watchId: number | null = null;

  const stop = async () => {
    if (watchId === null) return;
    navigator.geolocation.clearWatch(watchId);
    watchId = null;
  };

  return {
    async start(onFix, onError) {
      if (!navigator.geolocation) {
        onError(ERRORS[2]);
        return;
      }
      void stop(); // jamais deux écoutes en même temps
      watchId = navigator.geolocation.watchPosition(
        ({ coords, timestamp }) =>
          onFix({
            lat: coords.latitude,
            lon: coords.longitude,
            ele: coords.altitude ?? undefined,
            accuracyM: coords.accuracy,
            timeMs: timestamp,
          }),
        (err) => onError(ERRORS[err.code] ?? ERRORS[2]),
        { enableHighAccuracy: true, ...options }
      );
    },
    stop,
  };
}

function nativeError(err: unknown): LocationError {
  const source =
    typeof err === "object" && err !== null
      ? (err as { code?: unknown; message?: unknown })
      : {};
  const code = typeof source.code === "string" ? source.code : "";
  const message = typeof source.message === "string" ? source.message : "";
  if (code === "NOT_AUTHORIZED" && /disabled/i.test(message)) {
    return {
      kind: "unavailable",
      message:
        "Position introuvable. Activez la localisation dans les réglages du téléphone.",
    };
  }
  if (code === "NOT_AUTHORIZED") {
    return {
      kind: "denied",
      message:
        "Localisation refusée. Autorisez la position dans les réglages de l'application.",
    };
  }
  return {
    kind: "unavailable",
    message:
      "Position introuvable. Vérifiez que la localisation du téléphone est activée.",
  };
}

function nativePositionToFix(position: NativeLocation): LocationFix {
  const accuracy =
    typeof position.accuracy === "number" && Number.isFinite(position.accuracy)
      ? position.accuracy
      : 100;
  return {
    lat: position.latitude,
    lon: position.longitude,
    ele: position.altitude ?? undefined,
    accuracyM: accuracy,
    timeMs: position.time ?? Date.now(),
  };
}

/**
 * GPS Android en arrière-plan (service au premier plan + notification).
 * `backgroundMessage` est renseigné exprès : sans lui, Android arrête les
 * positions après quelques minutes écran éteint.
 */
export function createNativeLocationSource(
  plugin: NativePlugin = registerPlugin<BackgroundGeolocationPlugin>(
    "BackgroundGeolocation"
  )
): LocationSource {
  let watcherId: string | null = null;
  let generation = 0;

  const stop = async () => {
    generation++;
    const id = watcherId;
    watcherId = null;
    if (id) await plugin.removeWatcher({ id });
  };

  return {
    async start(onFix, onError) {
      await stop();
      const current = ++generation;
      try {
        const id = await plugin.addWatcher(
          {
            backgroundTitle: "Trail Navigator",
            backgroundMessage: "Enregistrement de votre sortie en cours",
            requestPermissions: true,
            stale: false,
            distanceFilter: 3,
          },
          (position, error) => {
            if (current !== generation) return;
            if (error) {
              onError(nativeError(error));
              return;
            }
            if (position) onFix(nativePositionToFix(position));
          }
        );
        if (current !== generation) {
          await plugin.removeWatcher({ id }); // arrêt demandé entre-temps
          return;
        }
        watcherId = id;
      } catch (err) {
        if (current === generation) onError(nativeError(err));
      }
    },
    stop,
  };
}

/** Vrai sur Android (application native), faux dans le navigateur. */
export function isLocationSupported(): boolean {
  return Capacitor.isNativePlatform() || Boolean(navigator.geolocation);
}

/** Source par défaut : GPS natif dans l'APK, géolocalisation du navigateur sinon. */
export function createLocationSource(options: PositionOptions): LocationSource {
  return Capacitor.isNativePlatform()
    ? createNativeLocationSource()
    : createBrowserLocationSource(options);
}
