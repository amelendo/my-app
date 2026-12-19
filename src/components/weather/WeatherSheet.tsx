// Panneau « Météo montagne » : heure d'arrivée estimée par point clé
// (départ, sommet, arrivée), conditions prévues, vent, ressenti, orage et
// coucher du soleil. Prévisions Open-Meteo (CC-BY 4.0).
import { useEffect } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import Sheet from "@/components/ui/sheet";
import {
  formatAgeFr,
  formatHourFr,
  summarizePoint,
  weatherPointKey,
} from "@/core/weather";
import type { WeatherState } from "@/hooks/useWeather";
import { cn } from "@/lib/utils";

interface WeatherSheetProps {
  open: boolean;
  onClose: () => void;
  weather: WeatherState;
  inRace: boolean;
  distanceKm: number;
  elevationDone: number;
  avgSpeedKmh: number;
}

type Evaluation = WeatherState["evaluations"][number];

const INPUT =
  "h-10 w-full rounded-xl border border-input bg-background px-2.5 text-xs shadow-sm focus:outline-none focus:ring-2 focus:ring-ring";

const EvaluationCard = ({ ev }: { ev: Evaluation }) => (
  <div className="space-y-2 rounded-2xl border border-border/80 bg-muted/30 p-3.5">
    <div className="flex items-center justify-between gap-2">
      <p className="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <span className="text-xl leading-none" aria-hidden="true">
          {ev.condition.icon}
        </span>
        <span className="truncate">
          {ev.sample.label} · {formatHourFr(ev.hour.timeMs)}
        </span>
      </p>
      <p className="shrink-0 text-2xl font-bold tabular-nums">
        {Math.round(ev.hour.temperatureC)} °C
      </p>
    </div>
    <p className="text-xs text-muted-foreground">
      {ev.sample.ele !== undefined
        ? `${Math.round(ev.sample.ele)} m · `
        : ""}
      ressenti {Math.round(ev.hour.apparentC)} °C
    </p>
    <div className="flex flex-wrap gap-1.5 text-xs">
      <span className="rounded-lg bg-card px-2 py-1 font-medium shadow-sm">
        {ev.condition.label} · pluie {Math.round(ev.hour.precipitationProb)} %
      </span>
      <span
        className={cn(
          "rounded-lg px-2 py-1 font-medium shadow-sm",
          ev.strongWind
            ? "bg-destructive/15 text-destructive"
            : "bg-card"
        )}
      >
        Vent {Math.round(ev.hour.windKmh)} km/h · rafales{" "}
        {Math.round(ev.hour.gustKmh)} km/h
      </span>
      {ev.hour.freezingLevelM !== null && (
        <span className="rounded-lg bg-card px-2 py-1 text-muted-foreground shadow-sm">
          Iso 0 °C : {Math.round(ev.hour.freezingLevelM)} m
        </span>
      )}
      {ev.sunsetMs !== null && (
        <span className="rounded-lg bg-card px-2 py-1 text-muted-foreground shadow-sm">
          Coucher du soleil : {formatHourFr(ev.sunsetMs)}
          {ev.afterSunset ? " ⚠ arrivée après la nuit" : ""}
        </span>
      )}
    </div>
    <p className="pt-0.5 text-sm font-medium">{summarizePoint(ev)}</p>
  </div>
);

const WeatherSheet = ({
  open,
  onClose,
  weather,
  inRace,
  distanceKm,
  elevationDone,
  avgSpeedKmh,
}: WeatherSheetProps) => {
  const { load, samples } = weather;

  // Les prévisions ne sont demandées qu'à l'ouverture du panneau.
  useEffect(() => {
    if (open) void load();
  }, [open, load, samples]);

  if (!open) return null;

  const { evaluations, forecasts, alert, loading, error } = weather;
  const stamps = evaluations
    .map((e) => {
      const key = weatherPointKey(e.sample.lat, e.sample.lon, e.sample.ele);
      return forecasts[key]?.fetchedAtMs;
    })
    .filter((v): v is number => typeof v === "number");
  const ageMs =
    stamps.length > 0 ? Date.now() - Math.max(...stamps) : null;
  const effectiveSpeed = avgSpeedKmh >= 1 ? avgSpeedKmh : weather.speedKmh;

  return (
    <Sheet label="Météo montagne" title="Météo montagne" onClose={onClose}>
      {samples.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Importez une trace GPX pour obtenir les prévisions sur le parcours.
        </p>
      ) : inRace ? (
        <p className="text-xs text-muted-foreground">
          En course : heure actuelle, vitesse réelle{" "}
          <b>{effectiveSpeed.toFixed(1)} km/h</b>. Déjà parcouru :{" "}
          {distanceKm.toFixed(1)} km et {Math.round(elevationDone)} m D+.
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          <label className="space-y-1 text-[11px] font-medium">
            <span className="text-muted-foreground">Départ</span>
            <input
              type="time"
              value={weather.startTime}
              onChange={(e) => weather.setStartTime(e.target.value)}
              aria-label="Heure de départ (vide = maintenant)"
              className={INPUT}
            />
          </label>
          <label className="space-y-1 text-[11px] font-medium">
            <span className="text-muted-foreground">Vitesse (km/h)</span>
            <input
              type="number"
              inputMode="decimal"
              min={1}
              max={10}
              step={0.5}
              value={weather.speedKmh}
              onChange={(e) =>
                weather.setSpeedKmh(Number(e.target.value) || 0)
              }
              aria-label="Vitesse moyenne en km/h"
              className={INPUT}
            />
          </label>
          <label className="space-y-1 text-[11px] font-medium">
            <span className="text-muted-foreground">D+ (m/h)</span>
            <input
              type="number"
              inputMode="numeric"
              min={100}
              max={1500}
              step={50}
              value={weather.ascentMPerHour}
              onChange={(e) =>
                weather.setAscentMPerHour(Number(e.target.value) || 0)
              }
              aria-label="Dénivelé positif par heure"
              className={INPUT}
            />
          </label>
        </div>
      )}
      {!inRace && samples.length > 0 && (
        <p className="text-[11px] leading-snug text-muted-foreground">
          Heure de départ vide = maintenant. L'heure d'arrivée est estimée
          selon la distance restante, le D+ et votre allure.
        </p>
      )}

      {alert && (
        <p
          className={cn(
            "rounded-xl border px-3 py-2 text-sm font-medium",
            alert.level === "danger"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-warning/40 bg-warning/10 text-warning"
          )}
        >
          {alert.message}
        </p>
      )}

      {loading && (
        <div className="space-y-2" aria-label="Chargement des prévisions">
          <p className="text-sm text-muted-foreground">
            Chargement des prévisions…
          </p>
          <div className="h-20 animate-pulse rounded-2xl bg-muted/70" />
        </div>
      )}
      {error && <p className="text-xs text-warning">{error}</p>}

      {evaluations.map((ev) => (
        <EvaluationCard key={ev.sample.kind} ev={ev} />
      ))}

      {!loading && samples.length > 0 && evaluations.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Aucune prévision disponible. Touchez « Actualiser » quand le réseau
          revient.
        </p>
      )}

      <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
        <span>
          Open-Meteo (CC-BY 4.0)
          {ageMs !== null ? ` · ${formatAgeFr(ageMs)}` : ""}
        </span>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => void load(true)}
          disabled={loading}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Actualiser
        </Button>
      </div>
      <p className="text-[10px] leading-snug text-muted-foreground">
        Prévisions indicatives : en montagne, le temps change vite. Ce n'est
        pas un service de sécurité.
      </p>
    </Sheet>
  );
};

export default WeatherSheet;
