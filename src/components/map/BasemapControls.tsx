// Choix du fond de carte (Plan IGN v2, OpenTopoMap, OSM, Mapbox) et des
// calques topographiques (courbes de niveau IGN, sentiers GR/PR).
import { Layers } from "lucide-react";
import { BASEMAP_ORDER, BASEMAPS, type BasemapId } from "@/core/basemaps";
import { cn } from "@/lib/utils";
import type { MapPrefs } from "@/lib/mapPrefs";

interface BasemapControlsProps {
  prefs: MapPrefs;
  onChange: (prefs: MapPrefs) => void;
  hikingLoading?: boolean;
  /** Masque la case GR/PR quand l'écran n'affiche pas ce calque (planificateur). */
  showHiking?: boolean;
}

const BasemapControls = ({
  prefs,
  onChange,
  hikingLoading,
  showHiking = true,
}: BasemapControlsProps) => {
  const ign = prefs.basemap === "ign";
  const contoursOn = ign || prefs.contours;
  return (
    <section className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-2.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
        <Layers className="h-3.5 w-3.5 text-accent-ink" />
        Fond de carte
      </p>
      <div className="grid grid-cols-2 gap-1.5">
        {BASEMAP_ORDER.map((id: BasemapId) => (
          <button
            key={id}
            type="button"
            title={BASEMAPS[id].label}
            aria-pressed={prefs.basemap === id}
            onClick={() => onChange({ ...prefs, basemap: id })}
            className={cn(
              "rounded-lg border px-2 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              prefs.basemap === id
                ? "border-accent bg-accent text-accent-foreground shadow-soft"
                : "border-border bg-card text-muted-foreground hover:border-accent/40 hover:bg-muted hover:text-foreground"
            )}
          >
            {BASEMAPS[id].shortLabel}
          </button>
        ))}
      </div>
      <div className="flex gap-1.5">
        <label
          className={cn(
            "flex flex-1 items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1.5 text-xs",
            ign ? "cursor-not-allowed opacity-60" : "cursor-pointer"
          )}
          title={
            ign
              ? "Les courbes sont déjà dessinées dans le Plan IGN"
              : "Courbes de niveau IGN par-dessus le fond"
          }
        >
          <input
            type="checkbox"
            checked={contoursOn}
            disabled={ign}
            onChange={(e) =>
              onChange({ ...prefs, contours: e.target.checked })
            }
          />
          Courbes{ign ? " (incluses)" : ""}
        </label>
        {showHiking && (
          <label className="flex flex-1 cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-card px-2 py-1.5 text-xs">
            <input
              type="checkbox"
              checked={prefs.hiking}
              onChange={(e) => onChange({ ...prefs, hiking: e.target.checked })}
            />
            GR/PR{hikingLoading ? "…" : ""}
          </label>
        )}
      </div>
    </section>
  );
};

export default BasemapControls;
