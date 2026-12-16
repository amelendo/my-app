// Écran de course, vue Carte : retour aux données, alerte et cadrage.
import { Gauge, LocateFixed, Route } from "lucide-react";
import { formatDistanceM } from "@/utils/format";
import type { NavInfo } from "@/utils/navigation";

interface RaceMapOverlayProps {
  hasPosition: boolean;
  nav: NavInfo | null;
  onShowData: () => void;
  onShowMe: () => void;
  onShowAll?: () => void; // absent en sortie libre
}

const PILL =
  "flex items-center justify-center gap-2 rounded-full bg-[#0f172a] text-white py-3 font-semibold shadow-lg disabled:opacity-50";

const RaceMapOverlay = ({
  hasPosition,
  nav,
  onShowData,
  onShowMe,
  onShowAll,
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
        className={`absolute top-4 left-4 z-10 px-5 text-base ${PILL}`}
      >
        <Gauge className="h-5 w-5" />
        Données
      </button>

      <div className="absolute bottom-6 inset-x-4 z-10 space-y-2">
        {alert && (
          <p className="rounded-xl bg-red-600 text-white px-4 py-3 text-center font-semibold shadow-lg">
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
