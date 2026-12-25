import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes as RouterRoutes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { TrailWay } from "@/core/trailNetwork";

interface SourceSpec {
  type?: string;
  tiles?: string[];
  data?: unknown;
  setData?: (data: unknown) => void;
}
interface LayerSpec {
  id: string;
  type?: string;
  source?: string;
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
}

const mapMock = vi.hoisted(() => ({
  click: null as null | ((event: unknown) => void),
  view: { west: 5.9, east: 6.1, south: 44.9, north: 45.1 },
  sources: new Map<string, SourceSpec>(),
  layers: new Map<string, LayerSpec>(),
  sourceData: new Map<string, unknown>(),
  visibility: new Map<string, unknown>(),
}));

vi.mock("mapbox-gl", () => {
  class FakeMap {
    addControl() {}
    on(event: string, cb: (event?: unknown) => void) {
      if (event === "click") mapMock.click = cb;
      if (event === "load") cb();
      return this;
    }
    addSource(id: string, spec: SourceSpec) {
      mapMock.sources.set(id, {
        ...spec,
        setData: (data: unknown) => {
          const source = mapMock.sources.get(id);
          if (source) source.data = data;
          mapMock.sourceData.set(id, data);
        },
      });
    }
    getSource(id: string) {
      return mapMock.sources.get(id);
    }
    addLayer(layer: LayerSpec) {
      mapMock.layers.set(layer.id, layer);
    }
    getLayer(id: string) {
      return mapMock.layers.get(id);
    }
    removeLayer(id: string) {
      mapMock.layers.delete(id);
    }
    removeSource(id: string) {
      mapMock.sources.delete(id);
    }
    getStyle() {
      return { layers: Array.from(mapMock.layers.values()) };
    }
    setLayoutProperty(id: string, prop: string, value: unknown) {
      if (prop === "visibility") mapMock.visibility.set(id, value);
    }
    moveLayer() {}
    queryRenderedFeatures() {
      return [];
    }
    getBounds() {
      return {
        getWest: () => mapMock.view.west,
        getEast: () => mapMock.view.east,
        getSouth: () => mapMock.view.south,
        getNorth: () => mapMock.view.north,
      };
    }
    getCenter() {
      return { lat: 45, lng: 6 };
    }
    getZoom() {
      return 15;
    }
    fitBounds() {}
    flyTo() {}
    easeTo() {}
    resize() {}
    remove() {}
  }
  class LngLatBounds {
    extend() {
      return this;
    }
  }
  return {
    default: {
      Map: FakeMap,
      NavigationControl: class {},
      LngLatBounds,
    },
  };
});
vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}));

const fetchTrailNetwork = vi.hoisted(() => vi.fn());
vi.mock("@/lib/trailNetworkData", () => ({ fetchTrailNetwork }));
const exportToGpx = vi.hoisted(() => vi.fn());
vi.mock("@/utils/exportGpx", () => ({ exportToGpx }));
const fetchElevations = vi.hoisted(() => vi.fn());
vi.mock("@/lib/elevationApi", () => ({ fetchElevations }));

import RoutesPage from "@/pages/Routes";
import { clearPlannerDraft } from "@/lib/plannerDraftStore";

const PREFS_KEY = "trail-navigator.mapPrefs.v1";

const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number) => ({
  lat: 45 + northM / M_LAT,
  lon: 6,
});

const line: TrailWay = {
  id: "ligne-1",
  kind: "official",
  name: "GR ligne",
  points: [at(0), at(100), at(200), at(300)],
  access: "open",
  lowTraffic: false,
};

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/routes"]}>
      <RouterRoutes>
        <Route path="/routes" element={<RoutesPage />} />
      </RouterRoutes>
    </MemoryRouter>
  );
}

function basemapTiles(): string | undefined {
  return mapMock.sources.get("tn-basemap")?.tiles?.[0];
}

beforeEach(async () => {
  mapMock.click = null;
  mapMock.view = { west: 5.9, east: 6.1, south: 44.9, north: 45.1 };
  mapMock.sources.clear();
  mapMock.layers.clear();
  mapMock.sourceData.clear();
  mapMock.visibility.clear();
  localStorage.clear();
  fetchTrailNetwork.mockReset();
  fetchTrailNetwork.mockResolvedValue([line]);
  exportToGpx.mockReset();
  fetchElevations.mockReset();
  fetchElevations.mockResolvedValue([1000, 1030]);
  await clearPlannerDraft();
});

it("permet de choisir le fond de carte dans l'atelier, l'applique et le mémorise", async () => {
  renderPage();
  await screen.findByText("1 sentier chargé");
  expect(basemapTiles()).toContain("PLANIGNV2");

  const toggle = screen.getByRole("button", {
    name: "Fond de carte : Plan IGN v2 (topo France)",
  });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  act(() => {
    fireEvent.click(toggle);
  });
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(
    screen.getByRole("dialog", { name: "Choix du fond de carte" })
  ).toBeTruthy();
  // Le planificateur affiche son propre réseau : la case GR/PR n'a pas de sens ici.
  expect(screen.queryByRole("checkbox", { name: /GR\/PR/ })).toBeNull();
  expect(screen.getByRole("checkbox", { name: /Courbes/ })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "OSM" }));
  await waitFor(() => expect(basemapTiles()).toContain("tile.openstreetmap.org"));
  expect(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}")).toMatchObject({
    basemap: "osm",
  });
  expect(
    screen.getByRole("button", {
      name: "Fond de carte : OpenStreetMap (standard)",
    })
  ).toBeTruthy();
  expect(screen.getByRole("button", { name: "OSM" }).getAttribute("aria-pressed")).toBe(
    "true"
  );

  fireEvent.click(screen.getByRole("checkbox", { name: /Courbes/ }));
  await waitFor(() =>
    expect(mapMock.visibility.get("tn-contours-layer")).toBe("visible")
  );
  expect(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}")).toMatchObject({
    basemap: "osm",
    contours: true,
  });

  fireEvent.click(screen.getByRole("button", { name: "Mapbox" }));
  await waitFor(() => expect(basemapTiles()).toBeUndefined());
  expect(JSON.parse(localStorage.getItem(PREFS_KEY) ?? "{}")).toMatchObject({
    basemap: "mapbox",
  });

  fireEvent.click(
    screen.getByRole("button", { name: "Fermer le choix du fond de carte" })
  );
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("relit le fond mémorisé au chargement de l'atelier", async () => {
  localStorage.setItem(
    PREFS_KEY,
    JSON.stringify({ basemap: "opentopomap", contours: false, hiking: true })
  );
  renderPage();
  await screen.findByText("1 sentier chargé");
  expect(basemapTiles()).toContain("tile.opentopomap.org");
  expect(
    screen.getByRole("button", {
      name: "Fond de carte : OpenTopoMap (courbes, sentiers)",
    })
  ).toBeTruthy();
});
