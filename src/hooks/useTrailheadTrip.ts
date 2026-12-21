// Aller au départ : ouvre Google Maps vers le premier point de la trace,
// mémorise le trajet et propose « Démarrer la trace » dès le retour.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { App } from "@capacitor/app";
import { toast } from "sonner";
import type { LatLon } from "@/core/geoLines";
import {
  distanceToTrailheadM,
  googleMapsDirectionsUrl,
  isNearTrailhead,
  trailheadPoint,
} from "@/core/trailhead";
import {
  clearTrailheadTrip,
  loadTrailheadTrip,
  saveTrailheadTrip,
  tripMatchesTrailhead,
} from "@/lib/trailheadTrip";
import { trailNative } from "@/lib/nativePlugin";
import { errorMessage } from "@/utils/errorMessage";

export interface TrailheadControls {
  start: LatLon | null;
  distanceM: number | null;
  atTrailhead: boolean;
  returned: boolean;
  go: () => void;
  dismiss: () => void;
}

function openDirectionsWeb(url: string): void {
  // Sans « noopener » dans les options : window.open renverrait toujours null
  // et on naviguerait aussi dans l'onglet courant. On coupe le lien ensuite.
  const opened = window.open(url, "_blank");
  if (opened) {
    try {
      opened.opener = null;
    } catch {
      // fenêtre déjà isolée par le navigateur
    }
    return;
  }
  window.location.assign(url);
}

export function useTrailheadTrip(
  track: readonly LatLon[],
  position: LatLon | null
): TrailheadControls {
  const start = useMemo(() => trailheadPoint(track), [track]);
  const [returned, setReturned] = useState(false);
  const [hasTrip, setHasTrip] = useState(false);
  const leftApp = useRef(false);

  // Retour sur la trace : aller encore valide pour ce départ (application
  // restée ouverte ou relancée après avoir été fermée par Android).
  useEffect(() => {
    leftApp.current = false;
    if (!start) {
      setHasTrip(false);
      setReturned(false);
      return;
    }
    const stored = loadTrailheadTrip();
    const pending = stored !== null && tripMatchesTrailhead(stored, start);
    if (!pending) clearTrailheadTrip();
    setHasTrip(pending);
    setReturned(pending);
  }, [start]);

  // L'application passe en arrière-plan (Google Maps) puis revient au premier plan.
  useEffect(() => {
    if (!hasTrip) return;
    const leave = () => {
      leftApp.current = true;
    };
    const back = () => {
      if (!leftApp.current) return;
      leftApp.current = false;
      setReturned(true);
    };
    let cancelled = false;
    let removeAppListener: (() => void) | undefined;
    void App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) back();
      else leave();
    }).then((handle) => {
      if (cancelled) void handle.remove();
      else removeAppListener = () => void handle.remove();
    });
    const onVisibility = () => {
      if (document.hidden) leave();
      else back();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      removeAppListener?.();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [hasTrip]);

  const dismiss = useCallback(() => {
    leftApp.current = false;
    setHasTrip(false);
    setReturned(false);
    clearTrailheadTrip();
  }, []);

  const go = useCallback(() => {
    if (!start) return;
    const trip = { lat: start.lat, lon: start.lon, atMs: Date.now() };
    saveTrailheadTrip(trip);
    setHasTrip(true);
    setReturned(false);
    leftApp.current = true;
    const native = trailNative();
    if (native) {
      void native
        .openDirections({ lat: start.lat, lon: start.lon })
        .catch((err) => {
          leftApp.current = false;
          setHasTrip(false);
          clearTrailheadTrip();
          toast.error(
            errorMessage(err, "Ouverture de Google Maps impossible.")
          );
        });
    } else {
      openDirectionsWeb(googleMapsDirectionsUrl(start));
    }
    toast.info(
      "Google Maps vous guide jusqu'au départ. Revenez dans Trail Navigator pour démarrer la trace.",
      { duration: 6000 }
    );
  }, [start]);

  const distanceM =
    start && position ? distanceToTrailheadM(position, start) : null;

  return {
    start,
    distanceM,
    atTrailhead: distanceM !== null && isNearTrailhead(distanceM),
    returned,
    go,
    dismiss,
  };
}
