// Panneau posé sur la carte avant le départ : titre, bouton Start, état GPS
// et outils repliables (carte hors-ligne, météo, repli, export).
import { useState, type ReactNode, type RefObject } from "react";
import {
  ChevronDown,
  Footprints,
  MapPinned,
  Navigation,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import PositionStatus from "@/components/map/PositionStatus";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { GpsStatus, LivePosition } from "@/hooks/useLivePosition";
import type { TrailheadControls } from "@/hooks/useTrailheadTrip";
import { cn } from "@/lib/utils";
import { formatDistanceM } from "@/utils/format";
import type { NavInfo } from "@/utils/navigation";

interface StartPanelProps {
  panelRef: RefObject<HTMLDivElement>;
  freeMode: boolean;
  trackName: string;
  native: boolean;
  onStart: () => void;
  onShowPermissions: () => void;
  gps: GpsStatus;
  position: LivePosition | null;
  precise: boolean;
  nav: NavInfo | null;
  trailhead?: TrailheadControls;
  onShowMe: () => void;
  onShowAll?: () => void;
  children?: ReactNode;
}

const StartPanel = ({
  panelRef,
  freeMode,
  trackName,
  native,
  onStart,
  onShowPermissions,
  gps,
  position,
  precise,
  nav,
  trailhead,
  onShowMe,
  onShowAll,
  children,
}: StartPanelProps) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const canGoToStart = !freeMode && Boolean(trailhead?.start);
  const returned = canGoToStart && Boolean(trailhead?.returned);

  return (
    <div
      ref={panelRef}
      className="absolute left-3 top-3 z-10 max-h-[calc(100%-1.5rem)] w-64 max-w-[calc(100%-1.5rem)] overflow-y-auto rounded-2xl sm:left-4 sm:top-4 sm:w-72"
    >
      <Card className="space-y-2.5 border-border/70 bg-card/95 p-3.5 shadow-lift backdrop-blur-md sm:p-4">
        <div className="space-y-0.5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent-ink">
            {freeMode ? "Enregistrement libre" : "Trace GPX"}
          </p>
          <h3 className="truncate text-sm font-semibold">
            {freeMode ? "Sortie libre" : trackName}
          </h3>
        </div>

        {returned && trailhead && (
          <div
            aria-live="polite"
            className="space-y-1.5 rounded-xl border border-accent/40 bg-accent/10 p-2.5 animate-fade-in"
          >
            <p className="text-xs font-semibold text-accent-ink">
              {trailhead.atTrailhead
                ? "Vous êtes au départ"
                : "De retour vers la trace ?"}
            </p>
            <p className="text-[11px] leading-snug text-muted-foreground">
              {trailhead.atTrailhead
                ? "Trace prête : démarrez l'enregistrement quand vous voulez."
                : trailhead.distanceM !== null
                  ? `Départ à ${formatDistanceM(trailhead.distanceM)}. Démarrez la trace quand vous y êtes.`
                  : "Google Maps vous a guidé jusqu'au départ. Démarrez la trace quand vous êtes prêt."}
            </p>
            <div className="flex gap-1.5">
              <Button
                size="sm"
                variant="accent"
                onClick={onStart}
                className="h-9 flex-1 px-2 text-xs"
              >
                <Footprints className="h-3.5 w-3.5" />
                Démarrer la trace
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={trailhead.dismiss}
                className="h-9 px-2 text-xs"
              >
                Plus tard
              </Button>
            </div>
          </div>
        )}

        <Button
          variant="accent"
          onClick={onStart}
          className={cn(
            "h-12 w-full text-base",
            returned && "ring-2 ring-accent ring-offset-2 ring-offset-card"
          )}
        >
          <Navigation className="h-4 w-4 fill-current" />
          Start
        </Button>

        {canGoToStart && trailhead && (
          <Button
            size="sm"
            variant="outline"
            onClick={trailhead.go}
            className="w-full"
            title="Ouvrir l'itinéraire vers le départ dans Google Maps"
          >
            <MapPinned className="h-4 w-4" />
            Aller au départ
            {trailhead.distanceM !== null && (
              <span className="tabular-nums text-muted-foreground">
                · {formatDistanceM(trailhead.distanceM)}
              </span>
            )}
          </Button>
        )}

        {native && (
          <Button
            size="sm"
            variant="outline"
            onClick={onShowPermissions}
            className="w-full"
          >
            <ShieldCheck className="h-4 w-4" />
            Autorisations GPS
          </Button>
        )}

        <PositionStatus
          gps={gps}
          position={position}
          precise={precise}
          nav={nav}
          onShowMe={onShowMe}
          onShowAll={onShowAll}
        />

        <div className="border-t border-border/70 pt-2">
          <button
            type="button"
            onClick={() => setToolsOpen((open) => !open)}
            aria-expanded={toolsOpen}
            className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Outils et options
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 transition-transform duration-200",
                toolsOpen && "rotate-180"
              )}
            />
          </button>
          <div
            className={cn(
              "space-y-3 pt-2",
              toolsOpen ? "animate-fade-in" : "hidden"
            )}
          >
            {children}
          </div>
        </div>
      </Card>
    </div>
  );
};

export default StartPanel;
