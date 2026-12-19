// Distance immédiate du tracé et dénivelé estimé, recalculés à chaque portion
// ajoutée (altitudes Open-Meteo, avec un court délai pour grouper les clics).
import { useEffect, useMemo, useState } from "react";
import type { LatLon } from "@/core/geoLines";
import {
  computeRouteStats,
  sampleRoutePoints,
  type RouteStats,
} from "@/core/routeStats";
import { fetchElevations } from "@/lib/elevationApi";

export type ElevationStatus = "idle" | "loading" | "ready" | "error";

interface ElevationState {
  samples: LatLon[];
  values: Array<number | null>;
}

const DEBOUNCE_MS = 350;
const NO_ELEVATIONS: Array<number | null> = [];

export function useRouteElevation(points: LatLon[]): {
  stats: RouteStats;
  status: ElevationStatus;
  elevationSamples: Array<number | null>;
} {
  const samples = useMemo(() => sampleRoutePoints(points), [points]);
  const [state, setState] = useState<ElevationState | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (samples.length < 2) {
      setState(null);
      setFailed(false);
      return;
    }
    let cancelled = false;
    setFailed(false);
    const timer = setTimeout(() => {
      fetchElevations(samples)
        .then((values) => {
          if (!cancelled) setState({ samples, values });
        })
        .catch(() => {
          if (!cancelled) setFailed(true);
        });
    }, DEBOUNCE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [samples]);

  const ready = state !== null && state.samples === samples;
  const values = ready && state ? state.values : NO_ELEVATIONS;
  const stats = useMemo(
    () => computeRouteStats(points, values),
    [points, values]
  );

  const status: ElevationStatus =
    samples.length < 2
      ? "idle"
      : ready
      ? "ready"
      : failed
      ? "error"
      : "loading";

  return { stats, status, elevationSamples: values };
}
