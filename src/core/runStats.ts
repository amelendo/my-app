// Totaux cumulés des sorties enregistrées (logique pure).
export interface RunMetrics {
  distanceKm?: number | null;
  elevationM?: number | null;
  durationS?: number | null;
}

export interface RunTotals {
  count: number;
  distanceKm: number;
  elevationM: number;
  durationS: number;
}

function positive(value: number | null | undefined): number {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : 0;
}

export function totalsFor(runs: readonly RunMetrics[]): RunTotals {
  return runs.reduce<RunTotals>(
    (acc, run) => ({
      count: acc.count + 1,
      distanceKm: acc.distanceKm + positive(run.distanceKm),
      elevationM: acc.elevationM + positive(run.elevationM),
      durationS: acc.durationS + positive(run.durationS),
    }),
    { count: 0, distanceKm: 0, elevationM: 0, durationS: 0 }
  );
}
