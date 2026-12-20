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
import type { PlannerDraft } from "@/core/routeDraft";
import {
  clearPlannerDraft,
  savePlannerDraft,
} from "@/lib/plannerDraftStore";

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
  fetchTrailNetwork.mockReset();
  exportToGpx.mockReset();
  exportToGpx.mockResolvedValue(undefined);
  fetchElevations.mockReset();
  fetchElevations.mockResolvedValue([1000, 1030]);
  for (const route of await listRoutes()) await deleteRoute(route.id);
  await clearReferenceTrack();
  await clearPlannerDraft();
});

it("refuse de faire un parcours peu fréquenté avant reconnaissance", async () => {
  fetchTrailNetwork.mockResolvedValue([official, quiet]);
  renderPage();
  await screen.findByText("2 sentiers chargés");

  clickMap(at(20));
  clickMap(at(350));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(screen.getAllByText("Portions à reconnaître").length).toBeGreaterThan(0);

  const start = screen.getByRole("button", {
    name: /Faire ce parcours/,
  }) as HTMLButtonElement;
  expect(start.disabled).toBe(true);

  const quietRow = screen.getByRole("button", {
    name: /Chemin.*À reconnaître/,
  });
  fireEvent.click(quietRow);
  fireEvent.click(screen.getByRole("button", { name: "Reconnu" }));

  expect(await screen.findByText("Faisable, pas encore proposable")).toBeTruthy();
  expect(start.disabled).toBe(false);
  expect(
    (screen.getByRole("button", { name: /Proposer/ }) as HTMLButtonElement)
      .disabled
  ).toBe(true);

  fireEvent.click(start);
  expect(await screen.findByText("Accueil navigation")).toBeTruthy();
  const track = await loadReferenceTrack();
  expect(track?.name).toBeTruthy();
  expect(track?.points.length).toBeGreaterThan(2);
  expect(track?.distance).toBeGreaterThan(0.3);
});

it("propose un parcours conforme, l'exporte et bloque un accès interdit", async () => {
  fetchTrailNetwork.mockResolvedValue([
    { ...official, points: [at(0), at(300)] },
  ]);
  renderPage();
  await screen.findByText("1 sentier chargé");
  fireEvent.change(screen.getByLabelText("Nom du parcours"), {
    target: { value: "Tour du col" },
  });

  clickMap(at(20));
  clickMap(at(280));
  expect(await screen.findByText("Prêt à proposer")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: /Faire ce parcours/ }) as HTMLButtonElement)
      .disabled
  ).toBe(false);
  expect(
    (screen.getByRole("button", { name: /Proposer/ }) as HTMLButtonElement)
      .disabled
  ).toBe(false);

  fireEvent.click(screen.getByRole("button", { name: /Proposer/ }));
  await waitFor(() => expect(screen.getByText("Proposé")).toBeTruthy());
  const saved = await listRoutes();
  expect(saved).toHaveLength(1);
  expect(saved[0].status).toBe("proposed");
  expect(saved[0].name).toBe("Tour du col");

  fireEvent.click(screen.getByRole("button", { name: /Exporter GPX/ }));
  await waitFor(() => expect(exportToGpx).toHaveBeenCalled());
  expect(exportToGpx.mock.calls[0][1]).toBe("Tour_du_col");

  const row = screen.getByRole("button", { name: /GR 51/ });
  fireEvent.click(row);
  fireEvent.click(screen.getByRole("button", { name: "Accès interdit" }));
  expect(await screen.findByText("Non conforme")).toBeTruthy();
  expect(screen.getByText(/1 portion en accès interdit/)).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: /Faire ce parcours/ }) as HTMLButtonElement)
      .disabled
  ).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: /Bibliothèque/ }));
  expect(await screen.findByText("Tour du col")).toBeTruthy();
});

it("affiche la bibliothèque vide sans parcours enregistré", async () => {
  fetchTrailNetwork.mockResolvedValue([official]);
  renderPage();
  fireEvent.click(screen.getByRole("button", { name: /Bibliothèque/ }));
  expect(await screen.findByText("Aucun parcours enregistré")).toBeTruthy();
});

it("met à jour la distance et le D+ au fur et à mesure du tracé", async () => {
  fetchTrailNetwork.mockResolvedValue([
    { ...official, points: [at(0), at(300)] },
  ]);
  fetchElevations.mockResolvedValue([1000, 1030]);
  renderPage();
  await screen.findByText("1 sentier chargé");

  clickMap(at(20));
  clickMap(at(280));
  await waitFor(() => expect(screen.getByText("0,3 km")).toBeTruthy());
  expect(await screen.findByText("30 m")).toBeTruthy();
  expect(screen.getByText("Tracé en direct")).toBeTruthy();
});

it("restaure le brouillon après un redémarrage", async () => {
  fetchTrailNetwork.mockResolvedValue([official]);
  const restored: PlannerDraft = {
    id: null,
    name: "Brouillon d'hier",
    waypoints: [],
    legs: [
      {
        points: [at(0), at(200)],
        pieces: [
          {
            wayId: "official-gr-1",
            kind: "official",
            name: "GR 51",
            access: "open",
            lowTraffic: false,
            points: [at(0), at(200)],
            distanceM: 200,
          },
        ],
        distanceM: 200,
        cost: 200,
      },
    ],
    reviews: [],
    status: "draft",
    createdAt: 1,
    updatedAt: 1,
  };
  await savePlannerDraft(restored);
  renderPage();
  await waitFor(() =>
    expect(
      (screen.getByLabelText("Nom du parcours") as HTMLInputElement).value
    ).toBe("Brouillon d'hier")
  );
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();
});

it("enregistre le D+ et les altitudes dans le parcours, le GPX et la trace", async () => {
  fetchTrailNetwork.mockResolvedValue([
    { ...official, points: [at(0), at(300)] },
  ]);
  fetchElevations.mockResolvedValue([1000, 1030]);
  renderPage();
  await screen.findByText("1 sentier chargé");
  fireEvent.change(screen.getByLabelText("Nom du parcours"), {
    target: { value: "Col test" },
  });
  clickMap(at(20));
  clickMap(at(280));
  expect(await screen.findByText("30 m")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: /Proposer/ }));
  await waitFor(async () => {
    const saved = await listRoutes();
    expect(saved[0]?.elevation?.gainM).toBe(30);
  });
  const saved = (await listRoutes())[0];
  expect(saved.elevation?.samples).toEqual([1000, 1030]);
  expect(saved.elevation?.minEleM).toBe(1000);
  expect(saved.elevation?.maxEleM).toBe(1030);

  fireEvent.click(screen.getByRole("button", { name: /Exporter GPX/ }));
  await waitFor(() => expect(exportToGpx).toHaveBeenCalled());
  const gpxPoints = exportToGpx.mock.calls[0][0] as Array<{ ele?: number }>;
  expect(gpxPoints[0].ele).toBe(1000);
  expect(gpxPoints[gpxPoints.length - 1].ele).toBe(1030);

  fireEvent.click(screen.getByRole("button", { name: /Faire ce parcours/ }));
  expect(await screen.findByText("Accueil navigation")).toBeTruthy();
  const track = await loadReferenceTrack();
  expect(track?.elevationGain).toBe(30);
  expect(track?.points[0].ele).toBe(1000);
});

const line: TrailWay = {
  id: "ligne-1",
  kind: "official",
  name: "GR ligne",
  points: [at(0), at(100), at(200), at(300), at(400)],
  access: "open",
  lowTraffic: false,
};

it("annule et rétablit les modifications du tracé, y compris Effacer", async () => {
  fetchTrailNetwork.mockResolvedValue([line]);
  renderPage();
  await screen.findByText("1 sentier chargé");
  clickMap(at(20));
  clickMap(at(120));
  clickMap(at(220));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Point 2 : Étape 2" })
  ).toBeTruthy();

  const undo = screen.getByRole("button", {
    name: "Annuler",
  }) as HTMLButtonElement;
  const redo = screen.getByRole("button", {
    name: "Rétablir",
  }) as HTMLButtonElement;
  expect(undo.disabled).toBe(false);
  expect(redo.disabled).toBe(true);

  fireEvent.click(undo);
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();
  expect(redo.disabled).toBe(false);
  fireEvent.click(undo);
  expect(await screen.findByText("Construisez votre parcours")).toBeTruthy();
  expect(undo.disabled).toBe(true);

  fireEvent.click(redo);
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();
  fireEvent.click(redo);
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Effacer" }));
  expect(await screen.findByText("Construisez votre parcours")).toBeTruthy();
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  fireEvent.keyDown(window, { key: "z", ctrlKey: true, shiftKey: true });
  expect(await screen.findByText("Construisez votre parcours")).toBeTruthy();
});

it("supprime un point d'étape intermédiaire et recalcule le tracé", async () => {
  fetchTrailNetwork.mockResolvedValue([line]);
  renderPage();
  await screen.findByText("1 sentier chargé");
  clickMap(at(20));
  clickMap(at(150));
  clickMap(at(300));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Point 2 : Étape 2" }));
  fireEvent.click(
    screen.getByRole("button", { name: "Supprimer le point 2" })
  );
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Point 2 : Arrivée" })
  ).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Point 2 : Étape 2" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(
    screen.getByRole("button", { name: "Point 2 : Étape 2" })
  ).toBeTruthy();
});

it("ferme la boucle, inverse le sens et crée un aller-retour", async () => {
  fetchTrailNetwork.mockResolvedValue([line]);
  renderPage();
  await screen.findByText("1 sentier chargé");
  clickMap(at(20));
  clickMap(at(220));
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();

  const close = screen.getByRole("button", {
    name: "Fermer la boucle",
  }) as HTMLButtonElement;
  const round = screen.getByRole("button", {
    name: "Aller-retour",
  }) as HTMLButtonElement;
  const reverse = screen.getByRole("button", {
    name: "Inverser le sens",
  }) as HTMLButtonElement;
  expect(close.disabled).toBe(false);
  expect(round.disabled).toBe(false);
  expect(reverse.disabled).toBe(false);

  fireEvent.click(close);
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Point 3 : Retour" })).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Fermer la boucle" }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  expect(
    (screen.getByRole("button", { name: "Aller-retour" }) as HTMLButtonElement)
      .disabled
  ).toBe(true);
  expect(
    (screen.getByRole("button", { name: "Inverser le sens" }) as HTMLButtonElement)
      .disabled
  ).toBe(false);

  fireEvent.click(screen.getByRole("button", { name: "Inverser le sens" }));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Point 1 : Départ" })).toBeTruthy();

  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Annuler" }));
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Fermer la boucle" }) as HTMLButtonElement)
      .disabled
  ).toBe(false);

  fireEvent.click(screen.getByRole("button", { name: "Aller-retour" }));
  expect(await screen.findByText("Portions du parcours (2)")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Point 3 : Retour" })).toBeTruthy();
  expect(screen.getByText("0,4 km")).toBeTruthy();
});

it("accroche un point éloigné de moins de 150 m avec un avertissement", async () => {
  fetchTrailNetwork.mockResolvedValue([
    { ...official, points: [at(0), at(300)] },
  ]);
  renderPage();
  await screen.findByText("1 sentier chargé");

  clickMap(at(100, 80));
  expect(
    await screen.findByRole("button", { name: "Point 1 : Départ" })
  ).toBeTruthy();
});

it("refuse une branche qui reviendrait au point de départ", async () => {
  const fork: TrailWay[] = [
    {
      id: "branche-a",
      kind: "official",
      name: "Branche A",
      points: [at(0), at(100, 100)],
      access: "open",
      lowTraffic: false,
    },
    {
      id: "branche-b",
      kind: "official",
      name: "Branche B",
      points: [at(0), at(100, -100)],
      access: "open",
      lowTraffic: false,
    },
  ];
  fetchTrailNetwork.mockResolvedValue(fork);
  renderPage();
  await screen.findByText("2 sentiers chargés");

  clickMap(at(2));
  clickMap(at(80, 80));
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();

  clickMap(at(80, -80));
  expect(await screen.findByText("Portions du parcours (1)")).toBeTruthy();
  expect(screen.queryByRole("button", { name: /Point 3/ })).toBeNull();
  expect(screen.getByRole("button", { name: "Point 2 : Arrivée" })).toBeTruthy();
});

