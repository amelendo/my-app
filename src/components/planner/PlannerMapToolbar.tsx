// Barre d'outils de la carte du planificateur : position, chargement des
// sentiers et choix du fond de carte (même préférence que la carte de course).
import { useState } from "react";
import { Layers, Loader2, LocateFixed, Map as MapIcon, X } from "lucide-react";
import BasemapControls from "@/components/map/BasemapControls";
import { Button } from "@/components/ui/button";
import { BASEMAPS } from "@/core/basemaps";
import type { MapPrefs } from "@/lib/mapPrefs";

interface PlannerMapToolbarProps {
  prefs: MapPrefs;
  onChangePrefs: (prefs: MapPrefs) => void;
  networkLoading: boolean;
  onLocate: () => void;
  onLoadNetwork: () => void;
}

export default function PlannerMapToolbar({
  prefs,
  onChangePrefs,
  networkLoading,
  onLocate,
  onLoadNetwork,
}: PlannerMapToolbarProps) {
  const [open, setOpen] = useState(false);
  const label = BASEMAPS[prefs.basemap].label;
  return (
    <div className="absolute left-3 top-3 z-10 flex max-w-[calc(100%-4.25rem)] flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-9 bg-card/95 px-3 text-xs shadow-soft backdrop-blur"
          onClick={onLocate}
        >
          <LocateFixed className="h-4 w-4" />
          Ma position
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-9 bg-card/95 px-3 text-xs shadow-soft backdrop-blur"
          onClick={onLoadNetwork}
          disabled={networkLoading}
        >
          {networkLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Layers className="h-4 w-4" />
          )}
          Charger les sentiers
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="h-9 bg-card/95 px-3 text-xs shadow-soft backdrop-blur"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`Fond de carte : ${label}`}
          title={`Fond de carte : ${label}`}
          onClick={() => setOpen((value) => !value)}
        >
          <MapIcon className="h-4 w-4" />
          {BASEMAPS[prefs.basemap].shortLabel}
        </Button>
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Choix du fond de carte"
          className="relative w-full max-w-[17.5rem] rounded-xl border border-border bg-card/95 p-1.5 shadow-soft backdrop-blur"
        >
          <BasemapControls
            prefs={prefs}
            onChange={onChangePrefs}
            showHiking={false}
          />
          <button
            type="button"
            aria-label="Fermer le choix du fond de carte"
            title="Fermer"
            onClick={() => setOpen(false)}
            className="absolute right-2 top-2 rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
