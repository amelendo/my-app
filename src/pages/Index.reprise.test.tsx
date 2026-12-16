import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { installFakeGps, METER } from "@/test/fakeGps";

vi.mock("mapbox-gl", () => {
  class FakeMap {
    addControl() {}
    on() {}
    getSource() {}
    easeTo() {}
    getZoom() { return 13; }
    fitBounds() {}
    resize() {}
    remove() {}
  }
  class Marker {
    constructor(private el: HTMLElement) {}
    getElement() { return this.el; }
    setLngLat() { return this; }
    addTo() { return this; }
  }
  return { default: { Map: FakeMap, Marker, NavigationControl: class {}, LngLatBounds: class { extend() {} } } };
});
vi.mock("mapbox-gl/dist/mapbox-gl.css", () => ({}));
vi.mock("@/components/ElevationProfile", () => ({ default: () => null }));
const auth = vi.hoisted(() => ({ session: null as unknown }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
const saveRun = vi.hoisted(() => vi.fn());
vi.mock("@/lib/runs", () => ({ saveRun }));

import Index from "@/pages/Index";
import {
  beginSession,
  clearReferenceTrack,
  endSession,
  getActiveSession,
  loadReferenceTrack,
  savePath,
  saveReferenceTrack,
} from "@/lib/trackStore";

const pts = Array.from({ length: 20 }, (_, i) => ({
  lat: 43.1 + i * 5 * METER,
  lon: 5.9,
  cumDist: (i * 5) / 1000,
  time: 1_760_000_000_000 + i * 1000,
}));

beforeEach(async () => {
  installFakeGps();
  auth.session = null;
  saveRun.mockReset();
  await endSession();
  await clearReferenceTrack();
});

it("reprend en sortie libre même si une trace GPX est chargée", async () => {
  await saveReferenceTrack({
    name: "Faron", points: pts, distance: 0.1, elevationGain: 0, elevationLoss: 0,
  });
  await beginSession(true);
  await savePath(pts);
  render(<Index />);
  await screen.findAllByText("Faron");
  fireEvent.click(await screen.findByText("Reprendre la sortie"));
  expect(await screen.findByText("Stop")).toBeTruthy(); // écran de course affiché
  expect(screen.getByRole("heading", { name: "Sortie libre", level: 2 })).toBeTruthy();
  expect((await getActiveSession())?.freeMode).toBe(true);
  expect(await loadReferenceTrack()).not.toBeNull(); // la trace reste gardée
});
