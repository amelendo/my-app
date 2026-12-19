/** Distance lisible : « 85 m », « 1,4 km », « 127 km ». */
export function formatDistanceM(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString("fr-FR", {
    maximumFractionDigits: km < 100 ? 1 : 0,
  })} km`;
}

/** Allure en min/km : « 5:42 », ou « --:-- » à l'arrêt. */
export function formatPace(speedKmh: number): string {
  if (!speedKmh || speedKmh < 0.3) return "--:--";
  const totalS = Math.round(3600 / speedKmh);
  return `${Math.floor(totalS / 60)}:${String(totalS % 60).padStart(2, "0")}`;
}

/** Chrono : « 4:07 » ou « 1:04:07 ». */
export function formatDuration(ms: number): string {
  const total = Math.floor(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
