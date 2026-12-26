import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes as RouterRoutes } from "react-router-dom";
import { beforeEach, expect, it, vi } from "vitest";
import type { TrailWay } from "@/core/trailNetwork";

type ClickEvent = { lngLat: { lat: number; lng: number } };
const mapMock = vi.hoisted(() => ({
  click: null as null | ((event: ClickEvent) => void),
}));

vi.mock("mapbox-gl", () => {
  class FakeMap {
    private sources = new Map<string, { setData: (data: unknown) => void }>();
    private layers = new Set<string>();
    addControl() {}
    on(event: string, cb: (event?: unknown) => void) {
      if (event === "click") mapMock.click = cb as (e: ClickEvent) => void;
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
    getBounds() {
      return {
        getWest: () => 5.99,
        getEast: () => 6.01,
        getSouth: () => 44.99,
        getNorth: () => 45.01,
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
import { clearReferenceTrack, loadReferenceTrack } from "@/lib/trackStore";
import { deleteRoute, listRoutes } from "@/lib/routeStore";
import { clearPlannerDraft } from "@/lib/plannerDraftStore";

const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number, eastM = 0) => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});

const official: TrailWay = {
  id: "official-gr-1",
  kind: "official",
  name: "GR 51",
  points: [at(0), at(200)],
  access: "open",
  lowTraffic: false,
};

const quiet: TrailWay = {
  id: "osm-2",
  kind: "path",
  points: [at(200), at(200, 100), at(400)],
  access: "open",
  lowTraffic: true,
};

function clickMap(point: { lat: number; lon: number }) {
  act(() => {
    mapMock.click?.({ lngLat: { lat: point.lat, lng: point.lon } });
  });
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
  localStorage.clear();
  fetchTrailNetwork.mockReset();
  exportToGpx.mockReset();
  exportToGpx.mockResolvedValue(undefined);
  fetchElevations.mockReset();
  fetchElevations.mockResolvedValue([1000, 1030]);
  for (const route of await listRoutes()) await deleteRoute(route.id);
  await clearReferenceTrack();
  await clearPlannerDraft();
});

it("télécharge pour la navigation un parcours à portions à reconnaître, après confirmation", async () => {
  fetchTrailNetwork.mockResolvedValue([official, quiet]);
  renderPage();
  await screen.findByText("2 sentiers chargés");

  clickMap(at(20));
  clickMap(at(350));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(screen.getAllByText("Portions à reconnaître").length).toBeGreaterThan(0);

  // Le bouton historique reste bloqué tant que rien n'est reconnu.
  expect(
    (screen.getByRole("button", { name: /Faire ce parcours/ }) as HTMLButtonElement)
      .disabled
  ).toBe(true);

  const download = screen.getByRole("button", {
    name: "Télécharger le parcours",
  }) as HTMLButtonElement;
  expect(download.disabled).toBe(false);
  fireEvent.click(download);

  const alert = screen.getByRole("alert");
  expect(alert.textContent).toContain("1 portion à reconnaître");
  expect(alert.textContent).toContain("279 m");
  expect(await loadReferenceTrack()).toBeNull();

  fireEvent.click(
    screen.getByRole("button", { name: "Télécharger quand même" })
  );
  expect(await screen.findByText("Accueil navigation")).toBeTruthy();
  const track = await loadReferenceTrack();
  expect(track?.name).toBeTruthy();
  expect(track?.points.length).toBeGreaterThan(2);
  expect(track?.distance).toBeGreaterThan(0.3);
});

it("laisse télécharger un parcours dont une portion est en accès interdit", async () => {
  fetchTrailNetwork.mockResolvedValue([official, quiet]);
  renderPage();
  await screen.findByText("2 sentiers chargés");

  clickMap(at(20));
  clickMap(at(350));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /GR 51/ }));
  fireEvent.click(screen.getByRole("button", { name: "Accès interdit" }));
  expect(await screen.findByText("Non conforme")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: /Faire ce parcours/ }) as HTMLButtonElement)
      .disabled
  ).toBe(true);

  fireEvent.click(
    screen.getByRole("button", { name: "Télécharger le parcours" })
  );
  expect(screen.getByRole("alert").textContent).toContain("accès interdit");
  fireEvent.click(
    screen.getByRole("button", { name: "Télécharger quand même" })
  );
  expect(await screen.findByText("Accueil navigation")).toBeTruthy();
  const track = await loadReferenceTrack();
  expect(track?.points.length).toBeGreaterThan(2);
});

it("propose aussi le téléchargement depuis la bibliothèque pour un brouillon non reconnu", async () => {
  fetchTrailNetwork.mockResolvedValue([official, quiet]);
  renderPage();
  await screen.findByText("2 sentiers chargés");

  fireEvent.change(screen.getByLabelText("Nom du parcours"), {
    target: { value: "Tour du chemin" },
  });
  clickMap(at(20));
  clickMap(at(350));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Enregistrer/ }));
  await waitFor(async () => expect(await listRoutes()).toHaveLength(1));

  fireEvent.click(screen.getByRole("button", { name: /Bibliothèque/ }));
  expect(await screen.findByText("Tour du chemin")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Faire" }) as HTMLButtonElement).disabled
  ).toBe(true);

  const download = screen.getByRole("button", {
    name: "Télécharger",
  }) as HTMLButtonElement;
  expect(download.disabled).toBe(false);
  fireEvent.click(download);

  expect(screen.getByRole("alert").textContent).toContain(
    "1 portion à reconnaître"
  );
  fireEvent.click(
    screen.getByRole("button", { name: "Télécharger quand même" })
  );
  expect(await screen.findByText("Accueil navigation")).toBeTruthy();
  const track = await loadReferenceTrack();
  expect(track?.name).toBe("Tour du chemin");
  expect(track?.points.length).toBeGreaterThan(2);
});
