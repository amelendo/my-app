// Lecture des prévisions Open-Meteo, évaluation par point et alertes météo.
import {
  describeWeatherCode,
  estimateEtaMs,
  type EtaSettings,
  type SampleKind,
  type TrackSample,
  type WeatherCondition,
} from "@/core/weather";

export interface HourlyForecast {
  timeMs: number;
  temperatureC: number;
  apparentC: number;
  precipitationProb: number; // 0 à 100
  weatherCode: number;
  windKmh: number;
  gustKmh: number;
  freezingLevelM: number | null;
}

export interface PointForecast {
  latitude: number;
  longitude: number;
  elevationM: number | null;
  hourly: HourlyForecast[];
  sunriseMs: number[];
  sunsetMs: number[];
  fetchedAtMs: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function num(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : fallback;
}

function optNum(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** Clé de cache d'un point (arrondi ~100 m, altitude ~10 m). */
export function weatherPointKey(lat: number, lon: number, ele?: number): string {
  const e =
    typeof ele === "number" && Number.isFinite(ele)
      ? Math.round(ele / 10) * 10
      : "-";
  return `${lat.toFixed(3)},${lon.toFixed(3)},${e}`;
}

/**
 * Convertit une heure locale Open-Meteo (« 2026-12-17T15:00 ») en temps
 * absolu, d'après le décalage utc_offset_seconds fourni avec la réponse.
 */
export function parseLocalIsoMs(
  value: string,
  utcOffsetS: number
): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(
    value.trim()
  );
  if (!m) return null;
  const utc = Date.UTC(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    m[6] ? Number(m[6]) : 0
  );
  if (!Number.isFinite(utc)) return null;
  return utc - utcOffsetS * 1000;
}

/** Lit une réponse Open-Meteo (un point ou plusieurs, en tableau). */
export function parseOpenMeteo(
  payload: unknown,
  fetchedAtMs: number
): PointForecast[] {
  const items = Array.isArray(payload) ? payload : [payload];
  const result: PointForecast[] = [];
  for (const item of items) {
    if (!isRecord(item)) continue;
    const offsetS = num(item.utc_offset_seconds, 0);
    const hourlyRaw = isRecord(item.hourly) ? item.hourly : {};
    const times = Array.isArray(hourlyRaw.time) ? hourlyRaw.time : [];
    const col = (name: string): unknown[] =>
      Array.isArray(hourlyRaw[name]) ? (hourlyRaw[name] as unknown[]) : [];
    const temp = col("temperature_2m");
    const feels = col("apparent_temperature");
    const precip = col("precipitation_probability");
    const code = col("weather_code");
    const wind = col("wind_speed_10m");
    const gust = col("wind_gusts_10m");
    const iso0 = col("freezing_level_height");

    const hourly: HourlyForecast[] = [];
    for (let i = 0; i < times.length; i++) {
      const rawTime = times[i];
      if (typeof rawTime !== "string") continue;
      const timeMs = parseLocalIsoMs(rawTime, offsetS);
      if (timeMs === null) continue;
      const temperatureC = num(temp[i]);
      hourly.push({
        timeMs,
        temperatureC,
        apparentC: num(feels[i], temperatureC),
        precipitationProb: Math.max(0, Math.min(100, num(precip[i]))),
        weatherCode: num(code[i]),
        windKmh: num(wind[i]),
        gustKmh: num(gust[i], num(wind[i])),
        freezingLevelM: optNum(iso0[i]),
      });
    }
    hourly.sort((a, b) => a.timeMs - b.timeMs);

    const daily = isRecord(item.daily) ? item.daily : {};
    const readTimes = (value: unknown): number[] => {
      if (!Array.isArray(value)) return [];
      const out: number[] = [];
      for (const entry of value) {
        if (typeof entry !== "string") continue;
        const ms = parseLocalIsoMs(entry, offsetS);
        if (ms !== null) out.push(ms);
      }
      return out;
    };

    const latitude = optNum(item.latitude);
    const longitude = optNum(item.longitude);
    if (latitude === null || longitude === null) continue;
    result.push({
      latitude,
      longitude,
      elevationM: optNum(item.elevation),
      hourly,
      sunriseMs: readTimes(daily.sunrise),
      sunsetMs: readTimes(daily.sunset),
      fetchedAtMs,
    });
  }
  return result;
}

/* ---------------- Évaluation par point ---------------- */

export interface EvaluatedPoint {
  sample: TrackSample;
  etaMs: number;
  hour: HourlyForecast;
  condition: WeatherCondition;
  storm: boolean;
  strongWind: boolean;
  sunsetMs: number | null;
  afterSunset: boolean;
}

export const WIND_GUST_ALERT_KMH = 60;
export const WIND_ALERT_KMH = 45;
export const RAIN_ALERT_PROB = 60;

/** Prévision horaire la plus proche de l'heure d'arrivée. */
export function findHourly(
  forecast: PointForecast,
  etaMs: number
): HourlyForecast | null {
  let best: HourlyForecast | null = null;
  let bestDiff = Infinity;
  for (const hour of forecast.hourly) {
    const diff = Math.abs(hour.timeMs - etaMs);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = hour;
    }
  }
  return best;
}

function sameLocalDay(aMs: number, bMs: number): boolean {
  const a = new Date(aMs);
  const b = new Date(bMs);
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function sunsetForDay(sunsetsMs: number[], etaMs: number): number | null {
  const sameDay = sunsetsMs.find((s) => sameLocalDay(s, etaMs));
  if (sameDay !== undefined) return sameDay;
  const next = sunsetsMs.find((s) => s >= etaMs);
  return next ?? null;
}

export function evaluatePoint(
  sample: TrackSample,
  forecast: PointForecast,
  etaMs: number
): EvaluatedPoint | null {
  const hour = findHourly(forecast, etaMs);
  if (!hour) return null;
  const condition = describeWeatherCode(hour.weatherCode);
  const strongWind =
    hour.gustKmh >= WIND_GUST_ALERT_KMH || hour.windKmh >= WIND_ALERT_KMH;
  const sunsetMs = sunsetForDay(forecast.sunsetMs, etaMs);
  return {
    sample,
    etaMs,
    hour,
    condition,
    storm: condition.storm,
    strongWind,
    sunsetMs,
    afterSunset: sunsetMs !== null && etaMs > sunsetMs,
  };
}

/** Évalue tous les échantillons pour lesquels une prévision existe. */
export function evaluateSamples(
  samples: TrackSample[],
  forecasts: Record<string, PointForecast>,
  settings: EtaSettings
): EvaluatedPoint[] {
  const out: EvaluatedPoint[] = [];
  for (const sample of samples) {
    const forecast = forecasts[weatherPointKey(sample.lat, sample.lon, sample.ele)];
    if (!forecast) continue;
    const etaMs = estimateEtaMs(sample, settings);
    const evaluated = evaluatePoint(sample, forecast, etaMs);
    if (evaluated) out.push(evaluated);
  }
  return out;
}

/* ---------------- Phrases et alertes ---------------- */

/** Heure locale : « 15 h » ou « 17 h 02 ». */
export function formatHourFr(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours();
  const m = d.getMinutes();
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

function placeFr(kind: SampleKind): string {
  if (kind === "start") return "au départ";
  if (kind === "summit") return "au sommet";
  return "à l'arrivée";
}

/** Phrase type : « Tu seras au sommet à 15 h, orage prévu. » */
export function summarizePoint(e: EvaluatedPoint): string {
  let risk: string;
  if (e.storm) risk = "orage prévu";
  else if (e.strongWind)
    risk = `vent fort (rafales ${Math.round(e.hour.gustKmh)} km/h)`;
  else if (e.hour.precipitationProb >= RAIN_ALERT_PROB)
    risk = `pluie probable (${Math.round(e.hour.precipitationProb)} %)`;
  else risk = e.condition.label.toLowerCase();
  if (e.afterSunset) risk += " (après le coucher du soleil)";
  // Heure de la prévision horaire utilisée (l'arrivée estimée est arrondie).
  return `Tu seras ${placeFr(e.sample.kind)} à ${formatHourFr(e.hour.timeMs)}, ${risk}.`;
}

export interface WeatherAlert {
  level: "danger" | "warning";
  message: string;
}

/** Alerte la plus grave parmi les points (orage d'abord, puis vent). */
export function worstAlert(
  evaluations: EvaluatedPoint[]
): WeatherAlert | null {
  const storm = evaluations.find((e) => e.storm);
  if (storm) return { level: "danger", message: summarizePoint(storm) };
  const wind = evaluations.find((e) => e.strongWind);
  if (wind) return { level: "warning", message: summarizePoint(wind) };
  return null;
}

/** Âge lisible d'une prévision : « il y a 25 min », « il y a 2 h ». */
export function formatAgeFr(ageMs: number): string {
  const min = Math.max(0, Math.floor(ageMs / 60_000));
  if (min < 1) return "à l'instant";
  if (min < 60) return `il y a ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `il y a ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "il y a 1 jour" : `il y a ${d} jours`;
}
