// Préférence de fond de carte et de calques, mémorisée sur l'appareil.
import { useCallback, useState } from "react";
import { loadMapPrefs, saveMapPrefs, type MapPrefs } from "@/lib/mapPrefs";

export function useMapPrefs(): [MapPrefs, (prefs: MapPrefs) => void] {
  const [prefs, setPrefsState] = useState<MapPrefs>(() => loadMapPrefs());
  const setPrefs = useCallback((next: MapPrefs) => {
    setPrefsState(next);
    saveMapPrefs(next);
  }, []);
  return [prefs, setPrefs];
}
