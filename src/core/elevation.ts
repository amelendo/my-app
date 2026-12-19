// Dénivelé filtré : le bruit d'altitude du GPS est absorbé par un seuil.
const THRESHOLD_M = 3;

export interface ElevationTotals {
  gainM: number;
  lossM: number;
  bufferM: number; // variation pas encore comptée
}

export const newElevationTotals = (): ElevationTotals => ({
  gainM: 0,
  lossM: 0,
  bufferM: 0,
});

/** Ajoute le passage de `from` à `to` (modifie `totals`). */
export function addElevation(
  totals: ElevationTotals,
  from: number | undefined,
  to: number | undefined
): void {
  if (from === undefined || to === undefined) return;
  totals.bufferM += to - from;
  if (totals.bufferM > THRESHOLD_M) {
    totals.gainM += totals.bufferM;
    totals.bufferM = 0;
  } else if (totals.bufferM < -THRESHOLD_M) {
    totals.lossM -= totals.bufferM;
    totals.bufferM = 0;
  }
}
