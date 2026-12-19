// Téléchargement des cartes pour l'usage hors ligne : progression et annulation.
import { useRef, useState } from "react";
import { toast } from "sonner";
import type { TrackPoint } from "@/utils/gpxParser";
import {
  gridAround,
  prefetchArea,
  prefetchBounds,
  type Bounds,
  type PrefetchResult,
} from "@/utils/prefetchTiles";

const BASE_ZOOMS = [13, 14, 15];
export const zoomsFor = (hiRes: boolean) =>
  hiRes ? [...BASE_ZOOMS, 16] : BASE_ZOOMS;

export interface PrefetchProgress {
  done: number;
  total: number;
}

interface LatLon {
  lat: number;
  lon: number;
}

/** Position ponctuelle, si l'affichage n'en a pas encore. */
function locateOnce(): Promise<LatLon | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  });
}

export function usePrefetch(style: string) {
  const [progress, setProgress] = useState<PrefetchProgress | null>(null);
  const abort = useRef<AbortController | null>(null);

  const run = async (
    texts: { start: string; partial: string; done: string },
    download: (options: {
      token: string;
      style: string;
      signal: AbortSignal;
      onProgress: (done: number, total: number) => void;
    }) => Promise<PrefetchResult>
  ) => {
    const token = import.meta.env.VITE_MAPBOX_TOKEN;
    if (!token) {
      toast.error("Token Mapbox manquant.");
      return;
    }
    const controller = new AbortController();
    abort.current = controller;
    setProgress({ done: 0, total: 0 });
    toast.info(texts.start);

    try {
      const res = await download({
        token,
        style,
        signal: controller.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      if (res.aborted) toast.message("Téléchargement interrompu.");
      else if (res.capped)
        toast.success(`${texts.partial} (${res.done} tuiles, limite atteinte).`);
      else toast.success(`${texts.done} (${res.done} tuiles).`);
    } catch (err) {
      console.error(err);
      toast.error("Échec du téléchargement de la carte.");
    } finally {
      abort.current = null;
      setProgress(null);
    }
  };

  const texts = (start: string, done: string) => ({
    start,
    done,
    partial: "Zone partiellement téléchargée",
  });

  return {
    progress,
    cancel: () => abort.current?.abort(),

    downloadTrack: (track: TrackPoint[]) =>
      run(
        texts(
          "Téléchargement de la carte de la zone…",
          "Carte disponible hors-ligne"
        ),
        (o) => prefetchArea({ ...o, points: track, zooms: BASE_ZOOMS })
      ),

    downloadAround: async (position: LatLon | null, radiusKm: number) => {
      const center = position ?? (await locateOnce());
      if (!center) {
        toast.error("Position GPS indisponible pour le téléchargement.");
        return;
      }
      await run(
        texts(
          "Téléchargement de la carte autour de vous…",
          "Carte disponible hors-ligne"
        ),
        (o) =>
          prefetchArea({
            ...o,
            points: gridAround(center, radiusKm),
            zooms: BASE_ZOOMS,
          })
      );
    },

    downloadBounds: (bounds: Bounds, hiRes: boolean) =>
      run(
        texts(
          "Téléchargement de la zone visible…",
          "Zone disponible hors-ligne"
        ),
        (o) =>
          prefetchBounds({
            ...o,
            bounds,
            zooms: zoomsFor(hiRes),
            maxTiles: 5000,
          })
      ),
  };
}
