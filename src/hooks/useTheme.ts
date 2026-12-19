// Application du thème clair / sombre / système au document et abonnement React.
import { useCallback, useSyncExternalStore } from "react";
import {
  nextThemePref,
  parseThemePref,
  resolveTheme,
  THEME_STORAGE_KEY,
  themeMetaColor,
  type ResolvedTheme,
  type ThemePref,
} from "@/core/theme";

let pref: ThemePref | null = null;
let systemDark = false;
let initialized = false;
const listeners = new Set<() => void>();

function readStorage(): string | null {
  try {
    return typeof localStorage === "undefined"
      ? null
      : localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    return null;
  }
}

function currentPref(): ThemePref {
  if (pref === null) pref = parseThemePref(readStorage());
  return pref;
}

function applyTheme(): void {
  if (typeof document === "undefined") return;
  const resolved = resolveTheme(currentPref(), systemDark);
  document.documentElement.classList.toggle("dark", resolved === "dark");
  document.documentElement.style.colorScheme = resolved;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", themeMetaColor(resolved));
}

function emit(): void {
  for (const listener of listeners) listener();
}

/** À appeler une fois au démarrage : écoute le thème du système. */
export function initTheme(): void {
  if (initialized || typeof window === "undefined") return;
  initialized = true;
  const media =
    typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-color-scheme: dark)")
      : null;
  systemDark = media?.matches ?? false;
  if (media) {
    const onChange = (event: MediaQueryListEvent) => {
      systemDark = event.matches;
      applyTheme();
      emit();
    };
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", onChange);
    } else if (typeof media.addListener === "function") {
      media.addListener(onChange);
    }
  }
  applyTheme();
}

function subscribe(listener: () => void): () => void {
  initTheme();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme(): {
  pref: ThemePref;
  resolved: ResolvedTheme;
  setPref: (next: ThemePref) => void;
  cycle: () => void;
} {
  initTheme();
  const current = useSyncExternalStore<ThemePref>(
    subscribe,
    currentPref,
    () => "system"
  );
  const setPref = useCallback((next: ThemePref) => {
    pref = next;
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Stockage indisponible : le choix reste valable jusqu'à la fermeture.
    }
    applyTheme();
    emit();
  }, []);
  const cycle = useCallback(() => {
    setPref(nextThemePref(currentPref()));
  }, [setPref]);
  return {
    pref: current,
    resolved: resolveTheme(current, systemDark),
    setPref,
    cycle,
  };
}
