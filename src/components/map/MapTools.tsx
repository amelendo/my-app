// Outils du panneau de départ : fond de carte, météo montagne, préparation du
// point de repli et, sur Android, détection de chute optionnelle.
import { CloudSun, Compass, Loader2 } from "lucide-react";
import BasemapControls from "@/components/map/BasemapControls";
import FallSettings from "@/components/map/FallSettings";
import { Button } from "@/components/ui/button";
import { formatAgeFr } from "@/core/weather";
import type { FallbackPrepState } from "@/hooks/useFallback";
import type { FallPrefs } from "@/lib/fallPrefs";
import type { MapPrefs } from "@/lib/mapPrefs";
import type { SmsPermission } from "@/lib/nativePlugin";

interface MapToolsProps {
  prefs: MapPrefs;
  onChangePrefs: (prefs: MapPrefs) => void;
  hikingLoading: boolean;
  onOpenWeather: () => void;
  fallbackPrep: FallbackPrepState;
  cacheInfo: { summary: string; fetchedAt: number } | null;
  onPrepareFallback: () => void;
  native: boolean;
  fallPrefs: FallPrefs;
  onChangeFallPrefs: (prefs: FallPrefs) => void;
  smsPermission: SmsPermission | null;
  onRequestSms: () => Promise<SmsPermission | null>;
}

const MapTools = ({
  prefs,
  onChangePrefs,
  hikingLoading,
  onOpenWeather,
  fallbackPrep,
  cacheInfo,
  onPrepareFallback,
  native,
  fallPrefs,
  onChangeFallPrefs,
  smsPermission,
  onRequestSms,
}: MapToolsProps) => (
  <div className="space-y-2.5">
    <BasemapControls
      prefs={prefs}
      onChange={onChangePrefs}
      hikingLoading={hikingLoading}
    />

    <Button
      size="sm"
      variant="outline"
      className="w-full justify-start"
      onClick={onOpenWeather}
    >
      <CloudSun className="h-4 w-4 text-accent-ink" />
      Météo montagne
    </Button>

    <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/30 p-2.5">
      <Button
        size="sm"
        variant="outline"
        className="w-full justify-start"
        onClick={onPrepareFallback}
        disabled={fallbackPrep.status === "loading"}
      >
        {fallbackPrep.status === "loading" ? (
          <Loader2 className="h-4 w-4 animate-spin text-accent-ink" />
        ) : (
          <Compass className="h-4 w-4 text-accent-ink" />
        )}
        {fallbackPrep.status === "loading"
          ? "Préparation du repli…"
          : "Préparer le repli"}
      </Button>
      {fallbackPrep.status === "done" && (
        <p className="text-xs text-success">{fallbackPrep.message}</p>
      )}
      {fallbackPrep.status === "error" && (
        <p className="text-xs text-destructive">{fallbackPrep.message}</p>
      )}
      {fallbackPrep.status === "idle" && cacheInfo && (
        <p className="text-xs text-muted-foreground">
          Repli prêt : {cacheInfo.summary} (
          {formatAgeFr(Date.now() - cacheInfo.fetchedAt)}).
        </p>
      )}
      <p className="text-[11px] leading-snug text-muted-foreground">
        Enregistre routes et sentiers autour de la trace pour retrouver une
        issue même sans réseau pendant la course.
      </p>
    </div>

    {native && (
      <FallSettings
        prefs={fallPrefs}
        onChange={onChangeFallPrefs}
        smsPermission={smsPermission}
        onRequestSms={onRequestSms}
      />
    )}
  </div>
);

export default MapTools;
