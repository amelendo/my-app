// Écran de course, vue Données : chiffres et trois grands boutons.
import { useEffect, useState } from "react";
import {
  CloudSun,
  Compass,
  Map as MapIcon,
  Pause,
  Play,
  Square,
} from "lucide-react";
import HoldButton from "@/components/race/HoldButton";
import type { WeatherAlert } from "@/core/weather";
import { formatDistanceM, formatDuration, formatPace } from "@/utils/format";
import type { NavInfo } from "@/utils/navigation";

interface RaceScreenProps {
  isPaused: boolean;
  wakeActive: boolean;
  distanceKm: number;
  elevationM: number;
  avgSpeedKmh: number;
  getMovingMs: () => number;
  nav: NavInfo | null; // null en sortie libre, ou avant la première position
  freeMode: boolean;
  weatherAlert: WeatherAlert | null; // alerte si la météo a déjà été chargée
  onTogglePause: () => void;
  onStop: () => void;
  onShowMap: () => void;
  onOpenFallback: () => void;
  onOpenWeather: () => void;
}

const BUTTON =
  "h-[clamp(5rem,13vh,7rem)] rounded-3xl border border-white/10 bg-white/10 hover:bg-white/15 active:bg-white/20 flex flex-col items-center justify-center gap-1.5 font-semibold transition-colors";
const PILL =
  "flex items-center gap-1.5 rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm font-medium transition-colors hover:bg-white/15";

const Figure = ({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) => (
  <div className="min-w-0">
    <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/50">
      {label}
    </p>
    <p className="mt-1.5 text-[clamp(2.1rem,10vw,3.25rem)] font-bold uppercase leading-none tabular-nums tracking-tight">
      {value}
    </p>
    {unit && (
      <p className="mt-1.5 text-[11px] font-medium uppercase tracking-widest text-white/45">
        {unit}
      </p>
    )}
  </div>
);

const RaceScreen = ({
  isPaused,
  wakeActive,
  distanceKm,
  elevationM,
  avgSpeedKmh,
  getMovingMs,
  nav,
  freeMode,
  weatherAlert,
  onTogglePause,
  onStop,
  onShowMap,
  onOpenFallback,
  onOpenWeather,
}: RaceScreenProps) => {
  // Le chrono avance chaque seconde, même sans nouvelle position
  const [, setTick] = useState(0);
  useEffect(() => {
    if (isPaused) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [isPaused]);

  const [dot, status] = isPaused
    ? ["bg-warning", "En pause"]
    : wakeActive
    ? ["bg-emerald-400", "Écran actif"]
    : ["bg-destructive", "Écran non maintenu"];

  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-brand text-white">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,_rgba(249,115,22,0.16),_transparent_55%)]" />
      <div className="relative flex h-full flex-col p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="flex shrink-0 justify-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-medium text-white/70 backdrop-blur-md">
            <span
              className={`inline-block h-2 w-2 rounded-full ${dot}`}
              aria-hidden="true"
            />
            {status}
          </span>
        </div>

        <div className="mt-3 flex shrink-0 justify-center gap-2">
          <button type="button" onClick={onOpenFallback} className={PILL}>
            <Compass className="h-4 w-4 text-amber-300" />
            Repli
          </button>
          <button type="button" onClick={onOpenWeather} className={PILL}>
            <CloudSun className="h-4 w-4 text-amber-300" />
            Météo
          </button>
        </div>

        {weatherAlert && (
          <p
            className={`mx-auto mt-3 max-w-md rounded-xl px-3.5 py-2 text-center text-sm font-semibold shadow-soft ${
              weatherAlert.level === "danger"
                ? "bg-destructive text-destructive-foreground"
                : "bg-warning text-warning-foreground"
            }`}
          >
            {weatherAlert.message}
          </p>
        )}

        <div className="flex min-h-0 flex-1 items-center justify-center py-4">
          <div className="w-full rounded-3xl border border-white/10 bg-white/[0.06] p-5 shadow-lift backdrop-blur-md">
            <div className="grid grid-cols-2 gap-x-4 gap-y-7 text-center">
              <Figure label="Durée" value={formatDuration(getMovingMs())} />
              <Figure label="Distance" value={distanceKm.toFixed(2)} unit="km" />
              <Figure
                label="Allure"
                value={formatPace(avgSpeedKmh)}
                unit="min/km"
              />
              {freeMode ? (
                <Figure label="D+" value={Math.round(elevationM)} unit="m" />
              ) : (
                <Figure
                  label="Restant"
                  value={nav ? nav.remainingKm.toFixed(1) : "--"}
                  unit="km"
                />
              )}
            </div>
          </div>
        </div>

        {nav?.offTrack && (
          <p className="-mt-2 mb-2 rounded-xl border border-destructive/40 bg-destructive/20 px-3 py-2 text-center text-sm font-semibold text-red-100">
            ⚠ Hors trace ({formatDistanceM(nav.distanceToTrackM)})
          </p>
        )}

        <div className="grid shrink-0 grid-cols-3 gap-2">
          <button onClick={onTogglePause} className={BUTTON}>
            {isPaused ? (
              <Play className="h-8 w-8 fill-current" />
            ) : (
              <Pause className="h-8 w-8 fill-current" />
            )}
            <span className="text-sm">{isPaused ? "Reprendre" : "Pause"}</span>
          </button>
          <HoldButton
            onHold={onStop}
            label="Stop"
            icon={<Square className="h-8 w-8 fill-current" />}
          />
          <button onClick={onShowMap} className={BUTTON}>
            <MapIcon className="h-8 w-8" />
            <span className="text-sm">Carte</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default RaceScreen;
