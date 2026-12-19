// Sentiers de randonnée GR/PR (BD TOPO) autour de la trace, mis en cache.
// Le téléchargement n'a lieu que lorsque la carte est prête et le calque actif.
import { useEffect, useState } from "react";
import { boundsAroundPoints, boundsCover } from "@/core/geoLines";
import type { HikingLine } from "@/core/hikingRoutes";
import { fetchHikingAround } from "@/lib/trailData";
import { loadHikingCache, saveHikingCache } from "@/lib/trackStore";
import type { TrackPoint } from "@/utils/gpxParser";

const CACHE_MAX_AGE_MS = 14 * 24 * 3_600_000;
const MARGIN_KM = 1.5;

export function useHikingRoutes(
  track: TrackPoint[],
  enabled: boolean,
  ready: boolean
) {
  const [lines, setLines] = useState<HikingLine[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !ready || track.length === 0) {
      setLines([]);
      return;
    }
    const wanted = boundsAroundPoints(track, MARGIN_KM);
    if (!wanted) return;
    let cancelled = false;

    (async () => {
      // 1. Cache local : servi tout de suite s'il est récent et couvre la trace.
      try {
        const cached = await loadHikingCache();
        if (cancelled) return;
        if (cached && cached.lines.length > 0) {
          setLines(cached.lines);
          if (
            boundsCover(cached.bounds, wanted) &&
            Date.now() - cached.fetchedAt < CACHE_MAX_AGE_MS
          ) {
            return;
          }
        }
      } catch {
        // Cache illisible : on passe au téléchargement.
      }

      // 2. Téléchargement WFS par petites tuiles (réponses plus légères).
      setLoading(true);
      try {
        const fetched = await fetchHikingAround(wanted);
        if (cancelled) return;
        setLines(fetched);
        await saveHikingCache({
          id: "current",
          bounds: wanted,
          lines: fetched,
          fetchedAt: Date.now(),
        });
      } catch (err) {
        console.warn("Sentiers GR/PR indisponibles :", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, ready, track]);

  return { lines, loading };
}
