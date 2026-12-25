import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes as RouterRoutes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { TrailWay } from "@/core/trailNetwork";
import { FEEDBACK_SOURCE } from "@/hooks/plannerMapLayers";

type ClickEvent = { lngLat: { lat: number; lng: number }; point?: unknown };
type MapEvent = () => void;

const mapMock = vi.hoisted(() => ({
  click: null as null | ((event: ClickEvent) => void),
  moveEnd: null as null | MapEvent,
  view: { west: 5.9, east: 6.1, south: 44.9, north: 45.1 },
  queryResult: [] as Array<{ properties?: Record<string, unknown> }>,
  sourceData: new Map<string, unknown>(),
}));

vi.mock("mapbox-gl", () => {
  class FakeMap {
    private sources = new Map<string, { setData: (data: unknown) => void }>();
    private layers = new Map<string, { id: string }>();
    addControl() {}
    on(event: string, cb: (event?: unknown) => void) {
      if (event === "click") mapMock.click = cb as (e: ClickEvent) => void;
      if (event === "load") cb();
      if (event === "moveend") mapMock.moveEnd = cb as MapEvent;
      return this;
    }
    addSource(id: string) {
      this.sources.set(id, {
        setData: (data: unknown) => {
          mapMock.sourceData.set(id, data);
        },
      });
    }
    getSource(id: string) {
      return this.sources.get(id);
    }
    addLayer(layer: { id: string }) {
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
      return { layers: Array.from(this.layers.values()) };
    }
    setLayoutProperty() {}
    moveLayer() {}
    queryRenderedFeatures() {
      return mapMock.queryResult;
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
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number, eastM = 0) => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});

const line: TrailWay = {
  id: "ligne-1",
  kind: "official",
  name: "GR ligne",
  points: [at(0), at(100), at(200), at(300), at(400)],
  access: "open",
  lowTraffic: false,
};

const zoneB: TrailWay = {
  id: "zone-b",
  kind: "official",
  name: "GR zone B",
  points: [
    { lat: 45.3, lon: 6.5 },
    { lat: 45.31, lon: 6.5 },
  ],
  access: "open",
  lowTraffic: false,
};

const brancheA: TrailWay = {
  id: "branche-a",
  kind: "official",
  name: "Branche A",
  points: [at(0), at(100, 100)],
  access: "open",
  lowTraffic: false,
};

const brancheB: TrailWay = {
  id: "branche-b",
  kind: "official",
  name: "Branche B",
  points: [at(0), at(100, -100)],
  access: "open",
  lowTraffic: false,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function clickMap(point: { lat: number; lon: number }) {
  act(() => {
    mapMock.click?.({
      lngLat: { lat: point.lat, lng: point.lon },
      point: { x: 100, y: 100 },
    });
  });
}

function feedbackFeatures(): Array<{ properties?: Record<string, unknown> }> {
  const data = mapMock.sourceData.get(FEEDBACK_SOURCE) as
    | { features?: Array<{ properties?: Record<string, unknown> }> }
    | undefined;
  return data?.features ?? [];
}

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
  mapMock.view = { west: 5.9, east: 6.1, south: 44.9, north: 45.1 };
  mapMock.queryResult = [];
  mapMock.sourceData.clear();
  fetchTrailNetwork.mockReset();
  exportToGpx.mockReset();
  exportToGpx.mockResolvedValue(undefined);
  fetchElevations.mockReset();
  fetchElevations.mockResolvedValue([1000, 1030]);
  await clearPlannerDraft();
});

it("met un clic en attente pendant le chargement puis le pose dès que le réseau est prêt", async () => {
  const load = deferred<TrailWay[]>();
  fetchTrailNetwork.mockReturnValue(load.promise);
  renderPage();
  await waitFor(() => expect(fetchTrailNetwork).toHaveBeenCalledTimes(1));

  clickMap(at(20));
  await waitFor(() => expect(feedbackFeatures()[0]?.properties?.kind).toBe("pending"));
  expect(screen.queryByRole("button", { name: "Point 1 : Départ" })).toBeNull();

  await act(async () => {
    load.resolve([line]);
    await load.promise;
  });
  expect(
    await screen.findByRole("button", { name: "Point 1 : Départ" })
  ).toBeTruthy();
  expect(screen.getByText("1 sentier chargé")).toBeTruthy();
  await waitFor(() => expect(feedbackFeatures()).toHaveLength(0));
});

it("laisse ajouter un point dans la zone déjà chargée pendant un rafraîchissement", async () => {
  fetchTrailNetwork.mockResolvedValueOnce([line]);
  renderPage();
  await screen.findByText("1 sentier chargé");

  const refresh = deferred<TrailWay[]>();
  fetchTrailNetwork.mockReturnValueOnce(refresh.promise);
  mapMock.view = { west: 6.4, east: 6.6, south: 45.2, north: 45.4 };
  act(() => {
    mapMock.moveEnd?.();
  });
  await screen.findByText("Chargement des sentiers…");
  expect(fetchTrailNetwork).toHaveBeenCalledTimes(2);

  clickMap(at(20));
  expect(
    await screen.findByRole("button", { name: "Point 1 : Départ" })
  ).toBeTruthy();
  expect(feedbackFeatures()).toHaveLength(0);

  await act(async () => {
    refresh.resolve([zoneB]);
    await refresh.promise;
  });
  await waitFor(() =>
    expect(screen.queryByText("Chargement des sentiers…")).toBeNull()
  );
  expect(screen.getByRole("button", { name: "Point 1 : Départ" })).toBeTruthy();
});

it("affiche un marqueur et un message quand le clic est hors réseau", async () => {
  fetchTrailNetwork.mockResolvedValue([line]);
  renderPage();
  await screen.findByText("1 sentier chargé");

  clickMap(at(150, 400));
  expect(
    await screen.findByText(/Aucun sentier praticable à moins de 150 m/)
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Point 1 : Départ" })).toBeNull();
  await waitFor(() => {
    const features = feedbackFeatures();
    expect(features).toHaveLength(1);
    expect(features[0]?.properties?.kind).toBe("error");
  });
});

it("propose de rebrousser chemin dans une impasse puis permet de continuer", async () => {
  fetchTrailNetwork.mockResolvedValue([brancheA, brancheB]);
  renderPage();
  await screen.findByText("2 sentiers chargés");

  clickMap(at(2));
  clickMap(at(80, 80));
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();

  clickMap(at(80, -80));
  await screen.findByRole("button", { name: "Rebrousser chemin" });
  expect(screen.getByRole("button", { name: "Point 2 : Arrivée" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Point 3/ })).toBeNull();
  expect(screen.getByText("Portions du parcours (1)")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Choisir un autre point" }));
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "Rebrousser chemin" })).toBeNull()
  );
  expect(screen.queryByRole("button", { name: /Point 3/ })).toBeNull();

  clickMap(at(80, -80));
  fireEvent.click(await screen.findByRole("button", { name: "Rebrousser chemin" }));
  expect(await screen.findByText("Portions du parcours (3)")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Point 3 : Arrivée" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Rebrousser chemin" })).toBeNull();

  clickMap(at(95, -95));
  expect(await screen.findByText("Portions du parcours (4)")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Point 4 : Arrivée" })).toBeTruthy();
});

it("sélectionne un point d'étape en le touchant sur la carte au lieu d'ajouter un point", async () => {
  fetchTrailNetwork.mockResolvedValue([line]);
  renderPage();
  await screen.findByText("1 sentier chargé");

  clickMap(at(20));
  clickMap(at(120));
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();

  mapMock.queryResult = [{ properties: { index: 0 } }];
  clickMap(at(200));
  const point1 = await screen.findByRole("button", { name: "Point 1 : Départ" });
  await waitFor(() => expect(point1.getAttribute("aria-pressed")).toBe("true"));
  expect(screen.getByText("Portions du parcours (1)")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Point 3/ })).toBeNull();
  expect(screen.getByRole("button", { name: "Supprimer le point 1" })).toBeTruthy();
});
