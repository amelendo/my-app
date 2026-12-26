import { fireEvent, render, screen, waitFor } from "@testing-library/react";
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
    setLayoutProperty() {}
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

const M_LAT = 111195;
const at = (northM: number) => ({ lat: 45 + northM / M_LAT, lon: 6 });

const partOne: TrailWay = {
  id: "official-iti-7-0",
  kind: "official",
  name: "Boucle du Sémaphore",
  points: [at(0), at(100), at(200)],
  access: "open",
  lowTraffic: false,
};
const partTwo: TrailWay = {
  id: "official-iti-7-1",
  kind: "official",
  name: "Boucle du Sémaphore",
  points: [at(200), at(300), at(400)],
  access: "open",
  lowTraffic: false,
};
const osmPath: TrailWay = {
  id: "osm-9",
  kind: "path",
  name: "Sentier OSM",
  points: [at(0), at(400)],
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

beforeEach(async () => {
  mapMock.sources.clear();
  mapMock.layers.clear();
  mapMock.sourceData.clear();
  localStorage.clear();
  fetchTrailNetwork.mockReset();
  fetchTrailNetwork.mockResolvedValue([partOne, partTwo, osmPath]);
  exportToGpx.mockReset();
  fetchElevations.mockReset();
  fetchElevations.mockResolvedValue([1000, 1030]);
  await clearPlannerDraft();
});

it("propose les itinéraires officiels de la zone et charge celui choisi comme parcours modifiable", async () => {
  renderPage();
  await screen.findByText("3 sentiers chargés");

  expect(await screen.findByText("Parcours connus")).toBeTruthy();
  expect(screen.getByText("Boucle du Sémaphore")).toBeTruthy();
  expect(screen.getByText("0,4 km de sentier balisé")).toBeTruthy();
  expect(screen.queryByText("Sentier OSM")).toBeNull();

  const load = screen.getByRole("button", { name: "Charger ce parcours" });
  fireEvent.click(load);

  expect(
    (screen.getByLabelText("Nom du parcours") as HTMLInputElement).value
  ).toBe("Boucle du Sémaphore");
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(screen.getAllByText("Boucle du Sémaphore").length).toBeGreaterThanOrEqual(
    2
  );
  expect(screen.getByText("0,4 km")).toBeTruthy();
  expect(screen.getByText("Prêt à proposer")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Inverser le sens" }) as HTMLButtonElement)
      .disabled
  ).toBe(false);
  await waitFor(() =>
    expect(mapMock.sourceData.has("tn-planner-route")).toBe(true)
  );
});

it("explique comment faire apparaître les parcours connus quand aucun itinéraire officiel n'est chargé", async () => {
  fetchTrailNetwork.mockResolvedValue([osmPath]);
  renderPage();
  await screen.findByText("1 sentier chargé");
  expect(await screen.findByText("Parcours connus")).toBeTruthy();
  expect(
    screen.getByText(/Aucun itinéraire officiel nommé autour de la zone/)
  ).toBeTruthy();
});
