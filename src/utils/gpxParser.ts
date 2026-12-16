// src/utils/gpxParser.ts
import { addElevation, newElevationTotals } from "@/core/elevation";
import { distanceMeters } from "@/utils/navigation";

export interface TrackPoint {
  lat: number;
  lon: number;
  ele?: number;
  time?: string | number;
  cumDist?: number; // distance cumulée en km
}

export interface GPXTrack {
  name: string;
  points: TrackPoint[];
  distance: number;      // km
  elevationGain: number; // m
  elevationLoss: number; // m
}

/**
 * Parse un contenu GPX XML et renvoie un objet GPXTrack
 * avec calcul des distances, altitudes et distances cumulées.
 */
export const parseGPX = (gpxContent: string): GPXTrack => {
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(gpxContent, "text/xml");

  const trackName =
    xmlDoc.querySelector("trk name")?.textContent ||
    xmlDoc.querySelector("rte name")?.textContent ||
    xmlDoc.querySelector("metadata name")?.textContent ||
    "Parcours";

  // Un GPX peut décrire le parcours de trois façons. On prend la première
  // qui contient des points : trace enregistrée (trkpt), itinéraire proposé
  // (rtept), ou à défaut des waypoints (wpt).
  let rawPoints = xmlDoc.querySelectorAll("trkpt");
  if (rawPoints.length === 0) rawPoints = xmlDoc.querySelectorAll("rtept");
  if (rawPoints.length === 0) rawPoints = xmlDoc.querySelectorAll("wpt");

  const points: TrackPoint[] = [];

  rawPoints.forEach((point) => {
    const lat = parseFloat(point.getAttribute("lat") || "0");
    const lon = parseFloat(point.getAttribute("lon") || "0");
    const ele = point.querySelector("ele")?.textContent;
    const time = point.querySelector("time")?.textContent;

    points.push({
      lat,
      lon,
      ele: ele ? parseFloat(ele) : undefined,
      time: time || undefined,
    });
  });

  if (points.length === 0) {
    throw new Error(
      "Aucun point trouvé dans le fichier GPX (ni trace, ni itinéraire)."
    );
  }

  // --- Calcul cumulatif distance / altitude ---
  let distanceM = 0;
  const elevation = newElevationTotals();
  points[0].cumDist = 0;

  for (let i = 1; i < points.length; i++) {
    distanceM += distanceMeters(points[i - 1], points[i]);
    points[i].cumDist = distanceM / 1000; // km
    addElevation(elevation, points[i - 1].ele, points[i].ele);
  }

  return {
    name: trackName,
    points,
    distance: Math.round((distanceM / 1000) * 100) / 100, // total km (2 décimales)
    elevationGain: Math.round(elevation.gainM),
    elevationLoss: Math.round(elevation.lossM),
  };
};
