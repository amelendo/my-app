import { describe, expect, it } from "vitest";
import type mapboxgl from "mapbox-gl";
import {
  FEEDBACK_LAYER,
  FEEDBACK_SOURCE,
  WAYPOINTS_LAYER,
  setPlannerFeedbackData,
  setupPlannerLayers,
} from "@/hooks/plannerMapLayers";

interface AddedLayer {
  id: string;
  type?: string;
  paint?: Record<string, unknown>;
}

class FakeMap {
  sources = new Map<string, { data: unknown; setData: (data: unknown) => void }>();
  layers = new Map<string, AddedLayer>();
  addSource(id: string) {
    this.sources.set(id, {
      data: null,
      setData: (data: unknown) => {
        const source = this.sources.get(id);
        if (source) source.data = data;
      },
    });
  }
  getSource(id: string) {
    return this.sources.get(id);
  }
  addLayer(layer: AddedLayer) {
    this.layers.set(layer.id, layer);
  }
  getLayer(id: string) {
    return this.layers.get(id);
  }
  removeLayer(id: string) {
    this.layers.delete(id);
  }
  removeSource(id: string) {
    this.sources.delete(id);
  }
  getStyle() {
    return { layers: [] };
  }
  setLayoutProperty() {}
  moveLayer() {}
}

/** Chemins de toutes les utilisations de "zoom" dans une expression. */
function zoomPaths(expr: unknown, path: string[] = []): string[] {
  if (expr === "zoom") return [path.join(".")];
  if (!Array.isArray(expr)) return [];
  return expr.flatMap((item, index) => zoomPaths(item, [...path, String(index)]));
}

function setup() {
  const map = new FakeMap();
  setupPlannerLayers(
    map as unknown as mapboxgl.Map,
    { basemap: "mapbox", contours: false, hiking: true },
    new Map()
  );
  return map;
}

describe("calques du planificateur", () => {
  it("ajoute le calque des points avec un rayon valide pour Mapbox", () => {
    const map = setup();
    const layer = map.layers.get(WAYPOINTS_LAYER);
    expect(layer?.type).toBe("circle");
    const radius = layer?.paint?.["circle-radius"];
    expect(Array.isArray(radius)).toBe(true);
    if (!Array.isArray(radius)) return;
    // Mapbox n'accepte "zoom" qu'en entrée directe d'un interpolate/step racine.
    expect(radius[0]).toBe("interpolate");
    expect(radius[2]).toEqual(["zoom"]);
    expect(zoomPaths(radius)).toEqual(["2.0"]);
  });

  it("ajoute le calque de retour visuel et transmet le point cliqué", () => {
    const map = setup();
    const layer = map.layers.get(FEEDBACK_LAYER);
    expect(layer?.type).toBe("circle");
    setPlannerFeedbackData(map as unknown as mapboxgl.Map, { lat: 45, lon: 6 }, "error");
    const data = map.sources.get(FEEDBACK_SOURCE)?.data as
      | GeoJSON.FeatureCollection
      | undefined;
    expect(data?.features).toHaveLength(1);
    expect(data?.features[0].properties?.kind).toBe("error");
    expect(data?.features[0].geometry).toEqual({
      type: "Point",
      coordinates: [6, 45],
    });
    setPlannerFeedbackData(map as unknown as mapboxgl.Map, null, "error");
    const cleared = map.sources.get(FEEDBACK_SOURCE)?.data as
      | GeoJSON.FeatureCollection
      | undefined;
    expect(cleared?.features).toHaveLength(0);
  });
});
