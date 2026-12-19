// Bandeau de statistiques en direct du parcours en cours de tracé.
import {
  Loader2,
  Mountain,
  Ruler,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { formatKm, formatMeters } from "@/components/planner/routeLabels";
import type { RouteStats } from "@/core/routeStats";
import type { ElevationStatus } from "@/hooks/useRouteElevation";
import { cn } from "@/lib/utils";

interface RouteStatsBarProps {
  stats: RouteStats;
  status: ElevationStatus;
}

function gainValue(stats: RouteStats, status: ElevationStatus): string {
  if (status === "error") return "Indisponible";
  if (stats.gainM === null) return status === "loading" ? "Calcul…" : "—";
  return formatMeters(stats.gainM);
}

function lossValue(stats: RouteStats, status: ElevationStatus): string {
  if (status === "error") return "Indisponible";
  if (stats.lossM === null) return status === "loading" ? "Calcul…" : "—";
  return formatMeters(stats.lossM);
}

function altitudeValue(stats: RouteStats, status: ElevationStatus): string {
  if (status === "error") return "Indisponible";
  if (stats.minEleM === null || stats.maxEleM === null) {
    return status === "loading" ? "Calcul…" : "—";
  }
  return `${formatMeters(stats.minEleM)} – ${formatMeters(stats.maxEleM)}`;
}

export default function RouteStatsBar({ stats, status }: RouteStatsBarProps) {
  const tiles = [
    {
      key: "distance",
      label: "Distance",
      value: formatKm(stats.distanceM),
      icon: Ruler,
    },
    {
      key: "gain",
      label: "D+",
      value: gainValue(stats, status),
      icon: TrendingUp,
    },
    {
      key: "loss",
      label: "D−",
      value: lossValue(stats, status),
      icon: TrendingDown,
    },
    {
      key: "altitude",
      label: "Altitude",
      value: altitudeValue(stats, status),
      icon: Mountain,
    },
  ];

  return (
    <Card className="space-y-2 p-3 sm:p-4" aria-live="polite">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          Tracé en direct
        </p>
        {status === "loading" && (
          <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
            <Loader2 className="h-3 w-3 animate-spin" />
            Dénivelé en cours…
          </span>
        )}
      </div>

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.key}
              className="rounded-xl border border-border/70 bg-muted/40 px-3 py-2"
            >
              <dt className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <Icon className="h-3 w-3" />
                {tile.label}
              </dt>
              <dd
                className={cn(
                  "mt-0.5 text-sm font-bold tabular-nums",
                  tile.key !== "distance" && status === "error"
                    ? "text-xs font-medium text-muted-foreground"
                    : ""
                )}
              >
                {tile.value}
              </dd>
            </div>
          );
        })}
      </dl>

      {status === "error" && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Distance exacte affichée ; D+ indisponible car le service d'altitude
          est injoignable (hors ligne ou réseau coupé).
        </p>
      )}
      {status === "idle" && (
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Posez un premier point sur un sentier : la distance puis le D+ se
          mettent à jour à chaque portion ajoutée.
        </p>
      )}
    </Card>
  );
}
