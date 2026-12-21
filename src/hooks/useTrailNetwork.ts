// Réseau de sentiers chargé autour de la zone visible du planificateur.
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import type { GeoBounds } from "@/core/geoLines";
import { buildTrailGraph, type TrailGraph } from "@/core/routeRouter";
import { isNetworkSpanTooLarge, type TrailWay } from "@/core/trailNetwork";
import { fetchTrailNetwork } from "@/lib/trailNetworkData";
import { errorMessage } from "@/utils/errorMessage";

export function useTrailNetwork() {
  const [networkWays, setNetworkWays] = useState<TrailWay[]>([]);
  const [networkBounds, setNetworkBounds] = useState<GeoBounds | null>(null);
  const [graph, setGraph] = useState<TrailGraph | null>(null);
  const [networkLoading, setNetworkLoading] = useState(false);
  const [networkError, setNetworkError] = useState<string | null>(null);
  const loadSeq = useRef(0);

  const loadNetwork = useCallback(async (bounds: GeoBounds) => {
    const seq = ++loadSeq.current;
    if (isNetworkSpanTooLarge(bounds)) {
      setNetworkLoading(false);
      setNetworkError("Zone trop vaste : zoomez pour charger les sentiers.");
      return;
    }
    setNetworkLoading(true);
    setNetworkError(null);
    try {
      const ways = await fetchTrailNetwork(bounds);
      if (seq !== loadSeq.current) return;
      setNetworkWays(ways);
      setGraph(buildTrailGraph(ways));
      setNetworkBounds(bounds);
      const plural = ways.length > 1 ? "s" : "";
      toast.success(`${ways.length} sentier${plural} chargé${plural} autour de la zone.`);
    } catch (err) {
      if (seq !== loadSeq.current) return;
      setNetworkError(
        errorMessage(err, "Sentiers indisponibles autour de la zone.")
      );
    } finally {
      if (seq === loadSeq.current) setNetworkLoading(false);
    }
  }, []);

  return {
    networkWays,
    networkBounds,
    graph,
    networkLoading,
    networkError,
    loadNetwork,
  };
}
