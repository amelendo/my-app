import { Card } from "@/components/ui/card";
import { MapPin, TrendingUp, TrendingDown } from "lucide-react";
import { GPXTrack } from "@/utils/gpxParser";

interface TrackStatsProps {
  track: GPXTrack;
}

const TrackStats = ({ track }: TrackStatsProps) => {
  const items = [
    {
      label: "Distance",
      value: `${track.distance} km`,
      icon: MapPin,
      tint: "bg-accent/15 text-accent-ink",
    },
    {
      label: "Dénivelé +",
      value: `${track.elevationGain} m`,
      icon: TrendingUp,
      tint: "bg-success/15 text-success",
    },
    {
      label: "Dénivelé −",
      value: `${track.elevationLoss} m`,
      icon: TrendingDown,
      tint: "bg-destructive/10 text-destructive",
    },
  ];

  return (
    <div className="grid grid-cols-3 gap-2 sm:gap-3">
      {items.map(({ label, value, icon: Icon, tint }) => (
        <Card key={label} className="rounded-2xl p-3 sm:p-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
            <span
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${tint}`}
            >
              <Icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:text-xs">
                {label}
              </p>
              <p className="truncate text-base font-bold tabular-nums sm:text-xl">
                {value}
              </p>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
};

export default TrackStats;
