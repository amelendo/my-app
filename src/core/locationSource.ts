// Source de positions interchangeable : navigateur ici, GPS natif Android plus tard.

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
