// Réseau de sentiers du créateur de parcours : itinéraires officiels (BD TOPO
// IGN) et chemins OSM avec leurs indications d'accès et de fréquentation.
import {
  simplifyLinesKeepingJunctions,
  type GeoBounds,
  type LatLon,
} from "@/core/geoLines";
import type { HikingLine } from "@/core/hikingRoutes";
import { classifyHighway, HIGHWAY_PATTERN, type RoadWay } from "@/core/roads";

export type TrailKind = "official" | "path" | "road";
export type AccessLevel = "open" | "uncertain" | "forbidden";

export interface TrailWay {
  id: string;
  kind: TrailKind;
  name?: string;
  ref?: string;
  points: LatLon[];
  access: AccessLevel;
  lowTraffic: boolean;
}

export const TRAIL_HIGHWAY_PATTERN = HIGHWAY_PATTERN;
/** Au-delà, la zone visible est trop vaste pour charger le réseau d'un coup. */
export const MAX_NETWORK_SPAN_DEG = 0.35;

const fmt = (n: number) => n.toFixed(6);

/** Requête Overpass : tous les chemins de la zone visible, avec leurs tags. */
export function buildTrailNetworkQuery(bounds: GeoBounds): string {
  const bbox = `${fmt(bounds.south)},${fmt(bounds.west)},${fmt(bounds.north)},${fmt(bounds.east)}`;
  return `[out:json][timeout:25];way["highway"~"${TRAIL_HIGHWAY_PATTERN}"](${bbox});out tags geom;`;
}

/** Vrai si la carte dézoomée couvre une zone trop grande pour le réseau. */
export function isNetworkSpanTooLarge(bounds: GeoBounds): boolean {
  return (
    bounds.east - bounds.west > MAX_NETWORK_SPAN_DEG ||
    bounds.north - bounds.south > MAX_NETWORK_SPAN_DEG
  );
}

/* ---------- Accès et fréquentation ---------- */

function tagString(tags: Record<string, unknown>, key: string): string {
  const value = tags[key];
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

const FORBIDDEN_VALUES = new Set(["no", "private"]);
const UNCERTAIN_VALUES = new Set([
  "destination",
  "customers",
  "permit",
  "delivery",
  "military",
]);
const OPEN_VALUES = new Set([
  "yes",
  "designated",
  "permissive",
  "official",
  "public",
]);

/**
 * Accès piéton d'après les tags OSM. `foot` est plus précis que `access` :
 * un chemin `access=no` mais `foot=yes` reste ouvert aux marcheurs.
 */
export function classifyTrailAccess(
  tags: Record<string, unknown>
): AccessLevel {
  const foot = tagString(tags, "foot");
  if (foot) {
    if (FORBIDDEN_VALUES.has(foot)) return "forbidden";
    if (UNCERTAIN_VALUES.has(foot)) return "uncertain";
    if (OPEN_VALUES.has(foot)) return "open";
  }
  const access = tagString(tags, "access");
  if (access) {
    if (FORBIDDEN_VALUES.has(access)) return "forbidden";
    if (UNCERTAIN_VALUES.has(access)) return "uncertain";
  }
  return "open";
}

const LOW_VISIBILITY = new Set(["bad", "horrible", "no"]);
const GOOD_VISIBILITY = new Set(["excellent", "good"]);
const EASY_SCALES = new Set(["hiking"]);
const ALPINE_SCALES = new Set([
  "demanding_alpine_hiking",
  "difficult_alpine_hiking",
]);
const FOOT_PATHS = new Set(["path", "footway", "bridleway", "steps"]);

/**
 * Indicateur de faible fréquentation, estimé à partir des données ouvertes
 * (pas de comptage réel disponible) : chemin informel, visibilité mauvaise,
 * itinéraire alpin exigeant, ou sentier piéton sans nom, sans référence, sans
 * bonne visibilité et sans cotation pédestre facile. Une bonne visibilité ou
 * une cotation `hiking` est le signe d'un chemin entretenu et régulièrement
 * emprunté.
 */
export function isLowTrafficWay(
  tags: Record<string, unknown>,
  kind: TrailKind,
  name?: string
): boolean {
  if (kind !== "path") return false;
  if (tagString(tags, "informal") === "yes") return true;
  const visibility = tagString(tags, "trail_visibility");
  if (LOW_VISIBILITY.has(visibility)) return true;
  const sacScale = tagString(tags, "sac_scale");
  if (ALPINE_SCALES.has(sacScale)) return true;
  const highway = tagString(tags, "highway");
  const ref = tagString(tags, "ref");
  const resolvedName = name ?? tagString(tags, "name");
  const wellVisible = GOOD_VISIBILITY.has(visibility);
  const easy = EASY_SCALES.has(sacScale);
  return (
    FOOT_PATHS.has(highway) && !resolvedName && !ref && !wellVisible && !easy
  );
}

/* ---------- Lecture OSM (Overpass) ---------- */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readGeometry(raw: unknown): LatLon[] | null {
  if (!Array.isArray(raw)) return null;
  const points: LatLon[] = [];
  for (const item of raw) {
    if (!isRecord(item)) continue;
    const lat = item.lat;
    const lon = item.lon;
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

/** Lit une réponse Overpass `out tags geom` et garde tous les chemins. */
export function parseOsmTrailWays(
  payload: unknown,
  minStepM = 12
): TrailWay[] {
  if (!isRecord(payload) || !Array.isArray(payload.elements)) return [];
  const pending: Array<{
    element: Record<string, unknown>;
    kind: TrailKind;
    raw: LatLon[];
    index: number;
  }> = [];
  payload.elements.forEach((element, index) => {
    if (!isRecord(element) || element.type !== "way") return;
    const tags = isRecord(element.tags) ? element.tags : {};
    const kind = classifyHighway(tags.highway);
    if (!kind) return;
    const raw = readGeometry(element.geometry);
    if (!raw) return;
    pending.push({ element, kind, raw, index });
  });
  const simplified = simplifyLinesKeepingJunctions(
    pending.map((item) => item.raw),
    minStepM
  );
  const ways: TrailWay[] = [];
  pending.forEach((item, position) => {
    const points = simplified[position];
    if (points.length < 2) return;
    const element = item.element;
    const tags = isRecord(element.tags) ? element.tags : {};
    const kind = item.kind;
    const name =
      typeof tags.name === "string" && tags.name.trim()
        ? tags.name.trim()
        : undefined;
    const ref =
      typeof tags.ref === "string" && tags.ref.trim()
        ? tags.ref.trim()
        : undefined;
    const id =
      typeof element.id === "number" || typeof element.id === "string"
        ? `osm-${element.id}`
        : `osm-${item.index}`;
    ways.push({
      id,
      kind,
      name,
      ref,
      points,
      access: classifyTrailAccess(tags),
      lowTraffic: isLowTrafficWay(tags, kind, name),
    });
  });
  return ways;
}

/* ---------- Adaptateurs BD TOPO / sentiers de repli ---------- */

/** Itinéraires de randonnée officiels (GR, PR, sentiers balisés). */
export function officialTrailWays(lines: HikingLine[]): TrailWay[] {
  return lines.map((line) => ({
    id: `official-${line.id}`,
    kind: "official",
    name: line.name,
    points: line.points,
    access: "open",
    lowTraffic: false,
  }));
}

/** Routes et sentiers BD TOPO, utilisés quand OSM n'est pas disponible. */
export function roadsToTrailWays(roads: RoadWay[]): TrailWay[] {
  return roads.map((road) => ({
    id: `road-${road.id}`,
    kind: road.kind,
    name: road.name,
    points: road.points,
    access: "open",
    lowTraffic: road.kind === "path" && !road.name,
  }));
}
