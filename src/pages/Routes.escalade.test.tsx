import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes as RouterRoutes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { TrailWay } from "@/core/trailNetwork";

vi.mock("mapbox-gl", () => {
  class FakeMap {
    private sources = new Map<string, { setData: (data: unknown) => void }>();
    private layers = new Set<string>();
    addControl() {}
    on(event: string, cb: (event?: unknown) => void) {
      if (event === "load") cb();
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
    queryRenderedFeatures() {
      return [];
    }
    getBounds() {
      return {
        getWest: () => 5.9,
        getEast: () => 6.1,
        getSouth: () => 44.9,
        getNorth: () => 45.1,
      };
    }
    getCenter() {
      return { lat: 45, lng: 6 };
    }
    getZoom() {
      return 13;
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

const climbing: TrailWay = {
  id: "official-escalade-0",
  kind: "official",
  name: "Via ferrata du Coudon",
  points: [at(0), at(200)],
  access: "open",
  lowTraffic: false,
};
const climbing2: TrailWay = {
  id: "official-escalade2-0",
  kind: "official",
  name: "Site d'escalade du Coudon",
  points: [at(400), at(600)],
  access: "open",
  lowTraffic: false,
};
const sentier: TrailWay = {
  id: "official-boucle-0",
  kind: "official",
  name: "Boucle du Sémaphore",
  points: [at(0), at(100), at(200)],
  access: "open",
  lowTraffic: false,
};

beforeEach(async () => {
  localStorage.clear();
  fetchTrailNetwork.mockReset();
  fetchTrailNetwork.mockResolvedValue([climbing, climbing2, sentier]);
  exportToGpx.mockReset();
  fetchElevations.mockReset();
  fetchElevations.mockResolvedValue([1000, 1030]);
  await clearPlannerDraft();
});

it("ne propose pas les itinéraires d'escalade dans les parcours connus", async () => {
  render(
    <MemoryRouter initialEntries={["/routes"]}>
      <RouterRoutes>
        <Route path="/routes" element={<RoutesPage />} />
      </RouterRoutes>
    </MemoryRouter>
  );
  await screen.findByText("3 sentiers chargés");
  expect(await screen.findByText("Parcours connus")).toBeTruthy();
  expect(screen.getByText("Boucle du Sémaphore")).toBeTruthy();
  expect(screen.queryByText("Via ferrata du Coudon")).toBeNull();
  expect(screen.queryByText("Site d'escalade du Coudon")).toBeNull();
});
