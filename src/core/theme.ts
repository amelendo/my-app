// Choix du thème (clair, sombre ou comme le système) : logique pure.
export type ThemePref = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

export const THEME_STORAGE_KEY = "trail-navigator.theme.v1";
export const THEME_PREFS: readonly ThemePref[] = ["light", "dark", "system"];

export function parseThemePref(raw: string | null): ThemePref {
  return raw === "light" || raw === "dark" || raw === "system" ? raw : "system";
}

export function resolveTheme(pref: ThemePref, systemDark: boolean): ResolvedTheme {
  if (pref === "system") return systemDark ? "dark" : "light";
  return pref;
}

export function nextThemePref(pref: ThemePref): ThemePref {
  if (pref === "light") return "dark";
  if (pref === "dark") return "system";
  return "light";
}

export function themePrefLabel(pref: ThemePref): string {
  if (pref === "light") return "Clair";
  if (pref === "dark") return "Sombre";
  return "Système";
}

/** Couleur de la barre système (meta theme-color) selon le thème effectif. */
export function themeMetaColor(resolved: ResolvedTheme): string {
  return resolved === "dark" ? "#0b1322" : "#f5f7fa";
}
