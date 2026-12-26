// Relations OSM de randonnée pédestre (Overpass `out geom`) : lecture et
// conversion en tronçons officiels, en complément de la BD TOPO IGN.
import {
  simplifyLinesKeepingJunctions,
  type GeoBounds,
  type LatLon,
} from "@/core/geoLines";
import { isClimbingRoute } from "@/core/routeExclusions";
import type { TrailWay } from "@/core/trailNetwork";

const fmt = (n: number) => n.toFixed(6);
const HIKING_ROUTE_PATTERN = "^(hiking|foot|walking)$";
const HIKING_ROUTE_VALUES = new Set(["hiking", "foot", "walking"]);

/** Relations OSM `route=hiking|foot|walking` nommées (ou avec `ref`) de la zone. */
export function buildOsmHikingRoutesQuery(bounds: GeoBounds): string {
  const bbox = `${fmt(bounds.south)},${fmt(bounds.west)},${fmt(bounds.north)},${fmt(bounds.east)}`;
  const filter = `["type"="route"]["route"~"${HIKING_ROUTE_PATTERN}"]`;
  return (
    `[out:json][timeout:25];` +
    `(relation${filter}["name"](${bbox});` +
    `relation${filter}[!name]["ref"](${bbox}););` +
    `out geom(${bbox});`
  );
}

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

function relationName(tags: Record<string, unknown>): {
  name: string;
  ref?: string;
} | null {
  const name =
    typeof tags.name === "string" && tags.name.trim()
      ? tags.name.trim()
      : undefined;
  const ref =
    typeof tags.ref === "string" && tags.ref.trim()
      ? tags.ref.trim()
      : undefined;
  const label = name ?? ref;
  if (!label) return null;
  return { name: label, ...(ref ? { ref } : {}) };
}

interface PendingRouteWay {
  id: string;
  name: string;
  ref?: string;
  raw: LatLon[];
}

function collectRelationWays(
  element: unknown,
  index: number
): PendingRouteWay[] {
  if (!isRecord(element) || element.type !== "relation") return [];
  const tags = isRecord(element.tags) ? element.tags : {};
  const route =
    typeof tags.route === "string" ? tags.route.trim().toLowerCase() : "";
  if (!HIKING_ROUTE_VALUES.has(route)) return [];
  if (isClimbingRoute(undefined, tags)) return [];
  const label = relationName(tags);
  if (!label || isClimbingRoute(label.name, tags)) return [];
  const relationId =
    typeof element.id === "number" || typeof element.id === "string"
      ? String(element.id)
      : `rel-${index}`;
  const members = Array.isArray(element.members) ? element.members : [];
  const pending: PendingRouteWay[] = [];
  members.forEach((member, memberIndex) => {
    if (!isRecord(member) || member.type !== "way") return;
    const raw = readGeometry(member.geometry);
    if (!raw) return;
    pending.push({
      id: `official-osm-${relationId}-${memberIndex}`,
      name: label.name,
      ...(label.ref ? { ref: label.ref } : {}),
      raw,
    });
  });
  return pending;
}

/** Lit une réponse Overpass `out geom` et garde les relations de randonnée. */
export function parseOsmHikingRoutes(
  payload: unknown,
  minStepM = 20
): TrailWay[] {
  if (!isRecord(payload) || !Array.isArray(payload.elements)) return [];
  const pending: PendingRouteWay[] = [];
  payload.elements.forEach((element, index) => {
    pending.push(...collectRelationWays(element, index));
  });
  const simplified = simplifyLinesKeepingJunctions(
    pending.map((item) => item.raw),
    minStepM
  );
  const ways: TrailWay[] = [];
  pending.forEach((item, position) => {
    const points = simplified[position];
    if (points.length < 2) return;
    ways.push({
      id: item.id,
      kind: "official",
      name: item.name,
      ...(item.ref ? { ref: item.ref } : {}),
      points,
      access: "open",
      lowTraffic: false,
    });
  });
  return ways;
}
