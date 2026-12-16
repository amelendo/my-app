// Téléchargement des cartes avant le départ : trace ou rayon, et zone visible.
import { useState } from "react";
import { Download, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePrefetch, zoomsFor } from "@/hooks/usePrefetch";
import { MAP_STYLE } from "@/hooks/useTrailMap";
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
      <div className="space-y-1">
        <div className="flex items-center justify-between text-sm">
          <span>Téléchargement… {total ? `${percent}%` : ""}</span>
          <button
            onClick={prefetch.cancel}
            className="text-muted-foreground hover:text-destructive"
            aria-label="Annuler"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="h-1.5 w-full rounded bg-muted overflow-hidden">
          <div
            className="h-full bg-accent transition-all"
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
    <>
      <div className="space-y-1.5">
        {freeMode && (
          <div className="flex items-center gap-1">
            <span className="text-sm text-muted-foreground mr-1">Rayon</span>
            {RADII_KM.map((r) => (
              <button
                key={r}
                onClick={() => setRadiusKm(r)}
                className={`flex-1 rounded px-1 py-1 text-sm whitespace-nowrap border transition-colors ${
                  radiusKm === r
                    ? "bg-accent text-accent-foreground border-accent"
                    : "border-border hover:bg-muted"
                }`}
              >
                {r} km
              </button>
            ))}
          </div>
        )}
        <Button
          size="sm"
          variant="outline"
          className="w-full"
          onClick={() =>
            void (freeMode
              ? prefetch.downloadAround(position, radiusKm)
              : prefetch.downloadTrack(track))
          }
        >
          <Download className="h-4 w-4 mr-2" />
          Carte hors-ligne
        </Button>
      </div>

      {!estimate ? (
        <Button
          size="sm"
          variant="outline"
          className="w-full"
          onClick={openZone}
        >
          <Download className="h-4 w-4 mr-2" />
          Zone visible
        </Button>
      ) : (
        <div className="space-y-2 rounded-md border border-border p-2">
          <p className="text-sm">
            ≈ <b>{estimate.tiles}</b> tuiles · <b>~{estimate.megabytes} Mo</b> ·
            ~{estimate.minutes} min
          </p>
          <label className="flex items-center gap-1.5 text-sm cursor-pointer">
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
            <p className="text-sm text-destructive">
              Zone volumineuse : une partie pourrait être purgée du cache.
            </p>
          )}
          <div className="flex gap-2">
            <Button size="sm" className="flex-1" onClick={downloadZone}>
              Télécharger
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setZone(null)}>
              Annuler
            </Button>
          </div>
        </div>
      )}
    </>
  );
};

export default OfflinePanel;
