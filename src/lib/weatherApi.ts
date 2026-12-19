// Prévisions Open-Meteo (gratuit, sans clé, usage personnel non commercial,
// données CC-BY 4.0) et cache local de la dernière prévision connue.
import {
  parseOpenMeteo,
  type PointForecast,
  type TrackSample,
} from "@/core/weather";

const API_URL = "https://api.open-meteo.com/v1/forecast";
const CACHE_KEY = "trail-navigator.weather.v1";
const MAX_CACHE_ENTRIES = 30;

const HOURLY_FIELDS = [
  "temperature_2m",
  "apparent_temperature",
  "precipitation_probability",
  "weather_code",
  "wind_speed_10m",
  "wind_gusts_10m",
  "freezing_level_height",
].join(",");

/** URL Open-Meteo pour un ou plusieurs points (altitudes fournies si connues). */
export function buildWeatherUrl(samples: TrackSample[]): string {
  const params = new URLSearchParams();
  params.set("latitude", samples.map((s) => s.lat.toFixed(4)).join(","));
  params.set("longitude", samples.map((s) => s.lon.toFixed(4)).join(","));
  const withEle = samples.filter(
    (s) => typeof s.ele === "number" && Number.isFinite(s.ele)
  );
  if (withEle.length === samples.length && samples.length > 0) {
    params.set(
      "elevation",
      samples.map((s) => String(Math.round(s.ele as number))).join(",")
    );
  }
  params.set("hourly", HOURLY_FIELDS);
  params.set("daily", "sunrise,sunset");
  params.set("timezone", "auto");
  params.set("forecast_days", "3");
  params.set("wind_speed_unit", "kmh");
  return `${API_URL}?${params.toString()}`;
}

/** Prévisions horaires pour chaque échantillon (même ordre que l'entrée). */
export async function fetchWeather(
  samples: TrackSample[]
): Promise<PointForecast[]> {
  if (samples.length === 0) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(buildWeatherUrl(samples), { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const payload: unknown = await res.json();
    const forecasts = parseOpenMeteo(payload, Date.now());
    if (forecasts.length !== samples.length) {
      throw new Error("Réponse météo incomplète.");
    }
    return forecasts;
  } finally {
    clearTimeout(timer);
  }
}

function isForecast(value: unknown): value is PointForecast {
  if (typeof value !== "object" || value === null) return false;
  const rec = value as Record<string, unknown>;
  return (
    Array.isArray(rec.hourly) &&
    Array.isArray(rec.sunsetMs) &&
    typeof rec.fetchedAtMs === "number"
  );
}

export function loadWeatherCache(): Record<string, PointForecast> {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, PointForecast> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (isForecast(value)) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/** Enregistre les prévisions (clés fournies par l'appelant) et élague le cache. */
export function saveWeatherForecasts(
  entries: Array<{ key: string; forecast: PointForecast }>
): void {
  try {
    const cache = loadWeatherCache();
    for (const { key, forecast } of entries) cache[key] = forecast;
    const kept = Object.entries(cache)
      .sort((a, b) => b[1].fetchedAtMs - a[1].fetchedAtMs)
      .slice(0, MAX_CACHE_ENTRIES);
    localStorage.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch {
    /* stockage indisponible : la prévision reste utilisable en mémoire */
  }
}
