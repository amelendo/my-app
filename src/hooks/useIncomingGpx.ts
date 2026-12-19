// Reçoit un fichier GPX ouvert depuis un mail ou un gestionnaire de fichiers.
import { useEffect, useRef } from "react";
import { trailNative } from "@/lib/nativePlugin";

export interface IncomingGpx {
  name: string;
  content: string;
}

/** Appelle `onGpx` quand Android transmet un GPX à l'application. */
export function useIncomingGpx(onGpx: (gpx: IncomingGpx) => void): void {
  const handler = useRef(onGpx);
  handler.current = onGpx;

  useEffect(() => {
    const native = trailNative();
    if (!native) return;
    let cancelled = false;

    const consume = async () => {
      try {
        const pending = await native.getPendingGpx();
        if (!cancelled && pending?.content) {
          handler.current({
            name: pending.name || "trace.gpx",
            content: pending.content,
          });
        }
      } catch (err) {
        console.warn("Lecture du GPX reçu impossible :", err);
      }
    };

    let removeListener: (() => void) | undefined;
    void native
      .addListener("gpxOpened", () => void consume())
      .then((handle) => {
        if (cancelled) void handle.remove();
        else removeListener = () => void handle.remove();
      });
    void consume(); // lancement à froid ou fichier déjà en attente

    return () => {
      cancelled = true;
      removeListener?.();
    };
  }, []);
}
