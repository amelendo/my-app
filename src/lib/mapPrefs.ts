// Préférences d'affichage de la carte (fond, courbes, sentiers GR/PR).
import { isBasemapId, type BasemapId } from "@/core/basemaps";

export interface MapPrefs {
  basemap: BasemapId;
  contours: boolean;
  hiking: boolean;
}

export const DEFAULT_MAP_PREFS: MapPrefs = {
  basemap: "ign",
  contours: false,
  hiking: true,
};

const KEY = "trail-navigator.mapPrefs.v1";

export function loadMapPrefs(): MapPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_MAP_PREFS;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_MAP_PREFS;
    const rec = parsed as Record<string, unknown>;
    return {
      basemap: isBasemapId(rec.basemap)
        ? rec.basemap
        : DEFAULT_MAP_PREFS.basemap,
      contours:
        typeof rec.contours === "boolean"
          ? rec.contours
          : DEFAULT_MAP_PREFS.contours,
      hiking:
        typeof rec.hiking === "boolean" ? rec.hiking : DEFAULT_MAP_PREFS.hiking,
    };
  } catch {
    return DEFAULT_MAP_PREFS;
  }
}

export function saveMapPrefs(prefs: MapPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* stockage indisponible : préférence non conservée */
  }
}
