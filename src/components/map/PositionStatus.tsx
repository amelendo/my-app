// Avant le départ : où l'on est par rapport à la trace, et cadrage de la carte.
import { Button } from "@/components/ui/button";
import type { GpsStatus, LivePosition } from "@/hooks/useLivePosition";
import { formatDistanceM } from "@/utils/format";
import type { NavInfo } from "@/utils/navigation";

interface PositionStatusProps {
  gps: GpsStatus;
  position: LivePosition | null;
  precise: boolean;
  nav: NavInfo | null;
  onShowMe: () => void;
  onShowAll?: () => void; // absent en sortie libre
}

const PositionStatus = ({
  gps,
  position,
  precise,
  nav,
  onShowMe,
  onShowAll,
}: PositionStatusProps) => {
  let text: string;
  if (gps.error) text = gps.error.message;
  else if (!position) text = "Recherche de votre position…";
  else {
    text = !nav
      ? "Position trouvée"
      : nav.offTrack
      ? `Vous êtes à ${formatDistanceM(nav.distanceToTrackM)} de la trace`
      : "Vous êtes sur la trace";
    if (!precise) text += ` (à ${formatDistanceM(position.accuracyM)} près)`;
  }

  return (
    <div className="space-y-1.5">
      <p className="text-sm" role="status">
        {text}
      </p>
      {position && (
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="flex-1 px-2"
            onClick={onShowMe}
          >
            Ma position
          </Button>
          {onShowAll && (
            <Button
              size="sm"
              variant="outline"
              className="flex-1 px-2"
              onClick={onShowAll}
            >
              Voir tout
            </Button>
          )}
        </div>
      )}
    </div>
  );
};

export default PositionStatus;
