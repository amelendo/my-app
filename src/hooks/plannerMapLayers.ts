// Calques Mapbox du planificateur de parcours : réseau de sentiers, portions
// du parcours colorées par statut de contrôle qualité, sélection et points.
import type mapboxgl from "mapbox-gl";
import {
  routeGeoJson,
  selectedPieceGeoJson,
  trailNetworkGeoJson,
  waypointsGeoJson,
} from "@/core/plannerGeoJson";
import type { PieceAssessment, RouteMapCategory } from "@/core/routeQuality";
import type { SnapPoint } from "@/core/routeRouter";
import type { TrailWay } from "@/core/trailNetwork";
import {
  applyBasemap,
  setupTerrainLayers,
  type OriginalVisibility,
} from "@/hooks/mapLayers";
import type { MapPrefs } from "@/lib/mapPrefs";

export const NETWORK_SOURCE = "tn-network";
export const NETWORK_LAYER = "tn-network-line";
export const ROUTE_SOURCE = "tn-planner-route";
export const ROUTE_CASING_LAYER = "tn-planner-route-casing";
export const SELECTED_SOURCE = "tn-planner-selected";
export const SELECTED_LAYER = "tn-planner-selected-line";
export const WAYPOINTS_SOURCE = "tn-planner-waypoints";
export const WAYPOINTS_LAYER = "tn-planner-waypoint-dots";

interface RouteLayerDef {
  category: RouteMapCategory;
  id: string;
  color: string;
  width: number;
  dash?: [number, number];
}

/** Une couche par catégorie : couleur et style de trait explicites. */
export const ROUTE_STYLE_LAYERS: RouteLayerDef[] = [
  { category: "official", id: "tn-route-official", color: "#ff5a1f", width: 5 },
  { category: "path", id: "tn-route-path", color: "#16a34a", width: 5 },
  { category: "road", id: "tn-route-road", color: "#2563eb", width: 5 },
  {
    category: "scout",
    id: "tn-route-scout",
    color: "#f59e0b",
    width: 6,
    dash: [2, 2],
  },
  {
    category: "acknowledged",
    id: "tn-route-acknowledged",
    color: "#0d9488",
    width: 5,
  },
  {
    category: "forbidden",
    id: "tn-route-forbidden",
    color: "#dc2626",
    width: 6,
    dash: [2, 2],
  },
];

const EMPTY: GeoJSON.FeatureCollection = {
  type: "FeatureCollection",
  features: [],
};

function addPlannerSources(map: mapboxgl.Map): void {
  if (!map.getSource(NETWORK_SOURCE)) {
    map.addSource(NETWORK_SOURCE, { type: "geojson", data: EMPTY });
    map.addLayer({
      id: NETWORK_LAYER,
      type: "line",
      source: NETWORK_SOURCE,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": "#64748b",
        "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 17, 2.4],
        "line-opacity": 0.6,
      },
    });
  }
  if (!map.getSource(ROUTE_SOURCE)) {
    map.addSource(ROUTE_SOURCE, { type: "geojson", data: EMPTY });
    map.addLayer({
      id: ROUTE_CASING_LAYER,
      type: "line",
      source: ROUTE_SOURCE,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#ffffff", "line-width": 8, "line-opacity": 0.9 },
    });
  }
  if (!map.getSource(SELECTED_SOURCE)) {
    map.addSource(SELECTED_SOURCE, { type: "geojson", data: EMPTY });
    map.addLayer({
      id: SELECTED_LAYER,
      type: "line",
      source: SELECTED_SOURCE,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#0f172a", "line-width": 11, "line-opacity": 0.35 },
    });
  }
  for (const def of ROUTE_STYLE_LAYERS) {
    if (map.getLayer(def.id)) continue;
    map.addLayer({
      id: def.id,
      type: "line",
      source: ROUTE_SOURCE,
      filter: ["==", ["get", "category"], def.category],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": def.color,
        "line-width": def.width,
        ...(def.dash ? { "line-dasharray": def.dash } : {}),
      },
    });
  }
  if (!map.getSource(WAYPOINTS_SOURCE)) {
    map.addSource(WAYPOINTS_SOURCE, { type: "geojson", data: EMPTY });
    map.addLayer({
      id: WAYPOINTS_LAYER,
      type: "circle",
      source: WAYPOINTS_SOURCE,
      paint: {
        "circle-radius": [
          "case",
          ["==", ["get", "selected"], true],
          ["interpolate", ["linear"], ["zoom"], 11, 6, 15, 10],
          ["interpolate", ["linear"], ["zoom"], 11, 4, 15, 7],
        ],
        "circle-color": [
          "case",
          ["==", ["get", "selected"], true],
          "#ff5a1f",
          "#ffffff",
        ],
        "circle-stroke-color": "#ff5a1f",
        "circle-stroke-width": 3,
      },
    });
  }
}

/** Prépare les fonds, courbes et calques du planificateur (après chargement). */
export function setupPlannerLayers(
  map: mapboxgl.Map,
  prefs: MapPrefs,
  originals: OriginalVisibility
): void {
  setupTerrainLayers(map, prefs.basemap, prefs.contours, originals);
  addPlannerSources(map);
}

export function applyPlannerBasemap(
  map: mapboxgl.Map,
  prefs: MapPrefs,
  originals: OriginalVisibility
): void {
  applyBasemap(map, prefs.basemap, prefs.contours, originals);
}

function setData(
  map: mapboxgl.Map,
  sourceId: string,
  data: GeoJSON.FeatureCollection
): void {
  const source = map.getSource(sourceId) as mapboxgl.GeoJSONSource | undefined;
  source?.setData(data);
}

export function setPlannerNetworkData(
  map: mapboxgl.Map,
  ways: TrailWay[]
): void {
  setData(map, NETWORK_SOURCE, trailNetworkGeoJson(ways));
}

export function setPlannerRouteData(
  map: mapboxgl.Map,
  assessments: PieceAssessment[],
  selectedIndex: number | null
): void {
  setData(map, ROUTE_SOURCE, routeGeoJson(assessments));
  const selected =
    selectedIndex === null ? undefined : assessments[selectedIndex];
  setData(map, SELECTED_SOURCE, selectedPieceGeoJson(selected));
}

export function setPlannerWaypointsData(
  map: mapboxgl.Map,
  waypoints: SnapPoint[],
  selectedIndex?: number | null
): void {
  setData(
    map,
    WAYPOINTS_SOURCE,
    waypointsGeoJson(waypoints, selectedIndex)
  );
}
