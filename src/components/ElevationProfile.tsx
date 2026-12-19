// src/components/ElevationProfile.tsx
// Profil d'élévation de la trace avec repère de position en direct.

import { useMemo } from "react";
import {
  Area,
  AreaChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Card } from "@/components/ui/card";
import type { TrackPoint } from "@/utils/gpxParser";

interface ElevationProfileProps {
  track: TrackPoint[];
  /** Distance cumulée (km) de la position courante, pour le repère vertical. */
  currentCumDist?: number;
  /** Nombre max de points affichés (sous-échantillonnage pour la perf). */
  maxPoints?: number;
}

const AXIS = "hsl(var(--muted-foreground))";
const LINE = "hsl(var(--primary))";
const ACCENT = "hsl(var(--accent))";

const ElevationProfile = ({
  track,
  currentCumDist,
  maxPoints = 300,
}: ElevationProfileProps) => {
  const data = useMemo(() => {
    const pts = track.filter((p) => p.ele !== undefined && p.cumDist !== undefined);
    if (pts.length === 0) return [];

    // Sous-échantillonnage régulier
    const step = Math.max(1, Math.ceil(pts.length / maxPoints));
    const sampled = pts.filter((_, i) => i % step === 0 || i === pts.length - 1);

    return sampled.map((p) => ({
      dist: Number((p.cumDist ?? 0).toFixed(2)),
      ele: Math.round(p.ele ?? 0),
    }));
  }, [track, maxPoints]);

  if (data.length === 0) {
    return (
      <Card className="p-5">
        <p className="text-sm text-muted-foreground">
          Aucune donnée d'altitude dans cette trace.
        </p>
      </Card>
    );
  }

  const eles = data.map((d) => d.ele);
  const minEle = Math.min(...eles);
  const maxEle = Math.max(...eles);
  const pad = Math.max(10, Math.round((maxEle - minEle) * 0.1));

  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold tracking-tight">
          Profil d'élévation
        </h3>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
          {minEle} – {maxEle} m
        </span>
      </div>

      <ResponsiveContainer width="100%" height={180}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -8 }}>
          <defs>
            <linearGradient id="eleFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={LINE} stopOpacity={0.35} />
              <stop offset="100%" stopColor={LINE} stopOpacity={0.03} />
            </linearGradient>
          </defs>

          <XAxis
            dataKey="dist"
            type="number"
            domain={[0, "dataMax"]}
            tickFormatter={(v) => `${v}`}
            tick={{ fontSize: 11, fill: AXIS }}
            unit=" km"
            stroke={AXIS}
            tickLine={false}
          />
          <YAxis
            domain={[minEle - pad, maxEle + pad]}
            tick={{ fontSize: 11, fill: AXIS }}
            width={44}
            unit=" m"
            stroke={AXIS}
            tickLine={false}
          />
          <Tooltip
            formatter={(value: number) => [`${value} m`, "Altitude"]}
            labelFormatter={(label) => `${label} km`}
            contentStyle={{
              fontSize: 12,
              borderRadius: 12,
              border: "1px solid hsl(var(--border))",
              background: "hsl(var(--card))",
              color: "hsl(var(--card-foreground))",
            }}
          />

          <Area
            type="monotone"
            dataKey="ele"
            stroke={LINE}
            strokeWidth={2}
            fill="url(#eleFill)"
            isAnimationActive={false}
          />

          {currentCumDist !== undefined && (
            <ReferenceLine
              x={Number(currentCumDist.toFixed(2))}
              stroke={ACCENT}
              strokeWidth={2}
              label={{
                value: "Vous",
                position: "top",
                fill: ACCENT,
                fontSize: 11,
              }}
            />
          )}
        </AreaChart>
      </ResponsiveContainer>
    </Card>
  );
};

export default ElevationProfile;
