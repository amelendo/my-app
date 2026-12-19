import { describe, expect, it } from "vitest";
import {
  describeWeatherCode,
  estimateEtaMs,
  evaluatePoint,
  evaluateSamples,
  findHourly,
  formatAgeFr,
  formatHourFr,
  parseLocalIsoMs,
  parseOpenMeteo,
  sampleTrackForWeather,
  summarizePoint,
  weatherPointKey,
  worstAlert,
  type PointForecast,
  type TrackSample,
} from "@/core/weather";
import type { TrackPoint } from "@/utils/gpxParser";

const localMs = (
  y: number,
  mo: number,
  d: number,
  h: number,
  mi = 0
) => new Date(y, mo - 1, d, h, mi).getTime();

const track: TrackPoint[] = [
  { lat: 45.9, lon: 6.86, ele: 1000, cumDist: 0 },
  { lat: 45.91, lon: 6.86, ele: 1300, cumDist: 2 },
  { lat: 45.92, lon: 6.86, ele: 1500, cumDist: 4 },
  { lat: 45.93, lon: 6.86, ele: 1100, cumDist: 8 },
];

const summitSample: TrackSample = {
  kind: "summit",
  label: "Sommet",
  lat: 45.92,
  lon: 6.86,
  ele: 1500,
  distanceKm: 4,
  gainM: 500,
};

function forecastWithStorm(): PointForecast {
  return {
    latitude: 45.92,
    longitude: 6.86,
    elevationM: 1500,
    hourly: [
      {
        timeMs: localMs(2026, 12, 17, 14),
        temperatureC: 12,
        apparentC: 11,
        precipitationProb: 20,
        weatherCode: 2,
        windKmh: 15,
        gustKmh: 30,
        freezingLevelM: 3200,
      },
      {
        timeMs: localMs(2026, 12, 17, 15),
        temperatureC: 13,
        apparentC: 12,
        precipitationProb: 85,
        weatherCode: 95,
        windKmh: 25,
        gustKmh: 70,
        freezingLevelM: 3300,
      },
    ],
    sunriseMs: [localMs(2026, 12, 17, 8, 10)],
    sunsetMs: [localMs(2026, 12, 17, 17, 2)],
    fetchedAtMs: 1,
  };
}

describe("weather : échantillons et ETA", () => {
  it("échantillonne départ, sommet et arrivée", () => {
    const samples = sampleTrackForWeather(track);
    expect(samples.map((s) => s.kind)).toEqual(["start", "summit", "end"]);
    expect(samples[0]).toMatchObject({ label: "Départ", distanceKm: 0, ele: 1000 });
    expect(samples[1]).toMatchObject({
      label: "Sommet",
      lat: 45.92,
      ele: 1500,
      distanceKm: 4,
    });
    expect(samples[1].gainM).toBeGreaterThan(400);
    expect(samples[2]).toMatchObject({ label: "Arrivée", distanceKm: 8 });
  });

  it("n'ajoute pas de sommet si le point haut est au départ", () => {
    const downhill: TrackPoint[] = [
      { lat: 45.9, lon: 6.86, ele: 1800, cumDist: 0 },
      { lat: 45.91, lon: 6.86, ele: 1400, cumDist: 1 },
      { lat: 45.92, lon: 6.86, ele: 1000, cumDist: 2 },
    ];
    expect(sampleTrackForWeather(downhill).map((s) => s.kind)).toEqual([
      "start",
      "end",
    ]);
    expect(sampleTrackForWeather([])).toEqual([]);
    expect(sampleTrackForWeather([downhill[0]]).map((s) => s.kind)).toEqual([
      "start",
    ]);
  });

  it("estime l'heure d'arrivée selon distance et D+", () => {
    const startMs = localMs(2026, 12, 17, 9);
    const eta = estimateEtaMs(summitSample, {
      startMs,
      speedKmh: 5,
      ascentMPerHour: 400,
    });
    // 4 km à 5 km/h = 0,8 h ; 500 m à 400 m/h = 1,25 h
    expect(eta - startMs).toBeCloseTo((0.8 + 1.25) * 3_600_000, -2);

    const inRace = estimateEtaMs(summitSample, {
      startMs,
      speedKmh: 4,
      ascentMPerHour: 400,
      fromDistanceKm: 2,
      fromGainM: 250,
    });
    // 2 km à 4 km/h = 0,5 h ; 250 m à 400 m/h = 0,625 h
    expect(inRace - startMs).toBeCloseTo((0.5 + 0.625) * 3_600_000, -2);
  });
});

describe("weather : codes et lecture Open-Meteo", () => {
  it("traduit les codes WMO et repère les orages", () => {
    expect(describeWeatherCode(0).storm).toBe(false);
    expect(describeWeatherCode(95).storm).toBe(true);
    expect(describeWeatherCode(96).storm).toBe(true);
    expect(describeWeatherCode(99).storm).toBe(true);
    expect(describeWeatherCode(999).label).toContain("inconnues");
  });

  it("convertit une heure locale avec le décalage utc", () => {
    expect(parseLocalIsoMs("2026-12-17T15:00", 3600)).toBe(
      Date.UTC(2026, 11, 17, 14, 0)
    );
    expect(parseLocalIsoMs("2026-06-17T15:00", 7200)).toBe(
      Date.UTC(2026, 5, 17, 13, 0)
    );
    expect(parseLocalIsoMs("n'importe quoi", 0)).toBeNull();
  });

  it("lit une réponse multi-points d'Open-Meteo", () => {
    const payload = [
      {
        latitude: 45.92,
        longitude: 6.86,
        elevation: 1500,
        utc_offset_seconds: 3600,
        hourly: {
          time: ["2026-12-17T15:00", "2026-12-17T14:00"],
          temperature_2m: [3, 2],
          apparent_temperature: [-2, -1],
          precipitation_probability: [85, 10],
          weather_code: [95, 2],
          wind_speed_10m: [25, 10],
          wind_gusts_10m: [70, 20],
          freezing_level_height: [3300, 3200],
        },
        daily: {
          sunrise: ["2026-12-17T08:10"],
          sunset: ["2026-12-17T17:02"],
        },
      },
      {
        latitude: 45.9,
        longitude: 6.86,
        elevation: 1000,
        utc_offset_seconds: 3600,
        hourly: {
          time: ["2026-12-17T15:00"],
          temperature_2m: [6],
          apparent_temperature: [4],
          precipitation_probability: [null],
          weather_code: [61],
          wind_speed_10m: [12],
          wind_gusts_10m: [25],
          freezing_level_height: [null],
        },
        daily: { sunrise: [], sunset: [] },
      },
    ];
    const out = parseOpenMeteo(payload, 1234);
    expect(out).toHaveLength(2);
    expect(out[0].hourly).toHaveLength(2);
    expect(out[0].hourly[0].timeMs).toBeLessThan(out[0].hourly[1].timeMs);
    expect(out[0].hourly[0]).toMatchObject({
      temperatureC: 2,
      apparentC: -1,
      weatherCode: 2,
    });
    expect(out[0].hourly[1]).toMatchObject({
      temperatureC: 3,
      weatherCode: 95,
      gustKmh: 70,
      freezingLevelM: 3300,
    });
    expect(out[0].sunsetMs[0]).toBe(Date.UTC(2026, 11, 17, 16, 2));
    expect(out[1].hourly[0].precipitationProb).toBe(0);
    expect(out[1].hourly[0].freezingLevelM).toBeNull();
    expect(out[0].fetchedAtMs).toBe(1234);
    expect(parseOpenMeteo({}, 1)).toEqual([]);
  });

  it("déduit une clé de cache stable", () => {
    expect(weatherPointKey(45.9237, 6.8694, 1504)).toBe("45.924,6.869,1500");
    expect(weatherPointKey(45.9237, 6.8694)).toBe("45.924,6.869,-");
  });
});

describe("weather : évaluation, phrases et alertes", () => {
  const forecast = forecastWithStorm();

  it("choisit l'heure la plus proche", () => {
    const eta = localMs(2026, 12, 17, 15, 10);
    const hour = findHourly(forecast, eta)!;
    expect(hour.weatherCode).toBe(95);
    expect(hour.timeMs).toBe(localMs(2026, 12, 17, 15));
    expect(findHourly({ ...forecast, hourly: [] }, eta)).toBeNull();
  });

  it("annonce « Tu seras au sommet à 15 h, orage prévu. »", () => {
    const eta = localMs(2026, 12, 17, 15);
    const e = evaluatePoint(summitSample, forecast, eta)!;
    expect(e.storm).toBe(true);
    expect(e.strongWind).toBe(true);
    expect(e.afterSunset).toBe(false);
    expect(e.sunsetMs).toBe(localMs(2026, 12, 17, 17, 2));
    expect(summarizePoint(e)).toBe(
      "Tu seras au sommet à 15 h, orage prévu."
    );
    expect(formatHourFr(localMs(2026, 12, 17, 15))).toBe("15 h");
    expect(formatHourFr(localMs(2026, 12, 17, 17, 2))).toBe("17 h 02");
  });

  it("signale le coucher du soleil et la pluie", () => {
    const eta = localMs(2026, 12, 17, 18, 30);
    const e = evaluatePoint(summitSample, forecast, eta)!;
    expect(e.afterSunset).toBe(true);
    expect(summarizePoint(e)).toContain("après le coucher du soleil");

    const rain: PointForecast = {
      ...forecast,
      hourly: [
        {
          ...forecast.hourly[0],
          precipitationProb: 75,
          weatherCode: 63,
          gustKmh: 20,
          windKmh: 10,
        },
      ],
    };
    const r = evaluatePoint(summitSample, rain, localMs(2026, 12, 17, 14))!;
    expect(r.storm).toBe(false);
    expect(summarizePoint(r)).toBe(
      "Tu seras au sommet à 14 h, pluie probable (75 %)."
    );
  });

  it("évalue tous les points et remonte l'alerte la plus grave", () => {
    const samples = sampleTrackForWeather(track);
    const forecasts: Record<string, PointForecast> = {};
    const base = forecastWithStorm();
    for (const s of samples) {
      forecasts[weatherPointKey(s.lat, s.lon, s.ele)] = {
        ...base,
        hourly: s.kind === "summit" ? base.hourly : base.hourly.slice(0, 1),
      };
    }
    const evals = evaluateSamples(samples, forecasts, {
      startMs: localMs(2026, 12, 17, 13),
      speedKmh: 5,
      ascentMPerHour: 400,
    });
    expect(evals).toHaveLength(3);
    const alert = worstAlert(evals)!;
    expect(alert.level).toBe("danger");
    expect(alert.message).toBe("Tu seras au sommet à 15 h, orage prévu.");
    expect(worstAlert([])).toBeNull();
    expect(evaluateSamples(samples, {}, { startMs: 0, speedKmh: 5, ascentMPerHour: 400 })).toEqual([]);
  });

  it("formate l'âge d'une prévision", () => {
    expect(formatAgeFr(10_000)).toBe("à l'instant");
    expect(formatAgeFr(25 * 60_000)).toBe("il y a 25 min");
    expect(formatAgeFr(2 * 3_600_000)).toBe("il y a 2 h");
    expect(formatAgeFr(49 * 3_600_000)).toBe("il y a 2 jours");
  });
});
