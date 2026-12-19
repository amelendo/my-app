// Calques ajoutés au-dessus du style Mapbox : fond raster (Plan IGN v2, OSM,
// OpenTopoMap), courbes de niveau IGN et tracés GR/PR (BD TOPO).
// Sans changer de style : les couches du style Mapbox sont masquées puis
// restaurées lorsque le fond Mapbox Outdoors est choisi.
import type mapboxgl from "mapbox-gl";
import { BASEMAPS, CONTOUR_LAYER, type BasemapId } from "@/core/basemaps";
import type { HikingLine } from "@/core/hikingRoutes";

const BASEMAP_SOURCE = "tn-basemap";
export const BASEMAP_LAYER = "tn-basemap-layer";
const CONTOUR_SOURCE = "tn-contours";
export const CONTOUR_LAYER_ID = "tn-contours-layer";
const HIKING_SOURCE = "tn-hiking";
export const HIKING_LAYER_ID = "tn-hiking-line";

/** Visibilité d'origine des couches du style Mapbox (pour restauration). */
export type OriginalVisibility = Map<string, "visible" | "none">;

function isOwnLayer(id: string): boolean {
  return (
    id.startsWith("tn-") || id === "route" || id === "userPathLine"
  );
}

function rememberAndHideStyleLayers(
  map: mapboxgl.Map,
  originals: OriginalVisibility
): void {
  if (originals.size > 0) return;
  const layers = map.getStyle()?.layers ?? [];
  for (const layer of layers) {
    if (isOwnLayer(layer.id)) continue;
    const layout = layer.layout as Record<string, unknown> | undefined;
    const visibility: "visible" | "none" =
      layout?.visibility === "none" ? "none" : "visible";
    originals.set(layer.id, visibility);
    map.setLayoutProperty(layer.id, "visibility", "none");
  }
}

function restoreStyleLayers(
  map: mapboxgl.Map,
  originals: OriginalVisibility
): void {
  for (const [id, visibility] of originals) {
    if (!map.getLayer(id)) continue;
    map.setLayoutProperty(id, "visibility", visibility);
  }
  originals.clear();
}

function removeLayerAndSource(
  map: mapboxgl.Map,
  layerId: string,
  sourceId: string
): void {
  if (map.getLayer(layerId)) map.removeLayer(layerId);
  if (map.getSource(sourceId)) map.removeSource(sourceId);
}

/**
 * Crée les calques courbes et GR/PR (masqués ou vides au départ) puis applique
 * le fond choisi. À appeler une fois la carte chargée, avant la trace.
 */
export function setupTerrainLayers(
  map: mapboxgl.Map,
  basemap: BasemapId,
  showContours: boolean,
  originals: OriginalVisibility
): void {
  if (!map.getSource(CONTOUR_SOURCE)) {
    map.addSource(CONTOUR_SOURCE, {
      type: "raster",
      tiles: CONTOUR_LAYER.tiles,
      tileSize: CONTOUR_LAYER.tileSize,
      minzoom: CONTOUR_LAYER.minzoom,
      maxzoom: CONTOUR_LAYER.maxzoom,
      attribution: CONTOUR_LAYER.attribution,
    });
    map.addLayer({
      id: CONTOUR_LAYER_ID,
      type: "raster",
      source: CONTOUR_SOURCE,
      layout: { visibility: "none" },
      paint: { "raster-opacity": 0.85 },
    });
  }

  if (!map.getSource(HIKING_SOURCE)) {
    map.addSource(HIKING_SOURCE, { type: "geojson", data: hikingData([]) });
    map.addLayer({
      id: HIKING_LAYER_ID,
      type: "line",
      source: HIKING_SOURCE,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": "#b91c8c",
        "line-width": ["interpolate", ["linear"], ["zoom"], 10, 1.2, 15, 2.8],
        "line-opacity": 0.85,
      },
    });
  }

  applyBasemap(map, basemap, showContours, originals);
}

/** Affiche le fond demandé (ou le style Mapbox d'origine). */
export function applyBasemap(
  map: mapboxgl.Map,
  id: BasemapId,
  showContours: boolean,
  originals: OriginalVisibility
): void {
  const def = BASEMAPS[id];
  if (id === "mapbox" || !def.tiles || def.tiles.length === 0) {
    removeLayerAndSource(map, BASEMAP_LAYER, BASEMAP_SOURCE);
    restoreStyleLayers(map, originals);
  } else {
    rememberAndHideStyleLayers(map, originals);
    removeLayerAndSource(map, BASEMAP_LAYER, BASEMAP_SOURCE);
    map.addSource(BASEMAP_SOURCE, {
      type: "raster",
      tiles: def.tiles,
      tileSize: def.tileSize,
      minzoom: def.minzoom ?? 0,
      maxzoom: def.maxzoom ?? 19,
      attribution: def.attribution,
    });
    map.addLayer({
      id: BASEMAP_LAYER,
      type: "raster",
      source: BASEMAP_SOURCE,
      paint: { "raster-fade-duration": 0 },
    });
    // Sous les courbes, les sentiers, la trace et le parcours.
    if (map.getLayer(CONTOUR_LAYER_ID)) {
      map.moveLayer(BASEMAP_LAYER, CONTOUR_LAYER_ID);
    } else if (map.getLayer(HIKING_LAYER_ID)) {
      map.moveLayer(BASEMAP_LAYER, HIKING_LAYER_ID);
    }
  }
  // Les courbes IGN sont déjà dessinées dans le Plan IGN : inutiles par-dessus.
  const contoursOn = showContours && id !== "ign";
  if (map.getLayer(CONTOUR_LAYER_ID)) {
    map.setLayoutProperty(
      CONTOUR_LAYER_ID,
      "visibility",
      contoursOn ? "visible" : "none"
    );
  }
}

export function hikingData(lines: HikingLine[]): GeoJSON.FeatureCollection {
  return {
    type: "FeatureCollection",
    features: lines.map((l) => ({
      type: "Feature",
      properties: { name: l.name ?? "" },
      geometry: {
        type: "LineString",
        coordinates: l.points.map((p) => [p.lon, p.lat]),
      },
    })),
  };
}

export function setHikingData(
  map: mapboxgl.Map,
  lines: HikingLine[]
): void {
  const source = map.getSource(HIKING_SOURCE) as
    | mapboxgl.GeoJSONSource
    | undefined;
  source?.setData(hikingData(lines));
}

export function setHikingVisible(map: mapboxgl.Map, visible: boolean): void {
  if (!map.getLayer(HIKING_LAYER_ID)) return;
  map.setLayoutProperty(
    HIKING_LAYER_ID,
    "visibility",
    visible ? "visible" : "none"
  );
}
