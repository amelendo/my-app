// Point de repli : cache local des routes/sentiers (préparé avant le départ),
// essai en direct autour de la position si le réseau répond, et calcul des
// cibles (route, sentier, trace, point bas).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { buildFallbackTargets, type FallbackTarget } from "@/core/fallback";
import {
  boundsAroundPoint,
  boundsContain,
  lineLengthM,
  type GeoBounds,
} from "@/core/geoLines";
import { countRoads, type RoadWay } from "@/core/roads";
import type { LivePosition } from "@/hooks/useLivePosition";
import { fetchRoadsAround, prepareRoads } from "@/lib/trailData";
import { loadRoadsCache, type CachedRoads } from "@/lib/trackStore";
import type { TrackPoint } from "@/utils/gpxParser";

const PREP_BUFFER_KM = 3;
const LIVE_RADIUS_KM = 2;
const LIVE_MIN_INTERVAL_MS = 60_000;

export interface FallbackPrepState {
  status: "idle" | "loading" | "done" | "error";
  message?: string;
}

interface LiveRoads {
  bounds: GeoBounds;
  ways: RoadWay[];
}

function describeCache(cache: CachedRoads): string {
  const counts = countRoads(cache.ways);
  return `${counts.roads} routes, ${counts.paths} sentiers`;
}

export function useFallback(track: TrackPoint[], position: LivePosition | null) {
  const [cache, setCache] = useState<CachedRoads | null>(null);
  const [live, setLive] = useState<LiveRoads | null>(null);
  const [liveLoading, setLiveLoading] = useState(false);
  const [prep, setPrep] = useState<FallbackPrepState>({ status: "idle" });
  const lastLiveTry = useRef(0);
  const positionRef = useRef(position);
  positionRef.current = position;

  const reloadCache = useCallback(async () => {
    try {
      const entry = await loadRoadsCache();
      setCache(entry);
      return entry;
    } catch (err) {
      console.warn("Cache du repli illisible :", err);
      return null;
    }
  }, []);

  useEffect(() => {
    void reloadCache();
  }, [reloadCache]);

  /** Prépare le repli avant le départ : télécharge routes et sentiers. */
  const prepare = useCallback(async () => {
    const pos = positionRef.current;
    const points =
      track.length > 0 ? track : pos ? [{ lat: pos.lat, lon: pos.lon }] : [];
    if (points.length === 0) {
      setPrep({
        status: "error",
        message: "Trace ou position requise pour préparer le repli.",
      });
      return;
    }
    setPrep({ status: "loading" });
    try {
      const res = await prepareRoads(points, PREP_BUFFER_KM);
      await reloadCache();
      setPrep({
        status: "done",
        message: `${res.roads} routes et ${res.paths} sentiers enregistrés hors ligne.`,
      });
    } catch (err) {
      console.warn("Préparation du repli impossible :", err);
      setPrep({
        status: "error",
        message:
          "Téléchargement impossible (connexion ?). Réessayez avant le départ.",
      });
    }
  }, [track, reloadCache]);

  /**
   * Ouvre le repli : si le cache ne couvre pas la position, tente une
   * recherche en direct (silencieuse) autour de soi.
   */
  const ensureLive = useCallback(async (pos: LivePosition | null) => {
    if (!pos) return;
    const cached = await loadRoadsCache().catch(() => null);
    if (cached) {
      setCache(cached);
      if (boundsContain(cached.bounds, pos, 1)) return;
    }
    const now = Date.now();
    if (now - lastLiveTry.current < LIVE_MIN_INTERVAL_MS) return;
    lastLiveTry.current = now;
    const bounds = boundsAroundPoint(pos, LIVE_RADIUS_KM);
    setLiveLoading(true);
    try {
      const ways = await fetchRoadsAround(bounds);
      if (ways.length > 0) setLive({ bounds, ways });
    } catch (err) {
      console.warn("Recherche de routes en direct impossible :", err);
    } finally {
      setLiveLoading(false);
    }
  }, []);

  const ways = useMemo(() => {
    const out: RoadWay[] = [];
    if (position) {
      if (cache && boundsContain(cache.bounds, position, 1)) {
        out.push(...cache.ways);
      }
      if (live && boundsContain(live.bounds, position, 1)) {
        out.push(...live.ways);
      }
    }
    return out;
  }, [cache, live, position]);

  const targets: FallbackTarget[] = useMemo(
    () => (position ? buildFallbackTargets(position, ways, track) : []),
    [position, ways, track]
  );

  // Bilan du cache affiché avant le départ
  const cacheInfo = useMemo(() => {
    if (!cache || cache.ways.length === 0) return null;
    let totalM = 0;
    for (const way of cache.ways) totalM += lineLengthM(way.points);
    return {
      summary: describeCache(cache),
      fetchedAt: cache.fetchedAt,
      lengthKm: totalM / 1000,
    };
  }, [cache]);

  return {
    prep,
    prepare,
    ensureLive,
    targets,
    ways,
    liveLoading,
    cacheInfo,
    reloadCache,
  };
}
