// Météo montagne : échantillons de la trace, réglages d'allure, prévisions
// Open-Meteo (cache local de secours) et alertes. Aucun appel réseau tant que
// `load()` n'est pas demandé (ouverture du panneau météo).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_ASCENT_MPERH,
  DEFAULT_SPEED_KMH,
  evaluateSamples,
  parseStartTimeToday,
  sampleTrackForWeather,
  weatherPointKey,
  worstAlert,
  type EtaSettings,
  type PointForecast,
} from "@/core/weather";
import {
  fetchWeather,
  loadWeatherCache,
  saveWeatherForecasts,
} from "@/lib/weatherApi";
import type { TrackPoint } from "@/utils/gpxParser";

const FRESH_MS = 30 * 60_000;

function mergeForecasts(
  a: Record<string, PointForecast>,
  b: Record<string, PointForecast>
): Record<string, PointForecast> {
  const out: Record<string, PointForecast> = { ...a };
  for (const [key, value] of Object.entries(b)) {
    const existing = out[key];
    if (!existing || value.fetchedAtMs >= existing.fetchedAtMs) out[key] = value;
  }
  return out;
}

export interface WeatherContext {
  track: TrackPoint[];
  isTracking: boolean;
  distanceKm: number;
  elevationDone: number;
  avgSpeedKmh: number;
}

export function useWeather(ctx: WeatherContext) {
  const samples = useMemo(
    () => sampleTrackForWeather(ctx.track),
    [ctx.track]
  );
  const samplesRef = useRef(samples);
  samplesRef.current = samples;

  const [forecasts, setForecasts] = useState<Record<string, PointForecast>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [speedKmh, setSpeedKmh] = useState(DEFAULT_SPEED_KMH);
  const [ascentMPerHour, setAscentMPerHour] = useState(DEFAULT_ASCENT_MPERH);
  const [startTime, setStartTime] = useState(""); // HH:MM, vide = maintenant
  const [, setTick] = useState(0);
  const inFlight = useRef(false);

  const load = useCallback(async (force = false) => {
    if (inFlight.current) return;
    const current = samplesRef.current;
    if (current.length === 0) return;
    const keys = current.map((s) => weatherPointKey(s.lat, s.lon, s.ele));

    if (!force) {
      const cache = loadWeatherCache();
      setForecasts((prev) => mergeForecasts(prev, cache));
      const now = Date.now();
      const allFresh = keys.every(
        (k) => cache[k] && now - cache[k].fetchedAtMs < FRESH_MS
      );
      if (allFresh) {
        setError(null);
        return;
      }
    }

    inFlight.current = true;
    setLoading(true);
    setError(null);
    try {
      const fetched = await fetchWeather(current);
      const fresh: Record<string, PointForecast> = {};
      fetched.forEach((forecast, i) => {
        if (keys[i]) fresh[keys[i]] = forecast;
      });
      setForecasts((prev) => mergeForecasts(prev, fresh));
      saveWeatherForecasts(
        Object.entries(fresh).map(([key, forecast]) => ({ key, forecast }))
      );
    } catch (err) {
      console.warn("Prévisions météo indisponibles :", err);
      const cache = loadWeatherCache();
      const haveCache = keys.some((k) => cache[k]);
      setForecasts((prev) => mergeForecasts(prev, cache));
      setError(
        haveCache
          ? "Hors ligne : dernière prévision enregistrée affichée."
          : "Prévisions indisponibles. Vérifiez la connexion et réessayez."
      );
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, []);

  const hasForecasts = samples.some(
    (s) => forecasts[weatherPointKey(s.lat, s.lon, s.ele)] !== undefined
  );

  // En course, l'heure d'arrivée estimée avance avec l'heure réelle.
  useEffect(() => {
    if (!ctx.isTracking || !hasForecasts) return;
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, [ctx.isTracking, hasForecasts]);

  const nowMs = Date.now();
  const settings: EtaSettings = ctx.isTracking
    ? {
        startMs: nowMs,
        speedKmh: ctx.avgSpeedKmh >= 1 ? ctx.avgSpeedKmh : speedKmh,
        ascentMPerHour,
        fromDistanceKm: ctx.distanceKm,
        fromGainM: ctx.elevationDone,
      }
    : {
        startMs:
          (startTime ? parseStartTimeToday(startTime, nowMs) : null) ?? nowMs,
        speedKmh,
        ascentMPerHour,
      };

  const evaluations = evaluateSamples(samples, forecasts, settings);
  const alert = worstAlert(evaluations);

  return {
    samples,
    forecasts,
    loading,
    error,
    hasForecasts,
    load,
    speedKmh,
    setSpeedKmh,
    ascentMPerHour,
    setAscentMPerHour,
    startTime,
    setStartTime,
    settings,
    evaluations,
    alert,
  };
}

export type WeatherState = ReturnType<typeof useWeather>;
