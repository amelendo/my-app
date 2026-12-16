// Position affichée AVANT l'enregistrement : même imprécise, elle est montrée
// avec sa marge d'erreur. Pendant une course, c'est useTracker qui la fournit.
import { useEffect, useState } from "react";

export interface LivePosition {
  lat: number;
  lon: number;
  accuracyM: number;
}

export type GpsStatus = "searching" | "ok" | "denied" | "unavailable";

export function useLivePosition(
  enabled: boolean,
  onPosition: (p: LivePosition) => void
): GpsStatus {
  const [status, setStatus] = useState<GpsStatus>("searching");

  useEffect(() => {
    if (!enabled) return;
    if (!navigator.geolocation) {
      setStatus("unavailable");
      return;
    }
    const id = navigator.geolocation.watchPosition(
      ({ coords }) => {
        setStatus("ok");
        onPosition({
          lat: coords.latitude,
          lon: coords.longitude,
          accuracyM: coords.accuracy,
        });
      },
      (err) =>
        setStatus(
          err.code === 1 // PERMISSION_DENIED
            ? "denied"
            : err.code === 2 // POSITION_UNAVAILABLE
            ? "unavailable"
            : "searching"
        ),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled, onPosition]);

  return status;
}
