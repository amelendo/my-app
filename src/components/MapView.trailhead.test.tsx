import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { installFakeGps, METER } from "@/test/fakeGps";

vi.mock("mapbox-gl", () => {
  class FakeMap {
    addControl() {}
    on() {}
    getSource() {}
    getZoom() {
      return 13;
    }
    easeTo() {}
    fitBounds() {}
    resize() {}
    remove() {}
  }
  class Marker {
    constructor(private el: HTMLElement) {}
    getElement() {
      return this.el;
    }
    setLngLat() {
      return this;
    }
    addTo() {
      return this;
    }
  }
  class LngLatBounds {
    extend() {}
  }
  return {
    default: {
      Map: FakeMap,
      Marker,
      LngLatBounds,
      NavigationControl: class {},
    },
  };
});
vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}));
vi.mock("@/components/ElevationProfile", () => ({ default: () => null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ session: null }) }));

const nativeMock = vi.hoisted(() => ({
  active: false,
  openDirections: vi.fn(),
}));
const openMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/nativePlugin", () => ({
  isNativeApp: () => nativeMock.active,
  trailNative: () => {
    if (!nativeMock.active) return null;
    const base: Record<string, unknown> = {
      openDirections: nativeMock.openDirections,
      addListener: async () => ({ remove: async () => {} }),
      getEmergencyState: async () => ({
        fallEnabled: false,
        smsPermission: "granted",
        alert: null,
      }),
      getStatus: async () => ({
        location: "precise",
        locationEnabled: true,
        notifications: "granted",
        batteryUnrestricted: true,
      }),
    };
    return new Proxy(base, {
      get: (target, prop: string) =>
        prop in target ? target[prop] : async () => undefined,
    });
  },
}));

import MapView from "@/components/MapView";
import { TRAILHEAD_TRIP_KEY, saveTrailheadTrip } from "@/lib/trailheadTrip";

const track = [
  { lat: 43, lon: 5.9, cumDist: 0 },
  ...Array.from({ length: 49 }, (_, i) => ({
    lat: 43 + (i + 1) * 10 * METER,
    lon: 5.9,
    cumDist: (i + 1) / 100,
  })),
];
const START_URL =
  "https://www.google.com/maps/dir/?api=1&destination=43.000000,5.900000";

let gps: ReturnType<typeof installFakeGps>;
let hidden = false;

const setHidden = (value: boolean) => {
  hidden = value;
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
};

beforeEach(() => {
  gps = installFakeGps();
  nativeMock.active = false;
  nativeMock.openDirections.mockReset();
  nativeMock.openDirections.mockResolvedValue(undefined);
  localStorage.clear();
  hidden = false;
  Object.defineProperty(document, "hidden", {
    configurable: true,
    get: () => hidden,
  });
  openMock.mockReset();
  openMock.mockReturnValue({});
  vi.stubGlobal("open", openMock);
});

afterEach(() => {
  delete (document as unknown as Record<string, unknown>).hidden;
  vi.unstubAllGlobals();
});

it("ouvre Google Maps vers le départ puis propose de démarrer la trace au retour", async () => {
  render(<MapView track={track} trackName="Faron" />);
  act(() => gps.emit(43 + 12 * METER, 5.9));

  const go = await screen.findByRole("button", { name: /Aller au départ/ });
  expect(go.textContent).toContain("12 m");

  fireEvent.click(go);
  expect(openMock).toHaveBeenCalledWith(START_URL, "_blank");
  expect(screen.queryByText("Vous êtes au départ")).toBeNull();

  setHidden(true);
  setHidden(false);
  expect(await screen.findByText("Vous êtes au départ")).toBeTruthy();

  fireEvent.click(
    screen.getByRole("button", { name: /Démarrer la trace/ })
  );
  expect(await screen.findByText("Stop")).toBeTruthy();
  expect(localStorage.getItem(TRAILHEAD_TRIP_KEY)).toBeNull();
});

it("affiche la distance restante quand on revient loin du départ", async () => {
  render(<MapView track={track} trackName="Faron" />);
  act(() => gps.emit(43 - 500 * METER, 5.9));

  fireEvent.click(
    await screen.findByRole("button", { name: /Aller au départ/ })
  );
  setHidden(true);
  setHidden(false);

  expect(await screen.findByText("De retour vers la trace ?")).toBeTruthy();
  expect(screen.getByText(/Départ à 500 m/)).toBeTruthy();
  expect(screen.queryByText("Vous êtes au départ")).toBeNull();
});

it("restaure l'aller vers le départ après un redémarrage de l'application", async () => {
  saveTrailheadTrip({ lat: 43, lon: 5.9, atMs: Date.now() });
  render(<MapView track={track} trackName="Faron" />);

  expect(await screen.findByText("De retour vers la trace ?")).toBeTruthy();
  act(() => gps.emit(43, 5.9));
  expect(await screen.findByText("Vous êtes au départ")).toBeTruthy();
});

it("ignore un aller enregistré pour le départ d'une autre trace", async () => {
  saveTrailheadTrip({ lat: 44, lon: 6, atMs: Date.now() });
  render(<MapView track={track} trackName="Faron" />);

  await screen.findByRole("button", { name: /Aller au départ/ });
  expect(screen.queryByText("De retour vers la trace ?")).toBeNull();
  expect(screen.queryByText("Vous êtes au départ")).toBeNull();
});

it("permet de remettre le départ à plus tard", async () => {
  saveTrailheadTrip({ lat: 43, lon: 5.9, atMs: Date.now() });
  render(<MapView track={track} trackName="Faron" />);

  expect(await screen.findByText("De retour vers la trace ?")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Plus tard" }));
  expect(screen.queryByText("De retour vers la trace ?")).toBeNull();
  expect(localStorage.getItem(TRAILHEAD_TRIP_KEY)).toBeNull();
});

it("ne propose pas d'aller au départ en sortie libre", () => {
  render(<MapView track={[]} trackName="Sortie libre" />);
  expect(
    screen.queryByRole("button", { name: /Aller au départ/ })
  ).toBeNull();
});

it("passe par le greffon natif sur Android pour ouvrir Google Maps", async () => {
  nativeMock.active = true;
  render(<MapView track={track} trackName="Faron" />);

  fireEvent.click(
    await screen.findByRole("button", { name: /Aller au départ/ })
  );
  await waitFor(() =>
    expect(nativeMock.openDirections).toHaveBeenCalledWith({
      lat: 43,
      lon: 5.9,
    })
  );
  expect(openMock).not.toHaveBeenCalled();
});
