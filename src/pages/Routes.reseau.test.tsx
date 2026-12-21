import { act, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes as RouterRoutes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { TrailWay } from "@/core/trailNetwork";

type MapEvent = () => void;
const mapMock = vi.hoisted(() => ({
  click: null as null | ((event: { lngLat: { lat: number; lng: number } }) => void),
  moveEnd: null as null | MapEvent,
  view: { west: 5.9, east: 6.0, south: 45.0, north: 45.1 },
}));

vi.mock("mapbox-gl", () => {
  class FakeMap {
    private sources = new Map<string, { setData: (data: unknown) => void }>();
    private layers = new Set<string>();
    addControl() {}
    on(event: string, cb: (event?: unknown) => void) {
      if (event === "click") {
        mapMock.click = cb as (e: {
          lngLat: { lat: number; lng: number };
        }) => void;
      }
      if (event === "load") cb();
      if (event === "moveend") mapMock.moveEnd = cb as MapEvent;
      return this;
    }
    addSource(id: string) {
      this.sources.set(id, { setData: () => {} });
    }
    getSource(id: string) {
      return this.sources.get(id);
    }
    addLayer(layer: { id: string }) {
      this.layers.add(layer.id);
    }
    getLayer(id: string) {
      return this.layers.has(id) ? { id } : undefined;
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

const TRAIL_A: TrailWay = {
  id: "trail-a",
  kind: "official",
  name: "Sentier de la zone A",
  points: [
    { lat: 45.02, lon: 5.95 },
    { lat: 45.021, lon: 5.95 },
  ],
  access: "open",
  lowTraffic: false,
};

const TRAILS_B: TrailWay[] = [
  {
    id: "trail-b1",
    kind: "path",
    name: "Sentier du Sémaphore",
    points: [
      { lat: 45.25, lon: 6.45 },
      { lat: 45.251, lon: 6.45 },
    ],
    access: "open",
    lowTraffic: false,
  },
  {
    id: "trail-b2",
    kind: "official",
    name: "GR de la zone B",
    points: [
      { lat: 45.26, lon: 6.45 },
      { lat: 45.261, lon: 6.45 },
    ],
    access: "open",
    lowTraffic: false,
  },
];

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/routes"]}>
      <RouterRoutes>
        <Route path="/routes" element={<RoutesPage />} />
        <Route path="/" element={<div>Accueil navigation</div>} />
      </RouterRoutes>
    </MemoryRouter>
  );
}

beforeEach(async () => {
  mapMock.click = null;
  mapMock.moveEnd = null;
  mapMock.view = { west: 5.9, east: 6.0, south: 45.0, north: 45.1 };
  fetchTrailNetwork.mockReset();
  fetchTrailNetwork.mockImplementation(
    async (bounds: { west: number; south: number }) =>
      bounds.south > 45.15 ? TRAILS_B : [TRAIL_A]
  );
  exportToGpx.mockReset();
  exportToGpx.mockResolvedValue(undefined);
  fetchElevations.mockReset();
  fetchElevations.mockResolvedValue([1000, 1030]);
  await clearPlannerDraft();
});

it("recharge le réseau quand la carte se déplace vers une zone non couverte", async () => {
  renderPage();
  await screen.findByText("1 sentier chargé");

  mapMock.view = { west: 6.4, east: 6.5, south: 45.2, north: 45.3 };
  act(() => {
    mapMock.moveEnd?.();
  });

  await screen.findByText("2 sentiers chargés");
  expect(fetchTrailNetwork).toHaveBeenCalledTimes(2);
  expect(fetchTrailNetwork.mock.calls[1][0]).toEqual({
    west: 6.4,
    east: 6.5,
    south: 45.2,
    north: 45.3,
  });

  act(() => {
    mapMock.click?.({ lngLat: { lat: 45.25, lng: 6.45 } });
  });
  expect(
    await screen.findByRole("button", { name: "Point 1 : Départ" })
  ).toBeTruthy();
});

it("ne recharge pas le réseau quand la vue reste couverte par la zone chargée", async () => {
  renderPage();
  await screen.findByText("1 sentier chargé");

  mapMock.view = { west: 5.92, east: 5.98, south: 45.02, north: 45.08 };
  act(() => {
    mapMock.moveEnd?.();
  });

  await waitFor(() => expect(fetchTrailNetwork).toHaveBeenCalledTimes(1));
  expect(screen.getByText("1 sentier chargé")).toBeTruthy();
});
