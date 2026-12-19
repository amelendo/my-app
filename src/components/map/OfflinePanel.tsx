// Téléchargement des cartes avant le départ : trace ou rayon, et zone visible.
import { useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefetch, zoomsFor } from "@/hooks/usePrefetch";
import { MAP_STYLE } from "@/hooks/useTrailMap";
import { cn } from "@/lib/utils";
import type { TrackPoint } from "@/utils/gpxParser";
import { estimateBounds, type Bounds } from "@/utils/prefetchTiles";
import { toast } from "sonner";

const RADII_KM = [3, 5, 10];

interface OfflinePanelProps {
  track: TrackPoint[]; // vide en sortie libre
  position: { lat: number; lon: number } | null;
  getBounds: () => Bounds | null;
}

const OfflinePanel = ({ track, position, getBounds }: OfflinePanelProps) => {
  const prefetch = usePrefetch(MAP_STYLE);
  const [radiusKm, setRadiusKm] = useState(3);
  const [hiRes, setHiRes] = useState(false); // ajoute le zoom 16
  const [zone, setZone] = useState<Bounds | null>(null); // zone à confirmer
  const freeMode = track.length === 0;

  if (prefetch.progress) {
    const { done, total } = prefetch.progress;
    const percent = total ? Math.round((done / total) * 100) : 0;
    return (
      <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/30 p-2.5">
        <div className="flex items-center justify-between text-xs font-medium">
          <span>Téléchargement… {total ? `${percent}%` : ""}</span>
          <button
            onClick={prefetch.cancel}
            className="rounded-full p-0.5 text-muted-foreground hover:text-destructive"
            aria-label="Annuler"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent to-amber-300 transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>
    );
  }

  const openZone = () => {
    const bounds = getBounds();
    if (bounds) setZone(bounds);
    else toast.error("Zone indisponible.");
  };

  const downloadZone = () => {
    const bounds = getBounds(); // la carte a pu bouger depuis l'estimation
    setZone(null);
    if (bounds) void prefetch.downloadBounds(bounds, hiRes);
  };

  const estimate = zone && estimateBounds(zone, zoomsFor(hiRes));

  return (
    <section className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-2.5">
      {freeMode && (
        <div className="flex items-center gap-1.5">
          <span className="mr-0.5 text-xs font-medium text-muted-foreground">
            Rayon
          </span>
          {RADII_KM.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={radiusKm === r}
              onClick={() => setRadiusKm(r)}
              className={cn(
                "flex-1 whitespace-nowrap rounded-lg border px-1.5 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                radiusKm === r
                  ? "border-accent bg-accent text-accent-foreground shadow-soft"
                  : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {r} km
            </button>
          ))}
        </div>
      )}
      <Button
        size="sm"
        variant="outline"
        className="w-full justify-start"
        onClick={() =>
          void (freeMode
            ? prefetch.downloadAround(position, radiusKm)
            : prefetch.downloadTrack(track))
        }
      >
        <Download className="h-4 w-4 text-accent-ink" />
        Carte hors-ligne
      </Button>

      {!estimate ? (
        <Button
          size="sm"
          variant="outline"
          className="w-full justify-start"
          onClick={openZone}
        >
          <Download className="h-4 w-4 text-accent-ink" />
          Zone visible
        </Button>
      ) : (
        <div className="space-y-2 rounded-xl border border-border bg-card p-2.5 animate-fade-in">
          <p className="text-xs">
            ≈ <b>{estimate.tiles}</b> tuiles · <b>~{estimate.megabytes} Mo</b> ·
            ~{estimate.minutes} min
          </p>
          <label className="flex cursor-pointer items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={hiRes}
              onChange={(e) => {
                setHiRes(e.target.checked);
                setZone(getBounds() ?? zone);
              }}
            />
            Haute résolution (zoom 16)
          </label>
          {estimate.tiles > 3000 && (
            <p className="text-xs text-destructive">
              Zone volumineuse : une partie pourrait être purgée du cache.
            </p>
          )}
          <div className="flex gap-1.5">
            <Button size="sm" className="flex-1" onClick={downloadZone}>
              Télécharger
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setZone(null)}>
              Annuler
            </Button>
          </div>
        </div>
      )}
    </section>
  );
};

export default OfflinePanel;
