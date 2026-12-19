// Fonds de carte et calques topographiques (définitions pures).
// - Plan IGN v2 : carte topographique 1:25 000 de la Géoplateforme (équivalent
//   actuel du SCAN 25, qui n'est plus diffusé en accès libre).
// - Courbes de niveau : couche transparente IGN (Géoplateforme).
// - OSM et OpenTopoMap : fonds communautaires.

export type BasemapId = "mapbox" | "ign" | "osm" | "opentopomap";

export interface BasemapDef {
  id: BasemapId;
  label: string;
  shortLabel: string;
  /** URL de tuiles raster ; absent pour Mapbox (style vectoriel). */
  tiles?: string[];
  tileSize: number;
  minzoom?: number;
  maxzoom?: number;
  attribution: string;
}

const GEO_PLATEFORME = "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0";

export const PLAN_IGN_TILES =
  `${GEO_PLATEFORME}&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal` +
  "&FORMAT=image/png&TILEMATRIXSET=PM_0_19&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";

export const CONTOUR_TILES =
  `${GEO_PLATEFORME}&LAYER=ELEVATION.CONTOUR.LINE&STYLE=normal` +
  "&FORMAT=image/png&TILEMATRIXSET=PM_6_18&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";

export const CONTOUR_ATTRIBUTION = "Courbes de niveau : © IGN / Géoplateforme";
export const HIKING_ATTRIBUTION = "Sentiers GR/PR® : © IGN BD TOPO® / Géoplateforme";

export const CONTOUR_LAYER = {
  tiles: [CONTOUR_TILES],
  tileSize: 256,
  minzoom: 6,
  maxzoom: 18,
  attribution: CONTOUR_ATTRIBUTION,
};

export const BASEMAPS: Record<BasemapId, BasemapDef> = {
  ign: {
    id: "ign",
    label: "Plan IGN v2 (topo France)",
    shortLabel: "IGN",
    tiles: [PLAN_IGN_TILES],
    tileSize: 256,
    minzoom: 0,
    maxzoom: 19,
    attribution: "© IGN / Géoplateforme – Plan IGN v2",
  },
  opentopomap: {
    id: "opentopomap",
    label: "OpenTopoMap (courbes, sentiers)",
    shortLabel: "OpenTopo",
    tiles: ["https://a.tile.opentopomap.org/{z}/{x}/{y}.png"],
    tileSize: 256,
    minzoom: 0,
    maxzoom: 16,
    attribution: "© OpenStreetMap contributors, SRTM | © OpenTopoMap (CC-BY-SA)",
  },
  osm: {
    id: "osm",
    label: "OpenStreetMap (standard)",
    shortLabel: "OSM",
    tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
    tileSize: 256,
    minzoom: 0,
    maxzoom: 19,
    attribution: "© OpenStreetMap contributors",
  },
  mapbox: {
    id: "mapbox",
    label: "Mapbox Outdoors",
    shortLabel: "Mapbox",
    tileSize: 512,
    attribution: "© Mapbox © OpenStreetMap",
  },
};

export const BASEMAP_ORDER: BasemapId[] = [
  "ign",
  "opentopomap",
  "osm",
  "mapbox",
];

export function isBasemapId(value: unknown): value is BasemapId {
  return (
    value === "mapbox" ||
    value === "ign" ||
    value === "osm" ||
    value === "opentopomap"
  );
}

/** Mention légale à afficher pour le fond et les calques actifs. */
export function basemapCredits(
  id: BasemapId,
  contours: boolean,
  hiking: boolean
): string {
  const parts = [BASEMAPS[id].attribution];
  if (contours && id !== "ign") parts.push(CONTOUR_ATTRIBUTION);
  if (hiking) parts.push(HIKING_ATTRIBUTION);
  return parts.join(" · ");
}
