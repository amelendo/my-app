// Mémoire locale : l'écran d'autorisations Android n'est imposé qu'une fois.
const KEY = "trail.navigator.permissionsSeen";

export function hasSeenPermissionScreen(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

export function markPermissionScreenSeen(): void {
  try {
    localStorage.setItem(KEY, "1");
  } catch {
    // Stockage indisponible : l'écran sera simplement revu au prochain départ.
  }
}
