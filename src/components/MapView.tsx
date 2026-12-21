// Écran de sortie : carte, panneau de départ, puis écran de course.
// La logique est dans useMapScreen et les hooks ; les composants dans
// components/map, race, weather et safety.
import { useRef } from "react";
import ElevationProfile from "@/components/ElevationProfile";
import PermissionsGate from "@/components/PermissionsGate";
import ExportButtons from "@/components/map/ExportButtons";
import MapTools from "@/components/map/MapTools";
import OfflinePanel from "@/components/map/OfflinePanel";
import StartPanel from "@/components/map/StartPanel";
import RaceMapOverlay from "@/components/race/RaceMapOverlay";
import RaceScreen from "@/components/race/RaceScreen";
import {
  EmergencyAlertOverlay,
  FallCountdownOverlay,
} from "@/components/safety/FallOverlays";
import FallbackSheet from "@/components/safety/FallbackSheet";
import { Card } from "@/components/ui/card";
import WeatherSheet from "@/components/weather/WeatherSheet";
import { basemapCredits } from "@/core/basemaps";
import { useMapScreen } from "@/hooks/useMapScreen";
import { useViewportHeight } from "@/hooks/useViewportHeight";
import type { TrackPoint } from "@/utils/gpxParser";

interface MapViewProps {
  track: TrackPoint[]; // vide en sortie libre ; référence stable attendue
  trackName: string;
  resumeInitial?: TrackPoint[]; // tracé à reprendre (course interrompue)
}

const MapView = ({ track, trackName, resumeInitial }: MapViewProps) => {
  const container = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const viewportHeight = useViewportHeight();
  const screen = useMapScreen({ track, trackName, resumeInitial, container, panel });
  const {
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
  } = screen;

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div
          className={
            isTracking
              ? "fixed top-0 left-0 w-full z-[100] overflow-hidden bg-background"
              : "relative h-[520px] bg-background sm:h-[600px]"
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
              weatherAlert={weather.alert}
              onTogglePause={
                isPaused ? tracker.resumeTracking : tracker.pauseTracking
              }
              onStop={handleStop}
              onShowMap={() => setView("map")}
              onOpenFallback={openFallback}
              onOpenWeather={openWeather}
            />
          )}

          {isTracking && view === "map" && (
            <RaceMapOverlay
              hasPosition={position !== null}
              nav={nav}
              weatherAlert={weather.alert}
              onShowData={() => setView("data")}
              onShowMe={showMe}
              onShowAll={freeMode ? undefined : showAll}
              onOpenFallback={openFallback}
              onOpenWeather={openWeather}
            />
          )}

          {!isTracking && (
            <StartPanel
              panelRef={panel}
              freeMode={freeMode}
              trackName={trackName}
              native={native}
              onStart={handleStart}
              onShowPermissions={() => setShowPermissions(true)}
              gps={gps}
              position={position}
              precise={precise}
              nav={nav}
              trailhead={trailhead}
              onShowMe={showMe}
              onShowAll={freeMode ? undefined : showAll}
            >
              <OfflinePanel
                track={track}
                position={position}
                getBounds={map.getBounds}
              />
              <MapTools
                prefs={mapPrefs}
                onChangePrefs={setMapPrefs}
                hikingLoading={hiking.loading}
                onOpenWeather={openWeather}
                fallbackPrep={fallback.prep}
                cacheInfo={fallback.cacheInfo}
                onPrepareFallback={() => void fallback.prepare()}
                native={native}
                fallPrefs={fall.prefs}
                onChangeFallPrefs={fall.setPrefs}
                smsPermission={fall.smsPermission}
                onRequestSms={fall.requestSms}
              />
              {userPath.length > 0 && (
                <ExportButtons points={userPath} trackName={trackName} />
              )}
            </StartPanel>
          )}

          {/* Avancement sur la trace */}
          {isTracking && nav && (
            <div className="absolute bottom-0 left-0 right-0 z-10 h-1.5 bg-black/10">
              <div
                className="h-full bg-gradient-to-r from-accent to-amber-300 transition-all duration-500"
                style={{ width: `${Math.round(nav.progressRatio * 100)}%` }}
              />
            </div>
          )}

          {/* Mentions légales des fonds et calques */}
          <div
            className={`pointer-events-none absolute z-10 max-w-[75%] text-right text-[10px] leading-tight ${
              isTracking
                ? "top-1 left-1/2 -translate-x-1/2"
                : "bottom-3 right-1"
            }`}
          >
            <span className="rounded-md border border-border/60 bg-card/85 px-1.5 py-0.5 text-foreground shadow-sm backdrop-blur-sm">
              {basemapCredits(
                mapPrefs.basemap,
                mapPrefs.contours,
                mapPrefs.hiking
              )}
            </span>
          </div>

          <WeatherSheet
            open={weatherOpen}
            onClose={closeWeather}
            weather={weather}
            inRace={isTracking}
            distanceKm={tracker.distanceDone}
            elevationDone={tracker.elevationDone}
            avgSpeedKmh={tracker.avgSpeed}
          />

          <FallbackSheet
            open={fallbackOpen}
            onClose={closeFallback}
            targets={fallback.targets}
            hasPosition={position !== null}
            liveLoading={fallback.liveLoading}
            hasRoads={fallback.ways.length > 0}
            hasMarker={fallbackTarget !== null}
            onShowOnMap={showFallbackOnMap}
            onClearMarker={() => setFallbackTarget(null)}
          />
        </div>
      </Card>

      {!freeMode && (
        <ElevationProfile track={track} currentCumDist={nav?.currentCumDist} />
      )}

      {showPermissions && (
        <PermissionsGate
          onClose={() => setShowPermissions(false)}
          onStart={confirmPermissions}
        />
      )}

      {fall.suspectedAt !== null && (
        <FallCountdownOverlay
          sinceMs={fall.suspectedAt}
          countdownS={fall.countdownS}
          onCancel={() => void fall.cancelSuspected()}
        />
      )}
      {fall.alert && (
        <EmergencyAlertOverlay
          alert={fall.alert}
          onDismiss={() => void fall.dismissAlert()}
        />
      )}
    </div>
  );
};

export default MapView;
