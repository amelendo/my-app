import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { installFakeGps, METER } from "@/test/fakeGps";

const calls = vi.hoisted(() => ({ markers: [] as [number, number][], fit: 0, ease: 0 }));
vi.mock("mapbox-gl", () => {
  class FakeMap {
    addControl() {}
    on() {}
    getSource() {}
    getZoom() { return 13; }
    easeTo() { calls.ease++; }
    fitBounds() { calls.fit++; }
    resize() {}
    remove() {}
  }
  class Marker {
    constructor(private el: HTMLElement) {}
    getElement() { return this.el; }
    setLngLat(p: [number, number]) { calls.markers.push(p); return this; }
    addTo() { return this; }
  }
  class LngLatBounds { extend() {} }
  return { default: { Map: FakeMap, Marker, LngLatBounds, NavigationControl: class {} } };
});
vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}));
vi.mock("@/components/ElevationProfile", () => ({ default: () => null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ session: null }) }));

import MapView from "@/components/MapView";

const track = Array.from({ length: 50 }, (_, i) => ({
  lat: 43 + i * 10 * METER, lon: 5.9, cumDist: i / 100,
}));
let gps: ReturnType<typeof installFakeGps>;

beforeEach(() => {
  gps = installFakeGps();
  calls.markers = [];
  calls.fit = calls.ease = 0;
  render(<MapView track={track} trackName="Faron" />);
});

it("montre la position et l'éloignement avant même le départ", () => {
  expect(screen.getByRole("status").textContent).toContain("Recherche");
  act(() => gps.emit(43 - 12_400 * METER, 5.9));
  expect(calls.markers).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toBe("Vous êtes à 12,4 km de la trace");
  expect(calls.fit).toBe(1); // carte cadrée sur la position et la trace
  act(() => gps.emit(43 - 12_300 * METER, 5.9));
  expect(calls.fit).toBe(1); // puis laissée à l'utilisateur
});

it("montre une position imprécise en annonçant sa marge", () => {
  act(() => gps.emit(43 - 12_400 * METER, 5.9, { accuracy: 80 }));
  expect(calls.markers).toHaveLength(1);
  expect(screen.getByRole("status").textContent).toContain("(à 80 m près)");
});

it("affiche aussi une position imprécise en course, avec l'écart sur la carte", () => {
  fireEvent.click(screen.getByText("Start"));
  fireEvent.click(screen.getByText("Carte"));
  expect(screen.getByText("Recherche de votre position…")).toBeTruthy();
  act(() => gps.emit(43 - 12_400 * METER, 5.9, { accuracy: 80 }));
  expect(calls.markers).toHaveLength(1);
  expect(screen.getByText("⚠ Hors trace (12,4 km)")).toBeTruthy();
});

it("ne signale pas un écart plus petit que la marge d'erreur", () => {
  act(() => gps.emit(43, 5.9 + 100 * METER, { accuracy: 200 }));
  expect(screen.getByRole("status").textContent).toBe("Position trouvée (à 200 m près)");
});
