// Logique de l'écran de sortie : carte, enregistrement, navigation, météo,
// repli et détection de chute. Le rendu est dans components/MapView.tsx.
import { useEffect, useRef, useState, type RefObject } from "react";
import { toast } from "sonner";
import type { FallbackTarget } from "@/core/fallback";
import { ACCURACY_MAX_M } from "@/core/trackerEngine";
import { useFallback } from "@/hooks/useFallback";
import { useFallDetection } from "@/hooks/useFallDetection";
import { useHikingRoutes } from "@/hooks/useHikingRoutes";
import { useLivePosition, type LivePosition } from "@/hooks/useLivePosition";
import { useMapPrefs } from "@/hooks/useMapPrefs";
import { useRunSave } from "@/hooks/useRunSave";
import { useScrollLock } from "@/hooks/useScrollLock";
import { useTracker } from "@/hooks/useTracker";
import { useTrailheadTrip } from "@/hooks/useTrailheadTrip";
import { useTrailMap } from "@/hooks/useTrailMap";
import { useWeather } from "@/hooks/useWeather";
import {
  hasSeenPermissionScreen,
  markPermissionScreenSeen,
} from "@/lib/nativeOnboarding";
import { isNativeApp } from "@/lib/nativePlugin";
import type { TrackPoint } from "@/utils/gpxParser";
import { computeNavInfo, type NavInfo } from "@/utils/navigation";

const FAR_M = 500; // au-delà, la carte se cadre seule sur vous ET la trace

interface MapScreenArgs {
  track: TrackPoint[];
  trackName: string;
  resumeInitial?: TrackPoint[];
  container: RefObject<HTMLDivElement>;
  panel: RefObject<HTMLDivElement>;
}

export function useMapScreen({
  track,
  trackName,
  resumeInitial,
  container,
  panel,
}: MapScreenArgs) {
  const freeMode = track.length === 0;
  const [position, setPosition] = useState<LivePosition | null>(null);
  const [nav, setNav] = useState<NavInfo | null>(null);
  const [view, setView] = useState<"data" | "map">("data");
  const [follow, setFollow] = useState(true); // en course, la carte vous suit
  const [showPermissions, setShowPermissions] = useState(false);
  const native = isNativeApp();
  const lastNearest = useRef(0);
  const autoFramed = useRef(false);

  const tracker = useTracker(setPosition);
  const { isTracking, isPaused, userPath, pointCount } = tracker;
  const gps = useLivePosition(!isTracking, setPosition);
  const saveFinished = useRunSave();

  /* ---------------- Carte, fonds et outils ---------------- */
  const [mapPrefs, setMapPrefs] = useMapPrefs();
  const [mapReady, setMapReady] = useState(false);
  const hiking = useHikingRoutes(track, mapPrefs.hiking, mapReady);
  const map = useTrailMap(container, panel, track, () => setFollow(false), {
    prefs: mapPrefs,
    hikingLines: hiking.lines,
  });
  const {
    ready,
    drawPath,
    showPosition,
    setFallbackMarker,
    follow: followOnMap,
    frame,
    resize,
  } = map;
  useEffect(() => setMapReady(ready), [ready]);
  const precise = position !== null && position.accuracyM <= ACCURACY_MAX_M;
  const trailhead = useTrailheadTrip(track, position);

  const [weatherOpen, setWeatherOpen] = useState(false);
  const weather = useWeather({
    track,
    isTracking,
    distanceKm: tracker.distanceDone,
    elevationDone: tracker.elevationDone,
    avgSpeedKmh: tracker.avgSpeed,
  });
  const loadWeather = weather.load;
  useEffect(() => {
    if (weatherOpen) void loadWeather();
  }, [weatherOpen, loadWeather, track]);

  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [fallbackTarget, setFallbackTarget] = useState<FallbackTarget | null>(
    null
  );
  const fallback = useFallback(track, position);
  const fall = useFallDetection(isTracking, position);
  useEffect(() => {
    if (ready) setFallbackMarker(fallbackTarget);
  }, [ready, fallbackTarget, setFallbackMarker]);

  /* ---------------- Carte et navigation ---------------- */
  // Nouvelle trace : la navigation repart de zéro
  useEffect(() => {
    lastNearest.current = 0;
    autoFramed.current = false;
    setNav(null);
  }, [track]);

  useEffect(() => {
    if (ready) drawPath(userPath);
  }, [ready, drawPath, userPath, pointCount]);

  useEffect(() => {
    if (!position) return;
    showPosition(position, position.accuracyM <= ACCURACY_MAX_M);

    const info = computeNavInfo(position, track, lastNearest.current);
    // Imprécis, l'écart n'a de sens que s'il dépasse la marge d'erreur
    if (
      info &&
      (position.accuracyM <= ACCURACY_MAX_M ||
        info.distanceToTrackM > position.accuracyM)
    ) {
      lastNearest.current = info.nearestIndex;
      setNav(info);
    }

    if (isTracking) {
      if (follow) followOnMap(position);
    } else if (!autoFramed.current) {
      // Une seule fois, pour ne pas gêner ensuite l'exploration de la carte
      autoFramed.current = true;
      if (!info) frame([position]);
      else if (info.distanceToTrackM > FAR_M) frame([...track, position]);
    }
  }, [position, track, isTracking, follow, showPosition, followOnMap, frame]);

  const showMe = () => {
    if (!position) return;
    setFollow(true);
    frame([position]);
  };

  const showAll = () => {
    setFollow(false);
    frame(position ? [...track, position] : track);
  };

  /* ---------------- Course ---------------- */
  // L'écran de course occupe tout l'écran en CSS. L'API Fullscreen n'est pas
  // utilisée : Android l'annule au verrouillage.
  useScrollLock(isTracking);

  useEffect(() => {
    const id = setTimeout(resize, 150); // la carte change de taille
    return () => clearTimeout(id);
  }, [isTracking, view, resize]);

  const enterRace = () => {
    setFollow(true);
    setView("data");
    setWeatherOpen(false);
    setFallbackOpen(false);
  };

  const beginCourse = () => {
    enterRace();
    trailhead.dismiss();
    tracker.startTracking(freeMode);
    toast.info(
      native
        ? "Suivi en arrière-plan actif : la notification reste visible."
        : "Gardez l'écran allumé pour un suivi continu.",
      { duration: 5000 }
    );
  };

  const handleStart = () => {
    // Android : expliquer les trois réglages avant la toute première course.
    if (native && !hasSeenPermissionScreen()) {
      setShowPermissions(true);
      return;
    }
    beginCourse();
  };

  const confirmPermissions = () => {
    markPermissionScreenSeen();
    setShowPermissions(false);
    beginCourse();
  };

  const handleStop = () => {
    const finished = tracker.stopTracking();
    setFallbackTarget(null);
    setFallbackOpen(false);
    if (finished) void saveFinished(finished, freeMode ? "Trail" : trackName);
  };

  const openWeather = () => setWeatherOpen(true);
  const closeWeather = () => setWeatherOpen(false);

  const openFallback = () => {
    setFallbackOpen(true);
    void fallback.ensureLive(position);
  };
  const closeFallback = () => setFallbackOpen(false);

  const showFallbackOnMap = (target: FallbackTarget) => {
    setFallbackTarget(target);
    setFallbackOpen(false);
    setView("map");
    setTimeout(() => frame([target, ...(position ? [position] : [])]), 300);
  };

  // Reprise d'une course interrompue. resumeInitial peut arriver après le
  // montage, si une trace est déjà affichée.
  useEffect(() => {
    if (!resumeInitial?.length) return;
    enterRace();
    tracker.resumeSession(resumeInitial, freeMode);
    toast.success("Sortie reprise — enregistrement relancé.");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeInitial]);

  return {
    freeMode,
    native,
    position,
    nav,
    view,
    setView,
    isTracking,
    isPaused,
    userPath,
    tracker,
    gps,
    precise,
    trailhead,
    map,
    mapPrefs,
    setMapPrefs,
    hiking,
    weather,
    weatherOpen,
    openWeather,
    closeWeather,
    fallback,
    fallbackOpen,
    closeFallback,
    fallbackTarget,
    setFallbackTarget,
    fall,
    showPermissions,
    setShowPermissions,
    showMe,
    showAll,
    handleStart,
    handleStop,
    confirmPermissions,
    openFallback,
    showFallbackOnMap,
  };
}
