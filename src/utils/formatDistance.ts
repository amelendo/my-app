/** Distance lisible : « 85 m », « 1,4 km », « 127 km ». */
export function formatDistanceM(meters: number): string {
  if (meters < 1000) return `${Math.round(meters)} m`;
  const km = meters / 1000;
  return `${km.toLocaleString("fr-FR", {
    maximumFractionDigits: km < 100 ? 1 : 0,
  })} km`;
}
