// Relie la source GPS, le moteur d'enregistrement, le stockage et l'affichage.
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import {
  createLocationSource,
  isLocationSupported,
  type LocationError,
  type LocationFix,
} from "@/core/locationSource";
import * as engine from "@/core/trackerEngine";
import type { LivePosition } from "@/hooks/useLivePosition";
import { useWakeLock } from "@/hooks/useWakeLock";
import { beginSession, savePath } from "@/lib/trackStore";
import type { TrackPoint } from "@/utils/gpxParser";

const SAVE_INTERVAL_MS = 4000; // fréquence max de sauvegarde sur le téléphone
const WEAK_SIGNAL_STREAK = 8; // positions imprécises d'affilée avant alerte
const NO_POINTS: TrackPoint[] = [];

/** Ce que l'arrêt renvoie : la sortie complète, au dernier point reçu. */
export interface FinishedSession {
  startedAtMs: number;
  points: TrackPoint[];
  distanceKm: number;
  elevationM: number;
  movingMs: number;
}

/** `onPosition` sert à l'affichage : il reçoit aussi les positions imprécises
 *  ou en pause, qui ne sont pas enregistrées. */
export function useTracker(onPosition?: (p: LivePosition) => void) {
  const [isTracking, setIsTracking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  // Le tracé est complété sur place : pointCount signale ses changements.
  const [pointCount, setPointCount] = useState(0);
  const [distanceDone, setDistanceDone] = useState(0); // km
  const [elevationDone, setElevationDone] = useState(0); // m (D+)
  const [avgSpeed, setAvgSpeed] = useState(0); // km/h

  const stateRef = useRef<engine.TrackerState | null>(null);
  const activeRef = useRef(false);
  const lastSavedRef = useRef(0);
  const [source] = useState(() =>
    createLocationSource({ timeout: 10000, maximumAge: 1000 })
  );
  const wakeActive = useWakeLock(isTracking && !isPaused);

  const save = () => {
    if (!activeRef.current || !stateRef.current) return;
    savePath(stateRef.current.points).catch((err) =>
      console.warn("Sauvegarde du tracé impossible :", err)
    );
  };

  const publish = (state: engine.TrackerState) => {
    const s = engine.stats(state, Date.now());
    setPointCount(state.points.length);
    setDistanceDone(s.distanceKm);
    setElevationDone(s.elevationM);
    setAvgSpeed(s.avgSpeedKmh);
  };

  const handleFix = (fix: LocationFix) => {
    const state = stateRef.current;
    if (!state || !activeRef.current) return;

    const result = engine.addFix(state, fix);
    if (result === "rejected") return; // saut aberrant : on ne le montre pas
    const shown =
      result === "accepted" ? state.points[state.points.length - 1] : fix;
    onPosition?.({ lat: shown.lat, lon: shown.lon, accuracyM: fix.accuracyM });

    if (result === "weak" && state.weakStreak === WEAK_SIGNAL_STREAK) {
      toast.warning("Signal GPS faible — position peu fiable");
    }
    if (result !== "accepted") return;

    publish(state);
    const now = Date.now();
    if (now - lastSavedRef.current > SAVE_INTERVAL_MS) {
      lastSavedRef.current = now;
      save();
    }
  };

  const handleError = (err: LocationError) => {
    const options = { id: "gps" }; // un seul message à la fois
    if (err.kind === "timeout") toast.warning(err.message, options);
    else toast.error(err.message, options);
  };

  /* ------------------- Commandes ------------------- */
  const launch = (state: engine.TrackerState, freeMode: boolean) => {
    if (!isLocationSupported()) {
      toast.error("Géolocalisation non supportée par ce navigateur");
      return;
    }
    stateRef.current = state;
    activeRef.current = true;
    lastSavedRef.current = 0;
    publish(state);
    setIsPaused(false);
    setIsTracking(true);
    beginSession(freeMode, [...state.points]).catch((err) => {
      console.error(err);
      toast.error("Sauvegarde sur le téléphone impossible pour cette sortie.");
    });
    void source.start(handleFix, handleError);
  };

  const startTracking = (freeMode = false) =>
    launch(engine.start(Date.now()), freeMode);

  /** Reprend une course interrompue à partir de son tracé. */
  const resumeSession = (points: TrackPoint[], freeMode = false) => {
    if (points.length > 0) launch(engine.restore(points, Date.now()), freeMode);
  };

  const pauseTracking = () => {
    const state = stateRef.current;
    if (!activeRef.current || !state || state.paused) return;
    engine.pause(state, Date.now());
    setIsPaused(true);
    save();
  };

  const resumeTracking = () => {
    const state = stateRef.current;
    if (!activeRef.current || !state || !state.paused) return;
    engine.resume(state, Date.now());
    setIsPaused(false);
  };

  /**
   * Arrête le suivi et renvoie la sortie. N'efface PAS la session du
   * téléphone : l'appelant le fait une fois la sortie mise à l'abri.
   * Renvoie null si aucun suivi n'était en cours.
   */
  const stopTracking = (): FinishedSession | null => {
    const state = stateRef.current;
    if (!activeRef.current || !state) return null;
    activeRef.current = false;
    void source.stop();
    engine.pause(state, Date.now()); // fige le temps en mouvement
    setIsPaused(false);
    setIsTracking(false);
    return {
      startedAtMs: state.startedAtMs,
      points: state.points,
      distanceKm: state.distanceKm,
      elevationM: state.elevation.gainM,
      movingMs: state.movingMs,
    };
  };

  /** Temps en mouvement (hors pauses), en millisecondes. */
  const getMovingMs = () =>
    stateRef.current ? engine.movingMsAt(stateRef.current, Date.now()) : 0;

  /* ------------------- Effets ------------------- */
  // Sauvegarde dès que l'app passe en arrière-plan (appareil photo,
  // verrouillage…), juste avant qu'Android puisse la suspendre ou la tuer.
  useEffect(() => {
    if (!isTracking) return;
    const onHide = () => {
      if (document.visibilityState === "hidden") save();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", save);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", save);
    };
  }, [isTracking]);

  // Écran quitté pendant une course : on garde les derniers points
  useEffect(
    () => () => {
      save();
      activeRef.current = false;
      void source.stop();
    },
    [source]
  );

  return {
    isTracking,
    isPaused,
    wakeActive,
    userPath: stateRef.current?.points ?? NO_POINTS,
    pointCount,
    distanceDone,
    elevationDone,
    avgSpeed,
    startTracking,
    stopTracking,
    pauseTracking,
    resumeTracking,
    resumeSession,
    getMovingMs,
  };
}
