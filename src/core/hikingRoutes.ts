// Sentiers de randonnée (BD TOPO IGN via WFS, GeoJSON) : lecture et simplification.
import {
  simplifyLinesKeepingJunctions,
  type GeoBounds,
  type LatLon,
} from "@/core/geoLines";
import { isClimbingRoute } from "@/core/routeExclusions";

export interface HikingLine {
  id: string;
  name?: string;
  points: LatLon[];
}

export const HIKING_TYPENAME = "BDTOPO_V3:itineraire_autre";
export const HIKING_WFS_URL = "https://data.geopf.fr/wfs";

const fmt = (n: number) => n.toFixed(6);

/**
 * Requête WFS des itinéraires de randonnée pédestre (GR, PR, sentiers
 * balisés) dans un rectangle. BBOX en latitude,longitude (CRS URN Géoplateforme).
 */
export function buildHikingWfsUrl(bounds: GeoBounds, count = 1500): string {
  const bbox =
    `${fmt(bounds.south)},${fmt(bounds.west)},` +
    `${fmt(bounds.north)},${fmt(bounds.east)},urn:ogc:def:crs:EPSG::4326`;
  return (
    `${HIKING_WFS_URL}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature` +
    `&TYPENAMES=${encodeURIComponent(HIKING_TYPENAME)}&COUNT=${count}` +
    `&SRSNAME=EPSG:4326&BBOX=${bbox}` +
    `&OUTPUTFORMAT=${encodeURIComponent("application/json")}`
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readLine(raw: unknown): LatLon[] | null {
  if (!Array.isArray(raw)) return null;
  const points: LatLon[] = [];
  for (const pair of raw) {
    if (!Array.isArray(pair) || pair.length < 2) continue;
    const lon = pair[0];
    const lat = pair[1];
    if (
      typeof lat !== "number" ||
      typeof lon !== "number" ||
      !Number.isFinite(lat) ||
      !Number.isFinite(lon)
    ) {
      continue;
    }
    points.push({ lat, lon });
  }
  return points.length >= 2 ? points : null;
}

const PEDESTRIAN_NATURE = "itinéraire de randonnée pédestre";

/** La table contient aussi des itinéraires cyclables ou équestres. */
function isPedestrianRoute(props: Record<string, unknown>): boolean {
  if (typeof props.nature !== "string" || !props.nature.trim()) return true;
  return props.nature.trim().toLowerCase() === PEDESTRIAN_NATURE;
}

/** Lit une FeatureCollection WFS (LineString / MultiLineString). */
export function parseHikingRoutes(
  payload: unknown,
  minStepM = 15
): HikingLine[] {
  if (!isRecord(payload) || !Array.isArray(payload.features)) return [];
  const pending: Array<{
    id: string;
    name: string | undefined;
    raw: LatLon[];
  }> = [];
  payload.features.forEach((feature, index) => {
    if (!isRecord(feature) || !isRecord(feature.geometry)) return;
    const geometry = feature.geometry;
    const props = isRecord(feature.properties) ? feature.properties : {};
    if (!isPedestrianRoute(props)) return;
    const name =
      typeof props.toponyme === "string" && props.toponyme.trim()
        ? props.toponyme.trim()
        : typeof props.numero === "string" && props.numero.trim()
        ? props.numero.trim()
        : typeof props.name === "string" && props.name.trim()
        ? props.name.trim()
        : undefined;
    if (isClimbingRoute(name, props)) return;
    const baseId =
      typeof feature.id === "string" || typeof feature.id === "number"
        ? String(feature.id)
        : `route-${index}`;
    const coords = geometry.coordinates;
    const rawLines: unknown[] =
      geometry.type === "MultiLineString" && Array.isArray(coords)
        ? coords
        : geometry.type === "LineString"
        ? [coords]
        : [];
    rawLines.forEach((rawLine, lineIndex) => {
      const raw = readLine(rawLine);
      if (!raw) return;
      pending.push({ id: `${baseId}-${lineIndex}`, name, raw });
    });
  });
  const simplified = simplifyLinesKeepingJunctions(
    pending.map((item) => item.raw),
    minStepM
  );
  const lines: HikingLine[] = [];
  pending.forEach((item, position) => {
    const points = simplified[position];
    if (points.length < 2) return;
    lines.push({ id: item.id, name: item.name, points });
  });
  return lines;
}
