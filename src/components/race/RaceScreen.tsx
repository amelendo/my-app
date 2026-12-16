// Écran de course, vue Données : chiffres et trois grands boutons.
import { useEffect, useState } from "react";
import { Map as MapIcon, Pause, Play, Square } from "lucide-react";
import HoldButton from "@/components/race/HoldButton";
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
  onTogglePause: () => void;
  onStop: () => void;
  onShowMap: () => void;
}

const BUTTON =
  "h-[clamp(5rem,13vh,7rem)] rounded-2xl bg-white/15 hover:bg-white/25 active:bg-white/30 flex flex-col items-center justify-center gap-1.5 font-semibold";

const Figure = ({
  label,
  value,
  unit,
}: {
  label: string;
  value: string | number;
  unit?: string;
}) => (
  <div>
    <p className="text-xs uppercase tracking-wide text-white/50">{label}</p>
    <p className="text-[clamp(2.25rem,11vw,3.5rem)] font-bold tabular-nums leading-tight">
      {value}
    </p>
    {unit && <p className="text-xs text-white/40 -mt-1">{unit}</p>}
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
  onTogglePause,
  onStop,
  onShowMap,
}: RaceScreenProps) => {
  // Le chrono avance chaque seconde, même sans nouvelle position
  const [, setTick] = useState(0);
  useEffect(() => {
    if (isPaused) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [isPaused]);

  const [dot, status] = isPaused
    ? ["bg-amber-400", "En pause"]
    : wakeActive
    ? ["bg-green-400", "Écran actif"]
    : ["bg-red-400", "Écran non maintenu"];

  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-[#0f172a] text-white flex flex-col p-5">
      <div className="flex justify-center shrink-0">
        <span className="flex items-center gap-2 text-xs text-white/60">
          <span className={`inline-block h-2.5 w-2.5 rounded-full ${dot}`} />
          {status}
        </span>
      </div>

      <div className="flex-1 flex items-center justify-center">
        <div className="w-full grid grid-cols-2 gap-x-6 gap-y-8 text-center">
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

      {nav?.offTrack && (
        <p className="text-center text-red-400 font-medium -mt-2">
          ⚠ Hors trace ({formatDistanceM(nav.distanceToTrackM)})
        </p>
      )}

      <div className="grid grid-cols-3 gap-2 shrink-0">
        <button onClick={onTogglePause} className={BUTTON}>
          {isPaused ? <Play className="h-8 w-8" /> : <Pause className="h-8 w-8" />}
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
  );
};

export default RaceScreen;
