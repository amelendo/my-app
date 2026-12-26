// Routes et sentiers : BD TOPO IGN (WFS, source principale en France) et
// Overpass/OSM (secours hors de France ou si le WFS échoue).
import {
  simplifyLinesKeepingJunctions,
  type GeoBounds,
  type LatLon,
} from "@/core/geoLines";

export type RoadKind = "road" | "path";

export interface RoadWay {
  id: string;
  kind: RoadKind;
  name?: string;
  points: LatLon[];
}

export const BDTOPO_ROADS_TYPENAME = "BDTOPO_V3:troncon_de_route";
export const BDTOPO_ROADS_WFS = "https://data.geopf.fr/wfs";
const BDTOPO_ROADS_FIELDS =
  "nature,geometrie,cpx_toponyme_route_nommee," +
  "nom_collaboratif_gauche,nom_collaboratif_droite";

/* ---------- Classification ---------- */

function fold(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

/** Natures BD TOPO utilisables pour rejoindre une route ou un village. */
const WFS_ROAD_NATURES = new Set([
  "route a 1 chaussee",
  "route a 2 chaussees",
  "route empierree",
  "voie de liaison",
  "rond-point",
]);

const WFS_PATH_NATURES = new Set(["sentier", "chemin", "escalier"]);

export function classifyRoadNature(nature: unknown): RoadKind | null {
  if (typeof nature !== "string") return null;
  const key = fold(nature);
  if (WFS_ROAD_NATURES.has(key)) return "road";
  if (WFS_PATH_NATURES.has(key)) return "path";
  return null;
}

/* ---------- BD TOPO (WFS GeoJSON) ---------- */

const fmt = (n: number) => n.toFixed(6);

/** Requête WFS BD TOPO : tronçons de route et sentiers dans un rectangle. */
export function buildRoadsWfsUrl(bounds: GeoBounds, count = 6000): string {
  // La Géoplateforme attend le BBOX en latitude,longitude avec ce CRS URN.
  const bbox =
    `${fmt(bounds.south)},${fmt(bounds.west)},` +
    `${fmt(bounds.north)},${fmt(bounds.east)},urn:ogc:def:crs:EPSG::4326`;
  return (
    `${BDTOPO_ROADS_WFS}?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature` +
    `&TYPENAMES=${encodeURIComponent(BDTOPO_ROADS_TYPENAME)}&COUNT=${count}` +
    `&SRSNAME=EPSG:4326&BBOX=${bbox}` +
    `&OUTPUTFORMAT=${encodeURIComponent("application/json")}` +
    `&propertyName=${encodeURIComponent(BDTOPO_ROADS_FIELDS)}`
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

function pickName(props: Record<string, unknown>): string | undefined {
  for (const key of [
    "nom_collaboratif_gauche",
    "nom_collaboratif_droite",
    "cpx_toponyme_route_nommee",
  ]) {
    const value = props[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return undefined;
}

/** Lit une réponse WFS GeoJSON (LineString ou MultiLineString). */
export function parseRoadsWfs(
  payload: unknown,
  minStepM = 15
): RoadWay[] {
  if (!isRecord(payload) || !Array.isArray(payload.features)) return [];
  const pending: Array<{
    baseId: string;
    kind: RoadKind;
    name: string | undefined;
    lines: Array<{ index: number; points: LatLon[] }>;
  }> = [];
  payload.features.forEach((feature, index) => {
    if (!isRecord(feature) || !isRecord(feature.geometry)) return;
    const props = isRecord(feature.properties) ? feature.properties : {};
    const kind = classifyRoadNature(props.nature);
    if (!kind) return;
    const geometry = feature.geometry;
    const coords = geometry.coordinates;
    const rawLines: unknown[] =
      geometry.type === "MultiLineString" && Array.isArray(coords)
        ? coords
        : geometry.type === "LineString"
        ? [coords]
        : [];
    const lines: Array<{ index: number; points: LatLon[] }> = [];
    rawLines.forEach((rawLine, lineIndex) => {
      const points = readLine(rawLine);
      if (points) lines.push({ index: lineIndex, points });
    });
    if (lines.length === 0) return;
    const baseId =
      typeof feature.id === "string" || typeof feature.id === "number"
        ? String(feature.id)
        : `road-${index}`;
    pending.push({ baseId, kind, name: pickName(props), lines });
  });
  const simplified = simplifyLinesKeepingJunctions(
    pending.flatMap((item) => item.lines.map((line) => line.points)),
    minStepM
  );
  const ways: RoadWay[] = [];
  let cursor = 0;
  for (const item of pending) {
    for (const line of item.lines) {
      const points = simplified[cursor++];
      if (points.length < 2) continue;
      ways.push({
        id: `${item.baseId}-${line.index}`,
        kind: item.kind,
        name: item.name,
        points,
      });
    }
  }
  return ways;
}

/* ---------- Overpass / OSM (secours) ---------- */

const ROAD_HIGHWAYS = new Set([
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
  "residential",
  "living_street",
  "service",
  "track",
  "road",
]);

const PATH_HIGHWAYS = new Set(["path", "footway", "bridleway", "steps"]);

/** Toutes les valeurs `highway` téléchargées (routes carrossables et sentiers). */
export const HIGHWAY_PATTERN =
  "^(primary|secondary|tertiary|unclassified|residential|living_street|service|track|road|path|footway|bridleway|steps)$";

export function classifyHighway(highway: unknown): RoadKind | null {
  if (typeof highway !== "string") return null;
  if (ROAD_HIGHWAYS.has(highway)) return "road";
  if (PATH_HIGHWAYS.has(highway)) return "path";
  return null;
}

/** Requête Overpass : routes et sentiers dans un rectangle. */
export function buildOverpassQuery(bounds: GeoBounds): string {
  const bbox = `${fmt(bounds.south)},${fmt(bounds.west)},${fmt(bounds.north)},${fmt(bounds.east)}`;
  return (
    "[out:json][timeout:25];" +
    `way["highway"~"${HIGHWAY_PATTERN}"](${bbox});` +
    "out geom;"
  );
}

function parseGeometry(value: unknown): LatLon[] | null {
  if (!Array.isArray(value)) return null;
  const points: LatLon[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) continue;
    const lat = raw.lat;
    const lon = raw.lon;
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

/** Lit une réponse Overpass `out geom` et garde routes et sentiers utiles. */
export function parseOverpassRoads(
  payload: unknown,
  minStepM = 15
): RoadWay[] {
  if (!isRecord(payload) || !Array.isArray(payload.elements)) return [];
  const pending: Array<{
    id: string;
    kind: RoadKind;
    name: string | undefined;
    raw: LatLon[];
  }> = [];
  payload.elements.forEach((element, index) => {
    if (!isRecord(element)) return;
    if (element.type !== "way") return;
    const tags = isRecord(element.tags) ? element.tags : {};
    const kind = classifyHighway(tags.highway);
    if (!kind) return;
    const raw = parseGeometry(element.geometry);
    if (!raw) return;
    const id =
      typeof element.id === "number" || typeof element.id === "string"
        ? String(element.id)
        : `way-${index}`;
    const name =
      typeof tags.name === "string" && tags.name.trim()
        ? tags.name.trim()
        : undefined;
    pending.push({ id, kind, name, raw });
  });
  const simplified = simplifyLinesKeepingJunctions(
    pending.map((item) => item.raw),
    minStepM
  );
  const ways: RoadWay[] = [];
  pending.forEach((item, position) => {
    const points = simplified[position];
    if (points.length < 2) return;
    ways.push({ id: item.id, kind: item.kind, name: item.name, points });
  });
  return ways;
}

export function countRoads(ways: RoadWay[]): {
  roads: number;
  paths: number;
  points: number;
} {
  let roads = 0;
  let paths = 0;
  let points = 0;
  for (const way of ways) {
    if (way.kind === "road") roads++;
    else paths++;
    points += way.points.length;
  }
  return { roads, paths, points };
}
