// Position affichée AVANT l'enregistrement : même imprécise, elle est montrée
// avec sa marge d'erreur. Pendant une course, c'est useTracker qui la fournit.
import { useEffect, useState } from "react";
import {
  createBrowserLocationSource,
  type LocationError,
} from "@/core/locationSource";

export interface LivePosition {
  lat: number;
  lon: number;
  accuracyM: number;
}

export interface GpsStatus {
  found: boolean;
  error: LocationError | null; // l'attente du GPS n'est pas une erreur
}

export function useLivePosition(
  enabled: boolean,
  onPosition: (p: LivePosition) => void
): GpsStatus {
  const [status, setStatus] = useState<GpsStatus>({ found: false, error: null });

  useEffect(() => {
    if (!enabled) return;
    const source = createBrowserLocationSource({
      timeout: 15000,
      maximumAge: 5000,
    });
    void source.start(
      ({ lat, lon, accuracyM }) => {
        setStatus((s) =>
          s.found && !s.error ? s : { found: true, error: null }
        );
        onPosition({ lat, lon, accuracyM });
      },
      (error) =>
        setStatus({
          found: false,
          error: error.kind === "timeout" ? null : error,
        })
    );
    return () => void source.stop();
  }, [enabled, onPosition]);

  return status;
}
