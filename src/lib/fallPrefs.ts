// Réglages de sécurité : détection de chute (désactivée par défaut) et
// numéro du contact d'urgence. Stockés sur le téléphone uniquement.

export interface FallPrefs {
  enabled: boolean;
  contact: string;
}

export const DEFAULT_FALL_PREFS: FallPrefs = { enabled: false, contact: "" };

const KEY = "trail-navigator.fallPrefs.v1";

export function loadFallPrefs(): FallPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_FALL_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_FALL_PREFS;
    const rec = parsed as Record<string, unknown>;
    return {
      enabled: rec.enabled === true,
      contact: typeof rec.contact === "string" ? rec.contact : "",
    };
  } catch {
    return DEFAULT_FALL_PREFS;
  }
}

export function saveFallPrefs(prefs: FallPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* stockage indisponible */
  }
}
