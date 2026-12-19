// Avant le départ : où l'on est par rapport à la trace, et cadrage de la carte.
import { Button } from "@/components/ui/button";
import type { GpsStatus, LivePosition } from "@/hooks/useLivePosition";
import { cn } from "@/lib/utils";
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

  const dot = gps.error
    ? "bg-destructive"
    : !position
    ? "bg-warning animate-pulse"
    : nav?.offTrack
    ? "bg-warning"
    : "bg-success";

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2 rounded-xl bg-muted/50 px-2.5 py-2">
        <span
          aria-hidden="true"
          className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", dot)}
        />
        <p className="text-xs leading-snug text-muted-foreground" role="status">
          {text}
        </p>
      </div>
      {position && (
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant="outline"
            className="h-9 flex-1 px-2 text-xs"
            onClick={onShowMe}
          >
            Ma position
          </Button>
          {onShowAll && (
            <Button
              size="sm"
              variant="outline"
              className="h-9 flex-1 px-2 text-xs"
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
