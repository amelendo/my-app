// Panneau « Point de repli » : direction et distance vers la route, le
// sentier, la trace ou le point bas le plus proche.
import { Loader2, MapPin, Navigation } from "lucide-react";
import Sheet from "@/components/ui/sheet";
import {
  cardinalDirection,
  fallbackKindLabel,
  type FallbackTarget,
} from "@/core/fallback";
import { cn } from "@/lib/utils";
import { formatDistanceM } from "@/utils/format";

interface FallbackSheetProps {
  open: boolean;
  onClose: () => void;
  targets: FallbackTarget[];
  hasPosition: boolean;
  liveLoading: boolean;
  hasRoads: boolean;
  hasMarker: boolean;
  onShowOnMap: (target: FallbackTarget) => void;
  onClearMarker: () => void;
}

function targetTitle(t: FallbackTarget): string {
  const parts = [fallbackKindLabel(t.kind)];
  if (t.name) parts.push(t.name);
  else if (t.kind === "low" && t.ele !== undefined)
    parts.push(`${Math.round(t.ele)} m`);
  return parts.join(" · ");
}

const FallbackSheet = ({
  open,
  onClose,
  targets,
  hasPosition,
  liveLoading,
  hasRoads,
  hasMarker,
  onShowOnMap,
  onClearMarker,
}: FallbackSheetProps) => {
  if (!open) return null;

  return (
    <Sheet label="Point de repli" title="Point de repli" onClose={onClose}>
      {!hasPosition && (
        <p className="text-sm text-muted-foreground">
          En attente de votre position GPS…
        </p>
      )}

      {hasPosition && targets.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune issue connue pour le moment.
        </p>
      )}

      {targets.map((t, index) => {
        const primary = index === 0;
        return (
          <div
            key={`${t.kind}-${t.lat}-${t.lon}`}
            className={cn(
              "flex items-center gap-3 rounded-2xl border p-3 transition-colors",
              primary
                ? "border-accent/50 bg-accent/[0.08] shadow-soft"
                : "border-border/80 bg-card"
            )}
          >
            <span
              className={cn(
                "flex shrink-0 items-center justify-center rounded-full text-accent-foreground shadow-soft",
                primary
                  ? "h-12 w-12 bg-gradient-to-br from-accent to-amber-400"
                  : "h-10 w-10 bg-accent/80"
              )}
              style={{ transform: `rotate(${Math.round(t.bearingDeg)}deg)` }}
              aria-hidden
            >
              <Navigation
                className={cn(
                  "fill-current",
                  primary ? "h-6 w-6" : "h-5 w-5"
                )}
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">
                {targetTitle(t)}
                {primary ? " · le plus proche" : ""}
              </p>
              <p
                className={cn(
                  "tabular-nums",
                  primary
                    ? "text-base font-bold text-foreground"
                    : "text-sm text-muted-foreground"
                )}
              >
                {cardinalDirection(t.bearingDeg)} ·{" "}
                {formatDistanceM(t.distanceM)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onShowOnMap(t)}
              aria-label={`Afficher ${targetTitle(t)} sur la carte`}
              className="flex shrink-0 items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-2 text-xs font-medium shadow-sm transition-colors hover:border-accent/50 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <MapPin className="h-3.5 w-3.5 text-accent-ink" />
              Carte
            </button>
          </div>
        );
      })}

      {liveLoading && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-accent-ink" />
          Recherche de routes et sentiers autour de vous…
        </p>
      )}
      {!hasRoads && !liveLoading && (
        <p className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs leading-snug text-warning">
          Routes et sentiers non préparés : seuls la trace et le point bas sont
          proposés. Utilisez « Préparer le repli » avant le départ pour les
          avoir hors ligne.
        </p>
      )}
      {hasMarker && (
        <button
          type="button"
          onClick={onClearMarker}
          className="text-xs text-muted-foreground underline underline-offset-2 transition-colors hover:text-foreground"
        >
          Retirer le repère de la carte
        </button>
      )}
      <p className="text-[11px] leading-snug text-muted-foreground">
        La flèche indique la direction à suivre à vol d'oiseau. Adaptez
        l'itinéraire au terrain.
      </p>
    </Sheet>
  );
};

export default FallbackSheet;
