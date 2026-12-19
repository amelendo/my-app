// Écran de course, vue Carte : retour aux données, repli, météo, alerte et
// cadrage.
import { CloudSun, Compass, Gauge, LocateFixed, Route } from "lucide-react";
import type { WeatherAlert } from "@/core/weather";
import { formatDistanceM } from "@/utils/format";
import type { NavInfo } from "@/utils/navigation";

interface RaceMapOverlayProps {
  hasPosition: boolean;
  nav: NavInfo | null;
  weatherAlert: WeatherAlert | null;
  onShowData: () => void;
  onShowMe: () => void;
  onShowAll?: () => void; // absent en sortie libre
  onOpenFallback: () => void;
  onOpenWeather: () => void;
}

const PILL =
  "flex items-center justify-center gap-2 rounded-full border border-white/10 bg-brand/90 py-3.5 font-semibold text-white shadow-lift backdrop-blur-md transition-colors hover:bg-brand disabled:opacity-50";

const RaceMapOverlay = ({
  hasPosition,
  nav,
  weatherAlert,
  onShowData,
  onShowMe,
  onShowAll,
  onOpenFallback,
  onOpenWeather,
}: RaceMapOverlayProps) => {
  const alert = !hasPosition
    ? "Recherche de votre position…"
    : nav?.offTrack
    ? `⚠ Hors trace (${formatDistanceM(nav.distanceToTrackM)})`
    : null;

  return (
    <>
      <button
        onClick={onShowData}
        className={`absolute top-[max(1rem,env(safe-area-inset-top))] left-4 z-10 px-5 text-base ${PILL}`}
      >
        <Gauge className="h-5 w-5 text-amber-300" />
        Données
      </button>

      <div className="absolute inset-x-4 bottom-[max(1.5rem,env(safe-area-inset-bottom))] z-10 space-y-2">
        <div className="flex gap-2">
          <button onClick={onOpenFallback} className={`flex-1 px-4 ${PILL}`}>
            <Compass className="h-5 w-5 text-amber-300" />
            Repli
          </button>
          <button onClick={onOpenWeather} className={`flex-1 px-4 ${PILL}`}>
            <CloudSun className="h-5 w-5 text-amber-300" />
            Météo
          </button>
        </div>
        {weatherAlert && (
          <p
            className={`rounded-xl px-4 py-3 text-center font-semibold shadow-lift ${
              weatherAlert.level === "danger"
                ? "bg-destructive text-destructive-foreground"
                : "bg-warning text-warning-foreground"
            }`}
          >
            {weatherAlert.message}
          </p>
        )}
        {alert && (
          <p className="rounded-xl bg-destructive px-4 py-3 text-center font-semibold text-destructive-foreground shadow-lift">
            {alert}
          </p>
        )}
        <div className="flex gap-2">
          <button
            onClick={onShowMe}
            disabled={!hasPosition}
            className={`flex-1 px-4 ${PILL}`}
          >
            <LocateFixed className="h-5 w-5" />
            Ma position
          </button>
          {onShowAll && (
            <button onClick={onShowAll} className={`flex-1 px-4 ${PILL}`}>
              <Route className="h-5 w-5" />
              Voir tout
            </button>
          )}
        </div>
      </div>
    </>
  );
};

export default RaceMapOverlay;
