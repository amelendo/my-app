// Écran de sortie : carte, panneau de départ, puis écran de course.
// Le détail est dans les hooks (useTrailMap, useTracker, useRunSave) et dans
// components/map et components/race.
import { useEffect, useRef, useState } from "react";
import { Navigation } from "lucide-react";
import { toast } from "sonner";
import ElevationProfile from "@/components/ElevationProfile";
import ExportButtons from "@/components/map/ExportButtons";
import OfflinePanel from "@/components/map/OfflinePanel";
import PositionStatus from "@/components/map/PositionStatus";
import RaceMapOverlay from "@/components/race/RaceMapOverlay";
import RaceScreen from "@/components/race/RaceScreen";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ACCURACY_MAX_M } from "@/core/trackerEngine";
import { useLivePosition, type LivePosition } from "@/hooks/useLivePosition";
import { useRunSave } from "@/hooks/useRunSave";
import { useScrollLock } from "@/hooks/useScrollLock";
import { useTracker } from "@/hooks/useTracker";
import { useTrailMap } from "@/hooks/useTrailMap";
import { useViewportHeight } from "@/hooks/useViewportHeight";
import type { TrackPoint } from "@/utils/gpxParser";
import { computeNavInfo, type NavInfo } from "@/utils/navigation";

const FAR_M = 500; // au-delà, la carte se cadre seule sur vous ET la trace

interface MapViewProps {
  track: TrackPoint[]; // vide en sortie libre ; référence stable attendue
  trackName: string;
  resumeInitial?: TrackPoint[]; // tracé à reprendre (course interrompue)
}

const MapView = ({ track, trackName, resumeInitial }: MapViewProps) => {
  const freeMode = track.length === 0;
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const [position, setPosition] = useState<LivePosition | null>(null);
  const [nav, setNav] = useState<NavInfo | null>(null);
  const [view, setView] = useState<"data" | "map">("data");
  const [follow, setFollow] = useState(true); // en course, la carte vous suit
  const lastNearest = useRef(0);
  const autoFramed = useRef(false);

  const tracker = useTracker(setPosition);
  const { isTracking, isPaused, userPath, pointCount } = tracker;
  const gps = useLivePosition(!isTracking, setPosition);
  const saveFinished = useRunSave();
  const viewportHeight = useViewportHeight();
  const map = useTrailMap(container, panel, track, () => setFollow(false));
  const { ready, drawPath, showPosition, follow: followOnMap, frame, resize } = map;
  const precise = position !== null && position.accuracyM <= ACCURACY_MAX_M;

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
  };

  const handleStart = () => {
    enterRace();
    tracker.startTracking(freeMode);
    toast.info("Gardez l'écran allumé pour un suivi continu.", {
      duration: 5000,
    });
  };

  const handleStop = () => {
    const finished = tracker.stopTracking();
    if (finished) void saveFinished(finished, freeMode ? "Trail" : trackName);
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

  /* ---------------- Affichage ---------------- */
  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div
          className={
            isTracking
              ? "fixed top-0 left-0 w-full z-[100] overflow-hidden bg-background"
              : "relative h-[600px] bg-background"
          }
          style={isTracking ? { height: `${viewportHeight}px` } : undefined}
        >
          <div ref={container} className="absolute inset-0" />

          {isTracking && view === "data" && (
            <RaceScreen
              isPaused={isPaused}
              wakeActive={tracker.wakeActive}
              distanceKm={tracker.distanceDone}
              elevationM={tracker.elevationDone}
              avgSpeedKmh={tracker.avgSpeed}
              getMovingMs={tracker.getMovingMs}
              nav={nav}
              freeMode={freeMode}
              onTogglePause={
                isPaused ? tracker.resumeTracking : tracker.pauseTracking
              }
              onStop={handleStop}
              onShowMap={() => setView("map")}
            />
          )}

          {isTracking && view === "map" && (
            <RaceMapOverlay
              hasPosition={position !== null}
              nav={nav}
              onShowData={() => setView("data")}
              onShowMe={showMe}
              onShowAll={freeMode ? undefined : showAll}
            />
          )}

          {!isTracking && (
            <div
              ref={panel}
              className="absolute top-4 left-4 z-10 w-64 sm:w-72 max-w-[calc(100%-2rem)]"
            >
              <Card className="p-4 bg-card/95 space-y-2.5">
                <h3 className="font-semibold text-sm">
                  {freeMode ? "Sortie libre" : trackName}
                </h3>
                <Button size="sm" onClick={handleStart} className="w-full">
                  <Navigation className="h-4 w-4 mr-2" />
                  Start
                </Button>
                <PositionStatus
                  gps={gps}
                  position={position}
                  precise={precise}
                  nav={nav}
                  onShowMe={showMe}
                  onShowAll={freeMode ? undefined : showAll}
                />
                <OfflinePanel
                  track={track}
                  position={position}
                  getBounds={map.getBounds}
                />
                {userPath.length > 0 && (
                  <ExportButtons points={userPath} trackName={trackName} />
                )}
              </Card>
            </div>
          )}

          {/* Avancement sur la trace */}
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
