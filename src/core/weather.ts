// Météo montagne sur la trace : échantillons clés, heure d'arrivée estimée,
// lecture des prévisions Open-Meteo et phrases d'alerte. Fonctions pures.
import { addElevation, newElevationTotals } from "@/core/elevation";
import type { TrackPoint } from "@/utils/gpxParser";
import { distanceMeters } from "@/utils/navigation";

export type SampleKind = "start" | "summit" | "end";

export interface TrackSample {
  kind: SampleKind;
  label: string;
  lat: number;
  lon: number;
  ele?: number;
  distanceKm: number;
  gainM: number; // D+ cumulé jusqu'à ce point (m)
}

export const DEFAULT_SPEED_KMH = 5;
export const DEFAULT_ASCENT_MPERH = 400;

/* ---------------- Échantillons de la trace ---------------- */

/** Points clés : départ, sommet (plus haut point, s'il est distinct), arrivée. */
export function sampleTrackForWeather(track: TrackPoint[]): TrackSample[] {
  const n = track.length;
  if (n === 0) return [];

  const dist = new Array<number>(n);
  const gain = new Array<number>(n);
  const totals = newElevationTotals();
  let fallbackKm = 0;
  let highestIdx = -1;
  let highestEle = -Infinity;

  for (let i = 0; i < n; i++) {
    const p = track[i];
    if (i > 0) {
      fallbackKm += distanceMeters(track[i - 1], p) / 1000;
      addElevation(totals, track[i - 1].ele, p.ele);
    }
    dist[i] =
      typeof p.cumDist === "number" && Number.isFinite(p.cumDist)
        ? p.cumDist
        : fallbackKm;
    gain[i] = totals.gainM;
    if (
      typeof p.ele === "number" &&
      Number.isFinite(p.ele) &&
      p.ele > highestEle
    ) {
      highestEle = p.ele;
      highestIdx = i;
    }
  }

  const make = (idx: number, kind: SampleKind, label: string): TrackSample => ({
    kind,
    label,
    lat: track[idx].lat,
    lon: track[idx].lon,
    ele:
      typeof track[idx].ele === "number" && Number.isFinite(track[idx].ele)
        ? track[idx].ele
        : undefined,
    distanceKm: dist[idx],
    gainM: gain[idx],
  });

  const samples: TrackSample[] = [make(0, "start", "Départ")];

  if (highestIdx > 0 && highestIdx < n - 1) {
    const startEle = track[0].ele;
    const endEle = track[n - 1].ele;
    const higherThanStart =
      typeof startEle === "number" && highestEle > startEle + 20;
    const higherThanEnd =
      typeof endEle === "number" && highestEle > endEle + 20;
    if (higherThanStart || higherThanEnd) {
      samples.push(make(highestIdx, "summit", "Sommet"));
    }
  }

  if (n > 1) samples.push(make(n - 1, "end", "Arrivée"));
  return samples;
}

/* ---------------- Heure d'arrivée estimée ---------------- */

export interface EtaSettings {
  startMs: number; // heure de départ, ou heure actuelle en course
  speedKmh: number; // vitesse horizontale
  ascentMPerHour: number; // vitesse de montée
  fromDistanceKm?: number; // avancement déjà réalisé (en course)
  fromGainM?: number;
}

export function estimateEtaMs(
  sample: TrackSample,
  settings: EtaSettings
): number {
  const speed =
    settings.speedKmh > 0.3 ? settings.speedKmh : DEFAULT_SPEED_KMH;
  const ascent =
    settings.ascentMPerHour > 0
      ? settings.ascentMPerHour
      : DEFAULT_ASCENT_MPERH;
  const dKm = Math.max(0, sample.distanceKm - (settings.fromDistanceKm ?? 0));
  const dGainM = Math.max(0, sample.gainM - (settings.fromGainM ?? 0));
  const hours = dKm / speed + dGainM / ascent;
  return settings.startMs + hours * 3_600_000;
}

/* ---------------- Codes météo WMO ---------------- */

export interface WeatherCondition {
  label: string;
  icon: string;
  storm: boolean;
}

const CONDITIONS: Record<number, WeatherCondition> = {
  0: { label: "Ciel dégagé", icon: "☀️", storm: false },
  1: { label: "Peu nuageux", icon: "🌤️", storm: false },
  2: { label: "Partiellement nuageux", icon: "⛅", storm: false },
  3: { label: "Couvert", icon: "☁️", storm: false },
  45: { label: "Brouillard", icon: "🌫️", storm: false },
  48: { label: "Brouillard givrant", icon: "🌫️", storm: false },
  51: { label: "Bruine légère", icon: "🌦️", storm: false },
  53: { label: "Bruine", icon: "🌦️", storm: false },
  55: { label: "Bruine forte", icon: "🌦️", storm: false },
  56: { label: "Bruine verglaçante", icon: "🌧️", storm: false },
  57: { label: "Bruine verglaçante forte", icon: "🌧️", storm: false },
  61: { label: "Pluie faible", icon: "🌦️", storm: false },
  63: { label: "Pluie", icon: "🌧️", storm: false },
  65: { label: "Forte pluie", icon: "🌧️", storm: false },
  66: { label: "Pluie verglaçante", icon: "🌧️", storm: false },
  67: { label: "Pluie verglaçante forte", icon: "🌧️", storm: false },
  71: { label: "Neige faible", icon: "🌨️", storm: false },
  73: { label: "Neige", icon: "🌨️", storm: false },
  75: { label: "Forte neige", icon: "🌨️", storm: false },
  77: { label: "Grains de neige", icon: "🌨️", storm: false },
  80: { label: "Averses faibles", icon: "🌦️", storm: false },
  81: { label: "Averses", icon: "🌧️", storm: false },
  82: { label: "Fortes averses", icon: "🌧️", storm: false },
  85: { label: "Averses de neige", icon: "🌨️", storm: false },
  86: { label: "Fortes averses de neige", icon: "🌨️", storm: false },
  95: { label: "Orage", icon: "⛈️", storm: true },
  96: { label: "Orage avec grêle", icon: "⛈️", storm: true },
  99: { label: "Orage violent avec grêle", icon: "⛈️", storm: true },
};

const UNKNOWN_CONDITION: WeatherCondition = {
  label: "Conditions inconnues",
  icon: "❓",
  storm: false,
};

export function describeWeatherCode(code: number): WeatherCondition {
  return CONDITIONS[code] ?? UNKNOWN_CONDITION;
}


/* ---------------- Heure de départ saisie ---------------- */

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Heure locale au format HH:MM (pour un champ de saisie). */
export function formatTimeHHMM(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * Lit une heure « HH:MM » et la place aujourd'hui (date de `nowMs`).
 * Renvoie null si la saisie est vide ou invalide.
 */
export function parseStartTimeToday(
  value: string,
  nowMs: number
): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2]);
  if (hours > 23 || minutes > 59) return null;
  const d = new Date(nowMs);
  d.setHours(hours, minutes, 0, 0);
  return d.getTime();
}

/* ---------------- Lecture et alertes ---------------- */

// Lecture des prévisions, évaluation par point et alertes (weatherForecast).
export * from "@/core/weatherForecast";
