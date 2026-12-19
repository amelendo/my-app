// Détection de chute (Android uniquement) : réglages, démarrage du service
// natif pendant la course, synchronisation de la position et des alertes.
// Désactivée par défaut ; l'utilisateur peut toujours annuler pendant 30 s.
import { useCallback, useEffect, useState } from "react";
import { FALL_COUNTDOWN_S, isValidPhoneNumber } from "@/core/fall";
import type { LivePosition } from "@/hooks/useLivePosition";
import {
  loadFallPrefs,
  saveFallPrefs,
  type FallPrefs,
} from "@/lib/fallPrefs";
import {
  isNativeApp,
  trailNative,
  type EmergencyAlert,
  type SmsPermission,
} from "@/lib/nativePlugin";

export function useFallDetection(
  isTracking: boolean,
  position: LivePosition | null
) {
  const native = isNativeApp();
  const [prefs, setPrefsState] = useState<FallPrefs>(() => loadFallPrefs());
  const [suspectedAt, setSuspectedAt] = useState<number | null>(null);
  const [alert, setAlert] = useState<EmergencyAlert | null>(null);
  const [smsPermission, setSmsPermission] = useState<SmsPermission | null>(
    null
  );

  const setPrefs = useCallback((next: FallPrefs) => {
    setPrefsState(next);
    saveFallPrefs(next);
  }, []);

  const sync = useCallback(async () => {
    const p = trailNative();
    if (!p) return;
    try {
      const state = await p.getEmergencyState();
      setSmsPermission(state.smsPermission);
      if (state.alert) setAlert(state.alert);
    } catch (err) {
      console.warn("État d'urgence indisponible :", err);
    }
  }, []);

  const requestSms = useCallback(async (): Promise<SmsPermission | null> => {
    const p = trailNative();
    if (!p) return null;
    try {
      const res = await p.requestSms();
      setSmsPermission(res.smsPermission);
      return res.smsPermission;
    } catch (err) {
      console.warn("Autorisation SMS indisponible :", err);
      return null;
    }
  }, []);

  // Écoute des événements du service natif (suspicion, annulation, alerte).
  useEffect(() => {
    const p = trailNative();
    if (!p || !native) return;
    let disposed = false;
    const handles: Array<{ remove: () => Promise<void> }> = [];
    const register = async () => {
      const h1 = await p.addListener("fallSuspected", () => {
        setSuspectedAt(Date.now());
      });
      const h2 = await p.addListener("fallCancelled", () => {
        setSuspectedAt(null);
      });
      const h3 = await p.addListener("fallAlert", (e) => {
        setSuspectedAt(null);
        setAlert({
          lat: e.lat ?? null,
          lon: e.lon ?? null,
          accuracyM: e.accuracyM ?? null,
          timeMs: e.timeMs ?? Date.now(),
          contact: e.contact,
          message: e.message,
          sent: e.sent,
          queued: e.queued,
        });
      });
      if (disposed) {
        await Promise.all([h1.remove(), h2.remove(), h3.remove()]);
        return;
      }
      handles.push(h1, h2, h3);
    };
    void register().catch((err) =>
      console.warn("Écoute des alertes de chute impossible :", err)
    );
    void sync();

    const onVisible = () => {
      if (document.visibilityState === "visible") void sync();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisible);
      for (const h of handles) void h.remove().catch(() => {});
    };
  }, [native, sync]);

  // Service natif actif seulement en course, si l'option est activée.
  const configured =
    native && prefs.enabled && isValidPhoneNumber(prefs.contact);
  useEffect(() => {
    const p = trailNative();
    if (!p || !configured || !isTracking) return;
    let cancelled = false;
    p.startFallDetection({ contact: prefs.contact })
      .then((res) => {
        if (!cancelled) setSmsPermission(res.smsPermission);
      })
      .catch((err) => console.warn("Détection de chute non démarrée :", err));
    return () => {
      cancelled = true;
      void p.stopFallDetection().catch(() => {});
    };
  }, [configured, isTracking, prefs.contact]);

  // Position transmise au service natif pour le SMS d'alerte.
  useEffect(() => {
    if (!native || !isTracking || !position) return;
    const p = trailNative();
    if (!p) return;
    void p
      .updateSafetyPosition({
        lat: position.lat,
        lon: position.lon,
        accuracyM: position.accuracyM,
        timeMs: Date.now(),
      })
      .catch(() => {});
  }, [native, isTracking, position]);

  const cancelSuspected = useCallback(async () => {
    setSuspectedAt(null);
    const p = trailNative();
    if (p) await p.cancelFallAlert().catch(() => {});
  }, []);

  const dismissAlert = useCallback(async () => {
    setAlert(null);
    const p = trailNative();
    if (p) await p.acknowledgeEmergency().catch(() => {});
  }, []);

  return {
    prefs,
    setPrefs,
    suspectedAt,
    countdownS: FALL_COUNTDOWN_S,
    alert,
    smsPermission,
    requestSms,
    cancelSuspected,
    dismissAlert,
  };
}
