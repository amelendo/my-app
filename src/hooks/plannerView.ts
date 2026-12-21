// Vue mémorisée du planificateur et couverture du réseau chargé : la carte
// recharge les sentiers dès que la zone visible sort du rectangle déjà chargé.
import type mapboxgl from "mapbox-gl";
import { boundsCover, type GeoBounds } from "@/core/geoLines";

const VIEW_KEY = "trail-navigator.plannerView.v1";

export interface SavedView {
  lat: number;
  lon: number;
  zoom: number;
}

export function loadView(): SavedView | null {
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedView>;
    if (
      typeof parsed.lat === "number" &&
      typeof parsed.lon === "number" &&
      typeof parsed.zoom === "number" &&
      Number.isFinite(parsed.lat) &&
      Number.isFinite(parsed.lon) &&
      Number.isFinite(parsed.zoom)
    ) {
      return { lat: parsed.lat, lon: parsed.lon, zoom: parsed.zoom };
    }
  } catch {
    // stockage illisible : vue par défaut
  }
  return null;
}

export function saveView(map: mapboxgl.Map): void {
  try {
    const center = map.getCenter();
    localStorage.setItem(
      VIEW_KEY,
      JSON.stringify({ lat: center.lat, lon: center.lng, zoom: map.getZoom() })
    );
  } catch {
    // stockage indisponible : la vue n'est pas mémorisée
  }
}

/** Rectangle géographique de la vue courante de la carte. */
export function mapBounds(map: mapboxgl.Map): GeoBounds | null {
  const b = map.getBounds();
  if (!b) return null;
  return {
    west: b.getWest(),
    east: b.getEast(),
    south: b.getSouth(),
    north: b.getNorth(),
  };
}

/** Vrai si la vue sort de la zone pour laquelle le réseau a été chargé. */
export function viewNeedsNetwork(
  loaded: GeoBounds | null,
  view: GeoBounds
): boolean {
  return !loaded || !boundsCover(loaded, view);
}
