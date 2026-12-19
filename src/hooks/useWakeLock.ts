// Garde l'écran allumé tant que `enabled` est vrai.
import { useEffect, useState } from "react";

const RETRY_MS = 15000;

/** Renvoie vrai si l'écran est effectivement maintenu allumé. */
export function useWakeLock(enabled: boolean): boolean {
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!enabled || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let pending = false;
    let cancelled = false;

    const acquire = async () => {
      if (pending || document.visibilityState !== "visible") return;
      if (lock && !lock.released) return;
      pending = true;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) {
          void next.release();
          return;
        }
        lock = next;
        setActive(true);
        // Le système peut le relâcher (écran éteint, onglet caché)
        next.addEventListener("release", () => setActive(false));
      } catch (err) {
        setActive(false);
        console.warn("Wake Lock indisponible :", err);
      } finally {
        pending = false;
      }
    };

    void acquire();
    const id = setInterval(() => void acquire(), RETRY_MS);
    const onVisibility = () => void acquire();
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
      lock?.release().catch(() => {});
      setActive(false);
    };
  }, [enabled]);

  return active;
}
