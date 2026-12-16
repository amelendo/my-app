"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import "mapbox-gl/dist/mapbox-gl.css";
import type { TrackPoint } from "@/utils/gpxParser";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Navigation, AlertTriangle, Download, X, Upload, Pause, Play, Map as MapIcon, Gauge, Square, LocateFixed, Route } from "lucide-react";
import { exportToGpx } from "@/utils/exportGpx";
import { useTracker } from "@/hooks/useTracker";
import { useLivePosition, type LivePosition } from "@/hooks/useLivePosition";
import { formatDistanceM } from "@/utils/formatDistance";
import { computeNavInfo, type NavInfo } from "@/utils/navigation";
import {
  prefetchArea,
  prefetchBounds,
  estimateBounds,
  gridAround,
  type Estimate,
} from "@/utils/prefetchTiles";
import ElevationProfile from "@/components/ElevationProfile";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { isSupabaseConfigured } from "@/lib/supabase";
import { syncPendingRuns } from "@/lib/pendingRuns";
import { addPendingRun, endSession } from "@/lib/trackStore";

const PRECISE_M = 25; // au-delà, la position est annoncée comme approximative
const FAR_M = 500; // au-delà, la carte se cadre seule sur vous ET la trace

const MAP_STYLE = "mapbox://styles/mapbox/outdoors-v12";

interface MapViewProps {
  track: TrackPoint[];
  trackName: string;
  resumeInitial?: TrackPoint[]; // tracé à reprendre (course interrompue)
}

const MapView = ({ track, trackName, resumeInitial }: MapViewProps) => {
  const freeMode = track.length === 0;

  const mapContainer = useRef<HTMLDivElement>(null);
  const mapWrapper = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const userMarker = useRef<mapboxgl.Marker | null>(null);
  const lastNearest = useRef(0);
  const panelRef = useRef<HTMLDivElement>(null);
  const autoFramed = useRef(false);
  const [follow, setFollow] = useState(true); // en course, la carte vous suit

  const [currentPosition, setCurrentPosition] = useState<LivePosition | null>(null);
  const [nav, setNav] = useState<NavInfo | null>(null);
  const [prefetch, setPrefetch] = useState<{
    running: boolean;
    done: number;
    total: number;
  }>({ running: false, done: 0, total: 0 });
  const prefetchAbort = useRef<AbortController | null>(null);
  const [prefetchRadius, setPrefetchRadius] = useState(3); // km, mode libre
  const [zoneEstimate, setZoneEstimate] = useState<Estimate | null>(null);
  const [hiRes, setHiRes] = useState(false); // ajoute le zoom 16

  const {
    isTracking,
    isPaused,
    wakeActive,
    userPath,
    distanceDone,
    elevationDone,
    avgSpeed,
    startTracking,
    stopTracking,
    pauseTracking,
    resumeTracking,
    resumeSession,
    getMovingMs,
  } = useTracker(setCurrentPosition);

  const gpsStatus = useLivePosition(!isTracking, setCurrentPosition);

  const totalKm = useMemo(
    () => track[track.length - 1]?.cumDist ?? 0,
    [track]
  );

  /* ---------------- MAP INIT ---------------- */
  useEffect(() => {
    if (!mapContainer.current) return;

    mapboxgl.accessToken = import.meta.env.VITE_MAPBOX_TOKEN;

    // Centre initial : 1er point de la trace, sinon centre neutre (recentré au GPS)
    const initialCenter: [number, number] = freeMode
      ? [2.35, 46.6]
      : [track[0].lon, track[0].lat];

    map.current = new mapboxgl.Map({
      container: mapContainer.current,
      style: MAP_STYLE,
      center: initialCenter,
      zoom: freeMode ? 5 : 13,
    });

    map.current.addControl(new mapboxgl.NavigationControl(), "top-right");

    map.current.on("load", () => {
      // Calque de la trace de référence (uniquement si trace présente)
      if (!freeMode) {
        map.current!.addSource("route", {
          type: "geojson",
          data: {
            type: "Feature",
            properties: {},
            geometry: {
              type: "LineString",
              coordinates: track.map((p) => [p.lon, p.lat]),
            },
          },
        });
        map.current!.addLayer({
          id: "route",
          type: "line",
          source: "route",
          paint: { "line-color": "#ff5a1f", "line-width": 4 },
        });
      }

      // Calque du parcours enregistré (toujours présent)
      map.current!.addSource("userPath", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: [] },
        },
      });
      map.current!.addLayer({
        id: "userPathLine",
        type: "line",
        source: "userPath",
        paint: {
          "line-color": "#2f80ed",
          "line-width": 3,
          "line-dasharray": [2, 2],
        },
      });

      // En sortie libre : recentre sur la position GPS actuelle
      if (freeMode && navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
          (pos) =>
            map.current?.easeTo({
              center: [pos.coords.longitude, pos.coords.latitude],
              zoom: 14,
            }),
          () => {
            /* pas de position : on reste sur le centre neutre */
          },
          { enableHighAccuracy: true, timeout: 8000 }
        );
      }
    });

    // Dès qu'on déplace la carte à la main, elle arrête de suivre la position
    map.current.on("dragstart", () => setFollow(false));

    return () => {
      map.current?.remove();
      map.current = null;
      userMarker.current = null; // il appartenait à la carte supprimée
      autoFramed.current = false;
    };
  }, [track, freeMode]);

  /* ---------------- UPDATE PATH ---------------- */
  useEffect(() => {
    const source = map.current?.getSource("userPath") as
      | mapboxgl.GeoJSONSource
      | undefined;
    if (source) {
      source.setData({
        type: "Feature",
        properties: {},
        geometry: {
          type: "LineString",
          coordinates: userPath.map((p) => [p.lon, p.lat]),
        },
      });
    }
  }, [userPath]);

  /* ---------------- CADRAGE ---------------- */
  // Cadre la carte sur des points, hors de la zone cachée par le panneau.
  const frame = (points: { lat: number; lon: number }[]) => {
    const el = mapContainer.current;
    if (!map.current || !el || points.length === 0) return;
    const bounds = new mapboxgl.LngLatBounds();
    points.forEach((p) => bounds.extend([p.lon, p.lat]));

    const padding = { top: 40, bottom: 40, left: 40, right: 40 };
    const panel = panelRef.current;
    if (panel) {
      // Téléphone : le panneau est au-dessus. Grand écran : il est à gauche.
      if (el.clientWidth < 640) {
        padding.top = Math.min(panel.offsetHeight + 40, el.clientHeight - 160);
      } else {
        padding.left = panel.offsetWidth + 50;
      }
    } else {
      padding.top = 100; // écran de course : boutons en haut et en bas
      padding.bottom = 170;
    }
    map.current.fitBounds(bounds, { padding, maxZoom: 15, duration: 800 });
  };

  const showMe = () => {
    if (!currentPosition) return;
    setFollow(true);
    frame([currentPosition]);
  };

  const showBoth = () => {
    setFollow(false);
    frame(currentPosition ? [...track, currentPosition] : track);
  };

  /* ---------------- MARKER + NAV ---------------- */
  useEffect(() => {
    if (!map.current || !currentPosition) return;
    const { lat, lon, accuracyM } = currentPosition;

    if (!userMarker.current) {
      const el = document.createElement("div");
      el.setAttribute("aria-label", "Votre position");
      el.style.cssText =
        "width:20px;height:20px;border-radius:50%;border:3px solid white;box-shadow:0 0 10px rgba(47,128,237,0.7)";
      userMarker.current = new mapboxgl.Marker(el)
        .setLngLat([lon, lat])
        .addTo(map.current);
    } else {
      userMarker.current.setLngLat([lon, lat]);
    }
    // Gris tant que la position n'est qu'approximative
    userMarker.current.getElement().style.background =
      accuracyM > PRECISE_M ? "#64748b" : "#2f80ed";

    // Distance à la trace, distance restante, hors-trace
    const info = freeMode
      ? null
      : computeNavInfo({ lat, lon }, track, lastNearest.current);
    // Imprécis, l'écart n'a de sens que s'il dépasse la marge d'erreur
    if (info && (accuracyM <= PRECISE_M || info.distanceToTrackM > accuracyM)) {
      lastNearest.current = info.nearestIndex;
      setNav(info);
    }

    if (isTracking) {
      if (follow) {
        map.current.easeTo({
          center: [lon, lat],
          zoom: Math.max(map.current.getZoom(), 14),
          duration: 500,
        });
      }
    } else if (!autoFramed.current) {
      // Une seule fois, pour ne pas gêner ensuite l'exploration de la carte
      autoFramed.current = true;
      if (info && info.distanceToTrackM > FAR_M) {
        frame([...track, currentPosition]);
      }
    }
  }, [currentPosition, track, freeMode, isTracking, follow]);

  /* ---------------- MODE COURSE (plein écran CSS) ---------------- */
  // On n'utilise plus le Fullscreen API du navigateur : Android l'annule au
  // verrouillage et ne peut pas le réactiver seul. À la place, un "mode course"
  // géré en CSS fait occuper 100% de l'écran à la carte. Avantage : il SURVIT
  // au verrouillage (ce n'est que de la mise en page, pas une permission).
  const [raceMode, setRaceMode] = useState(false);
  const [view, setView] = useState<"data" | "map">("data"); // vue par défaut : données
  const [, setTick] = useState(0); // rafraîchit le chrono chaque seconde
  const [viewportH, setViewportH] = useState<number | null>(null);
  const { session } = useAuth();
  const startedAtRef = useRef<number | null>(null);

  // Hauteur réelle de la zone visible (fiable sur Chrome/Brave/Safari)
  useEffect(() => {
    const update = () => setViewportH(window.innerHeight);
    update();
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    return () => {
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
    };
  }, []);

  // Chrono : rafraîchit l'affichage chaque seconde pendant la course
  useEffect(() => {
    if (!isTracking || isPaused) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [isTracking, isPaused]);

  const handleStart = () => {
    startedAtRef.current = Date.now();
    startTracking(freeMode);
    setRaceMode(true);
    setFollow(true);
    setView("data");
    toast.info("Gardez l'écran allumé pour un suivi continu.", {
      duration: 5000,
    });
  };

  const handleStop = async () => {
    const finished = stopTracking();
    if (!finished) return; // arrêt déjà traité
    setRaceMode(false);

    const { points, distanceKm, elevationM, movingMs } = finished;
    if (points.length < 2) {
      void endSession(); // rien d'exploitable à garder
      return;
    }

    const now = new Date();
    const dateStr = now.toLocaleDateString("fr-FR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
    const timeStr = now.toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
    const base = freeMode ? "Trail" : trackName;
    const userId = session?.user.id ?? null;

    // 1. Mettre la sortie à l'abri sur le téléphone. La session en cours n'est
    //    effacée qu'ensuite : à tout instant, une copie existe.
    try {
      await addPendingRun(
        {
          id: crypto.randomUUID(),
          name: `${base} – ${dateStr} ${timeStr}`,
          startedAt: startedAtRef.current ?? Date.now(),
          durationS: Math.round(movingMs / 1000), // hors pauses
          distanceKm,
          elevationM,
          points,
        },
        userId
      );
      await endSession();
    } catch (err) {
      console.error(err);
      toast.error(
        "La sortie n'a pas pu être gardée sur le téléphone. Exportez le GPX maintenant."
      );
      return;
    }

    // 2. Tenter l'envoi sur le compte. Un échec n'est pas une perte.
    if (!userId) {
      toast.info(
        isSupabaseConfigured
          ? "Sortie gardée sur ce téléphone. Connectez-vous pour l'envoyer sur votre compte."
          : "Sortie gardée sur ce téléphone."
      );
      return;
    }
    try {
      const { failed } = await syncPendingRuns(userId);
      if (failed === 0) {
        toast.success("Sortie enregistrée dans « Mes sorties ».");
        return;
      }
    } catch (err) {
      console.error(err);
    }
    toast.warning(
      "Envoi impossible. La sortie est gardée sur ce téléphone et partira au retour du réseau."
    );
  };

  // La carte doit se recalculer quand on entre/sort du mode course
  useEffect(() => {
    const t = setTimeout(() => map.current?.resize(), 150);
    return () => clearTimeout(t);
  }, [raceMode]);

  // Bloque le défilement de la page pendant la course : le contenu normal
  // (entête, etc.) reste sous l'écran plein écran et rendrait la page
  // défilable. Chrome Android nécessite un verrouillage renforcé (html + body
  // + position) à cause de sa barre d'adresse rétractable.
  useEffect(() => {
    if (!raceMode) return;
    const html = document.documentElement;
    const body = document.body;
    const scrollY = window.scrollY;
    const prev = {
      htmlOverflow: html.style.overflow,
      bodyOverflow: body.style.overflow,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyWidth: body.style.width,
    };
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    body.style.position = "fixed";
    body.style.top = `-${scrollY}px`;
    body.style.width = "100%";
    return () => {
      html.style.overflow = prev.htmlOverflow;
      body.style.overflow = prev.bodyOverflow;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.width = prev.bodyWidth;
      window.scrollTo(0, scrollY);
    };
  }, [raceMode]);

  // Reprise d'une course interrompue : restaure le tracé et relance le suivi
  // (resumeInitial peut arriver après le montage, si une trace est affichée)
  useEffect(() => {
    if (resumeInitial && resumeInitial.length >= 1) {
      const firstTime = Number(resumeInitial[0].time);
      startedAtRef.current = firstTime > 0 ? firstTime : Date.now();
      resumeSession(resumeInitial, freeMode);
      setRaceMode(true);
      setView("data");
      toast.success("Sortie reprise — enregistrement relancé.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resumeInitial]);

  /* ---------------- PREFETCH TUILES ---------------- */
  const startPrefetch = async () => {
    const token = import.meta.env.VITE_MAPBOX_TOKEN;
    if (!token) {
      toast.error("Token Mapbox manquant.");
      return;
    }

    // Points cibles : le corridor de la trace, ou une grille autour de la position
    let points = track;
    if (freeMode) {
      const center = await resolvePosition();
      if (!center) {
        toast.error("Position GPS indisponible pour le téléchargement.");
        return;
      }
      points = gridAround(center, prefetchRadius); // rayon réglable autour de vous
    }

    const controller = new AbortController();
    prefetchAbort.current = controller;
    setPrefetch({ running: true, done: 0, total: 0 });
    toast.info(
      freeMode
        ? "Téléchargement de la carte autour de vous…"
        : "Téléchargement de la carte de la zone…"
    );

    try {
      const res = await prefetchArea({
        token,
        style: MAP_STYLE,
        points,
        zooms: [13, 14, 15],
        signal: controller.signal,
        onProgress: (done, total) =>
          setPrefetch({ running: true, done, total }),
      });

      if (res.aborted) {
        toast.message("Téléchargement interrompu.");
      } else {
        toast.success(
          res.capped
            ? `Zone partiellement téléchargée (${res.done} tuiles, limite atteinte).`
            : `Carte disponible hors-ligne (${res.done} tuiles).`
        );
      }
    } catch (err) {
      console.error(err);
      toast.error("Échec du téléchargement des tuiles.");
    } finally {
      prefetchAbort.current = null;
      setPrefetch({ running: false, done: 0, total: 0 });
    }
  };

  // Renvoie la position courante (celle du suivi, sinon un fix GPS ponctuel)
  const resolvePosition = (): Promise<{ lat: number; lon: number } | null> => {
    if (currentPosition) {
      return Promise.resolve({
        lat: currentPosition.lat,
        lon: currentPosition.lon,
      });
    }
    return new Promise((resolve) => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (pos) =>
          resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  };

  /* ---------------- TÉLÉCHARGEMENT ZONE VISIBLE ---------------- */
  const zoneZooms = () => (hiRes ? [13, 14, 15, 16] : [13, 14, 15]);

  const currentBounds = () => {
    const b = map.current?.getBounds();
    if (!b) return null;
    return {
      west: b.getWest(),
      east: b.getEast(),
      south: b.getSouth(),
      north: b.getNorth(),
    };
  };

  // Recalcule l'estimation (à l'ouverture du panneau et au changement de détail)
  const refreshEstimate = () => {
    const b = currentBounds();
    if (b) setZoneEstimate(estimateBounds(b, zoneZooms()));
  };

  const openZonePanel = () => {
    refreshEstimate();
  };

  const downloadZone = async () => {
    const token = import.meta.env.VITE_MAPBOX_TOKEN;
    const b = currentBounds();
    if (!token || !b) {
      toast.error("Zone indisponible.");
      return;
    }
    setZoneEstimate(null);
    const controller = new AbortController();
    prefetchAbort.current = controller;
    setPrefetch({ running: true, done: 0, total: 0 });
    toast.info("Téléchargement de la zone visible…");

    try {
      const res = await prefetchBounds({
        token,
        style: MAP_STYLE,
        bounds: b,
        zooms: zoneZooms(),
        maxTiles: 5000,
        signal: controller.signal,
        onProgress: (done, total) => setPrefetch({ running: true, done, total }),
      });
      if (res.aborted) toast.message("Téléchargement interrompu.");
      else
        toast.success(
          res.capped
            ? `Zone partiellement téléchargée (${res.done} tuiles, limite atteinte).`
            : `Zone disponible hors-ligne (${res.done} tuiles).`
        );
    } catch (err) {
      console.error(err);
      toast.error("Échec du téléchargement de la zone.");
    } finally {
      prefetchAbort.current = null;
      setPrefetch({ running: false, done: 0, total: 0 });
    }
  };

  const cancelPrefetch = () => prefetchAbort.current?.abort();

  /* ---------------- EXPORT POUR STRAVA (manuel) ---------------- */
  // L'API Strava est désormais réservée aux abonnés payants. On télécharge
  // donc le GPX et on ouvre la page d'import Strava : l'utilisateur y dépose
  // le fichier. Gratuit, sans OAuth ni serverless.
  const handleExportForStrava = () => {
    exportToGpx(userPath, `${trackName}_run`);
    toast.info("GPX téléchargé — déposez-le sur la page Strava qui s'ouvre.");
    window.open("https://www.strava.com/upload/select", "_blank", "noopener");
  };

  /* ---------------- FORMATAGE DONNÉES ---------------- */
  const formatPace = (kmh: number) => {
    if (!kmh || kmh < 0.3) return "--:--";
    const minPerKm = 60 / kmh;
    const m = Math.floor(minPerKm);
    const s = Math.round((minPerKm - m) * 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const formatDuration = (ms: number) => {
    const total = Math.floor(ms / 1000);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
      : `${m}:${String(s).padStart(2, "0")}`;
  };

  /* ---------------- STOP À APPUI MAINTENU ---------------- */
  const HOLD_MS = 1200;
  const holdRaf = useRef<number | null>(null);
  const [holdProgress, setHoldProgress] = useState(0);

  const startHold = () => {
    const t0 = Date.now();
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / HOLD_MS);
      setHoldProgress(p);
      if (p >= 1) {
        cancelHold();
        handleStop();
      } else {
        holdRaf.current = requestAnimationFrame(tick);
      }
    };
    holdRaf.current = requestAnimationFrame(tick);
  };

  const cancelHold = () => {
    if (holdRaf.current) cancelAnimationFrame(holdRaf.current);
    holdRaf.current = null;
    setHoldProgress(0);
  };

  /* ---------------- UI ---------------- */
  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div
          ref={mapWrapper}
          className={
            raceMode
              ? "fixed top-0 left-0 w-full z-[100] overflow-hidden bg-background"
              : "relative h-[600px] bg-background"
          }
          style={
            raceMode && viewportH ? { height: `${viewportH}px` } : undefined
          }
        >
          <div ref={mapContainer} className="absolute inset-0" />

          {/* Vue DONNÉES (plein écran, par défaut pendant la course) */}
          {/* Vue DONNÉES — centrée sur l'action (Pause / Stop / Carte) */}
          {raceMode && view === "data" && (
            <div className="absolute inset-0 z-20 overflow-hidden bg-[#0f172a] text-white flex flex-col p-5">
              {/* Statut, en haut */}
              <div className="flex justify-center shrink-0">
                <span className="flex items-center gap-2 text-xs text-white/60">
                  <span
                    className={`inline-block h-2.5 w-2.5 rounded-full ${
                      isPaused
                        ? "bg-amber-400"
                        : wakeActive
                        ? "bg-green-400"
                        : "bg-red-400"
                    }`}
                  />
                  {isPaused ? "En pause" : wakeActive ? "Écran actif" : "Écran non maintenu"}
                </span>
              </div>

              {/* Chiffres — bloc compact centré */}
              <div className="flex-1 flex items-center justify-center">
                <div className="w-full grid grid-cols-2 gap-x-6 gap-y-8 text-center">
                <div>
                  <p className="text-xs uppercase tracking-wide text-white/50">Durée</p>
                  <p className="text-[clamp(2.25rem,11vw,3.5rem)] font-bold tabular-nums leading-tight">
                    {formatDuration(getMovingMs())}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-white/50">Distance</p>
                  <p className="text-[clamp(2.25rem,11vw,3.5rem)] font-bold tabular-nums leading-tight">
                    {distanceDone.toFixed(2)}
                  </p>
                  <p className="text-xs text-white/40 -mt-1">km</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-white/50">Allure</p>
                  <p className="text-[clamp(2.25rem,11vw,3.5rem)] font-bold tabular-nums leading-tight">
                    {formatPace(avgSpeed)}
                  </p>
                  <p className="text-xs text-white/40 -mt-1">min/km</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-white/50">
                    {freeMode ? "D+" : "Restant"}
                  </p>
                  <p className="text-[clamp(2.25rem,11vw,3.5rem)] font-bold tabular-nums leading-tight">
                    {freeMode
                      ? Math.round(elevationDone)
                      : nav
                      ? nav.remainingKm.toFixed(1)
                      : "--"}
                  </p>
                  <p className="text-xs text-white/40 -mt-1">
                    {freeMode ? "m" : "km"}
                  </p>
                </div>
                </div>
              </div>

              {!freeMode && nav?.offTrack && (
                <p className="text-center text-red-400 font-medium -mt-2">
                  ⚠ Hors trace ({formatDistanceM(nav.distanceToTrackM)})
                </p>
              )}

              {/* Trois boutons de taille identique, en bas */}
              <div className="grid grid-cols-3 gap-2 shrink-0">
                <button
                  onClick={isPaused ? resumeTracking : pauseTracking}
                  className="h-[clamp(5rem,13vh,7rem)] rounded-2xl bg-white/15 hover:bg-white/25 active:bg-white/30 flex flex-col items-center justify-center gap-1.5 font-semibold"
                >
                  {isPaused ? (
                    <Play className="h-8 w-8" />
                  ) : (
                    <Pause className="h-8 w-8" />
                  )}
                  <span className="text-sm">{isPaused ? "Reprendre" : "Pause"}</span>
                </button>

                <button
                  onPointerDown={startHold}
                  onPointerUp={cancelHold}
                  onPointerLeave={cancelHold}
                  onPointerCancel={cancelHold}
                  onContextMenu={(e) => e.preventDefault()}
                  style={{ WebkitTouchCallout: "none", WebkitUserSelect: "none" }}
                  className="relative h-[clamp(5rem,13vh,7rem)] rounded-2xl bg-red-600/90 overflow-hidden flex flex-col items-center justify-center gap-1.5 font-semibold select-none touch-none"
                >
                  <span
                    className="absolute inset-0 bg-red-500 origin-left"
                    style={{ transform: `scaleX(${holdProgress})` }}
                  />
                  <Square className="relative h-8 w-8 fill-current" />
                  <span className="relative text-sm">
                    {holdProgress > 0 ? "Maintenez…" : "Stop"}
                  </span>
                </button>

                <button
                  onClick={() => {
                    setView("map");
                    setTimeout(() => map.current?.resize(), 100);
                  }}
                  className="h-[clamp(5rem,13vh,7rem)] rounded-2xl bg-white/15 hover:bg-white/25 active:bg-white/30 flex flex-col items-center justify-center gap-1.5 font-semibold"
                >
                  <MapIcon className="h-8 w-8" />
                  <span className="text-sm">Carte</span>
                </button>
              </div>
            </div>
          )}

          {/* En course : seulement la bascule Données, bien visible */}
          {raceMode && view === "map" && (
            <button
              onClick={() => setView("data")}
              className="absolute top-4 left-4 z-10 flex items-center gap-2 rounded-full bg-[#0f172a] text-white px-5 py-3 text-base font-semibold shadow-lg"
            >
              <Gauge className="h-5 w-5" />
              Données
            </button>
          )}

          {raceMode && view === "map" && (
            <div className="absolute bottom-6 inset-x-4 z-10 space-y-2">
              {(!freeMode && nav?.offTrack) || !currentPosition ? (
                <p className="rounded-xl bg-red-600 text-white px-4 py-3 text-center font-semibold shadow-lg">
                  {currentPosition && nav
                    ? `⚠ Hors trace (${formatDistanceM(nav.distanceToTrackM)})`
                    : "Recherche de votre position…"}
                </p>
              ) : null}
              <div className="flex gap-2">
                <button
                  onClick={showMe}
                  disabled={!currentPosition}
                  className="flex-1 flex items-center justify-center gap-2 rounded-full bg-[#0f172a] text-white px-4 py-3 font-semibold shadow-lg disabled:opacity-50"
                >
                  <LocateFixed className="h-5 w-5" />
                  Ma position
                </button>
                {!freeMode && (
                  <button
                    onClick={showBoth}
                    className="flex-1 flex items-center justify-center gap-2 rounded-full bg-[#0f172a] text-white px-4 py-3 font-semibold shadow-lg"
                  >
                    <Route className="h-5 w-5" />
                    Voir tout
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Avant le départ : carte de contrôle complète */}
          {!raceMode && (
          <div
            ref={panelRef}
            className="absolute top-4 left-4 z-10 w-64 sm:w-72 max-w-[calc(100%-2rem)]">
            <Card className="p-4 bg-card/95 space-y-2.5">
              <h3 className="font-semibold text-sm">
                {freeMode ? "Sortie libre" : trackName}
              </h3>

              <Button
                size="sm"
                onClick={isTracking ? handleStop : handleStart}
                variant={isTracking ? "destructive" : "default"}
                className="w-full"
              >
                <Navigation className="h-4 w-4 mr-2" />
                {isTracking ? "Stop" : "Start"}
              </Button>

              {!isTracking && (
                <div className="space-y-1.5">
                  <p className="text-sm" role="status">
                    {gpsStatus === "denied"
                      ? "Localisation refusée. Autorisez-la dans les réglages du navigateur."
                      : gpsStatus === "unavailable"
                      ? "Position introuvable. Vérifiez que la localisation du téléphone est activée."
                      : !currentPosition
                      ? "Recherche de votre position…"
                      : !freeMode && nav?.offTrack
                      ? `Vous êtes à ${formatDistanceM(nav.distanceToTrackM)} de la trace`
                      : !freeMode && nav
                      ? "Vous êtes sur la trace"
                      : "Position trouvée"}
                    {gpsStatus === "ok" &&
                      currentPosition &&
                      currentPosition.accuracyM > PRECISE_M &&
                      ` (à ${formatDistanceM(currentPosition.accuracyM)} près)`}
                  </p>
                  {currentPosition && (
                    <div className="flex gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 px-2"
                        onClick={showMe}
                      >
                        Ma position
                      </Button>
                      {!freeMode && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="flex-1 px-2"
                          onClick={showBoth}
                        >
                          Voir tout
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {isTracking && (
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full"
                  onClick={isPaused ? resumeTracking : pauseTracking}
                >
                  {isPaused ? (
                    <>
                      <Play className="h-4 w-4 mr-2" />
                      Reprendre
                    </>
                  ) : (
                    <>
                      <Pause className="h-4 w-4 mr-2" />
                      Pause
                    </>
                  )}
                </Button>
              )}

              {isPaused && (
                <p className="text-sm text-center text-accent font-medium">
                  ⏸ En pause
                </p>
              )}

              {isTracking && !isPaused && (
                <div
                  className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-xs ${
                    wakeActive
                      ? "bg-green-500/10 text-green-700"
                      : "bg-destructive/10 text-destructive"
                  }`}
                >
                  <span
                    className={`inline-block h-2 w-2 rounded-full ${
                      wakeActive ? "bg-green-500" : "bg-destructive"
                    }`}
                  />
                  <span>
                    {wakeActive
                      ? "Écran maintenu actif"
                      : "Écran non maintenu — ne verrouillez pas"}
                  </span>
                </div>
              )}

              {/* Téléchargement hors-ligne de la zone */}
              {!prefetch.running ? (
                <div className="space-y-1.5">
                  {freeMode && (
                    <div className="flex items-center gap-1">
                      <span className="text-sm text-muted-foreground mr-1">
                        Rayon
                      </span>
                      {[3, 5, 10].map((r) => (
                        <button
                          key={r}
                          onClick={() => setPrefetchRadius(r)}
                          className={`flex-1 rounded px-2 py-1 text-sm border transition-colors ${
                            prefetchRadius === r
                              ? "bg-accent text-accent-foreground border-accent"
                              : "border-border hover:bg-muted"
                          }`}
                        >
                          {r} km
                        </button>
                      ))}
                    </div>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full"
                    onClick={startPrefetch}
                  >
                    <Download className="h-4 w-4 mr-2" />
                    Carte hors-ligne
                  </Button>
                </div>
              ) : (
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span>
                      Téléchargement…{" "}
                      {prefetch.total
                        ? `${Math.round((prefetch.done / prefetch.total) * 100)}%`
                        : ""}
                    </span>
                    <button
                      onClick={cancelPrefetch}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label="Annuler"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="h-1.5 w-full rounded bg-muted overflow-hidden">
                    <div
                      className="h-full bg-accent transition-all"
                      style={{
                        width: prefetch.total
                          ? `${(prefetch.done / prefetch.total) * 100}%`
                          : "0%",
                      }}
                    />
                  </div>
                </div>
              )}

              {/* Télécharger la zone visible (rectangle cadré à l'écran) */}
              {!prefetch.running && !zoneEstimate && (
                <Button
                  size="sm"
                  variant="outline"
                  className="w-full"
                  onClick={openZonePanel}
                >
                  <Download className="h-4 w-4 mr-2" />
                  Zone visible
                </Button>
              )}

              {!prefetch.running && zoneEstimate && (
                <div className="space-y-2 rounded-md border border-border p-2">
                  <p className="text-sm">
                    ≈ <b>{zoneEstimate.tiles}</b> tuiles ·{" "}
                    <b>~{zoneEstimate.megabytes} Mo</b> · ~{zoneEstimate.minutes} min
                  </p>
                  <label className="flex items-center gap-1.5 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hiRes}
                      onChange={(e) => {
                        setHiRes(e.target.checked);
                        const b = currentBounds();
                        if (b)
                          setZoneEstimate(
                            estimateBounds(
                              b,
                              e.target.checked ? [13, 14, 15, 16] : [13, 14, 15]
                            )
                          );
                      }}
                    />
                    Haute résolution (zoom 16)
                  </label>
                  {zoneEstimate.tiles > 3000 && (
                    <p className="text-sm text-destructive">
                      Zone volumineuse : une partie pourrait être purgée du cache.
                    </p>
                  )}
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={downloadZone}
                    >
                      Télécharger
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setZoneEstimate(null)}
                    >
                      Annuler
                    </Button>
                  </div>
                </div>
              )}

              {isTracking && (
                <div className="text-sm space-y-1">
                  <p><b>{distanceDone.toFixed(2)} km</b> parcourus</p>
                  <p><b>{Math.round(elevationDone)} m</b> D+</p>
                  <p><b>{avgSpeed.toFixed(1)} km/h</b></p>
                  {nav && (
                    <p className="text-muted-foreground">
                      Reste <b>{nav.remainingKm.toFixed(2)} km</b> / {totalKm.toFixed(1)}
                    </p>
                  )}
                </div>
              )}

              {isTracking && nav?.offTrack && (
                <div className="flex items-center gap-1.5 rounded-md bg-destructive/10 px-2 py-1.5 text-xs text-destructive">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Hors trace ({formatDistanceM(nav.distanceToTrackM)})
                  </span>
                </div>
              )}

              {!isTracking && userPath.length > 0 && (
                <div className="space-y-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    onClick={() => exportToGpx(userPath, `${trackName}_run`)}
                  >
                    Export GPX
                  </Button>
                  <Button
                    size="sm"
                    className="w-full bg-[#fc4c02] hover:bg-[#e34402] text-white"
                    onClick={handleExportForStrava}
                  >
                    <Upload className="h-4 w-4 mr-2" />
                    Exporter pour Strava
                  </Button>
                </div>
              )}
            </Card>
          </div>
          )}

          {/* Barre de progression en bas de carte */}
          {isTracking && nav && (
            <div className="absolute bottom-0 left-0 right-0 z-10 h-1.5 bg-black/10">
              <div
                className="h-full bg-accent transition-all duration-500"
                style={{ width: `${Math.round(nav.progressRatio * 100)}%` }}
              />
            </div>
          )}
        </div>
      </Card>

      {!freeMode && (
        <ElevationProfile track={track} currentCumDist={nav?.currentCumDist} />
      )}
    </div>
  );
};

export default MapView;
