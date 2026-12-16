import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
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
import MapView from "@/components/MapView";
import {
  beginSession,
  clearReferenceTrack,
  endSession,
  getActiveSession,
  savePath,
  saveReferenceTrack,
} from "@/lib/trackStore";

const pts = Array.from({ length: 20 }, (_, i) => ({
  lat: 43.1 + i * 5 * METER,
  lon: 5.9,
  cumDist: (i * 5) / 1000,
  time: 1_760_000_000_000 + i * 1000,
}));

let gps: ReturnType<typeof installFakeGps>;
beforeEach(async () => {
  gps = installFakeGps();
  auth.session = null;
  saveRun.mockReset();
  await endSession();
  await clearReferenceTrack();
});

it("reprend une sortie libre interrompue", async () => {
  await beginSession(true);
  await savePath(pts);
  render(<Index />);
  fireEvent.click(await screen.findByText("Reprendre la sortie"));
  expect(await screen.findByText("Stop")).toBeTruthy(); // écran de course affiché
});

// LOT 1-B
it("reprend une sortie interrompue quand une trace GPX est chargée", async () => {
  await saveReferenceTrack({
    name: "Faron", points: pts, distance: 0.1, elevationGain: 0, elevationLoss: 0,
  });
  await beginSession(false);
  await savePath(pts);
  render(<Index />);
  await screen.findAllByText("Faron"); // la trace est déjà restaurée à l'écran
  fireEvent.click(await screen.findByText("Reprendre la sortie"));
  expect(await screen.findByText("Stop")).toBeTruthy(); // écran de course affiché
});

// Démarre une sortie libre de 20 points, connecté à un compte.
function startRun() {
  auth.session = { user: { id: "u1" } };
  const view = render(<MapView track={[]} trackName="Sortie libre" />);
  fireEvent.click(screen.getByText("Start"));
  for (let i = 0; i < 20; i++)
    act(() =>
      gps.emit(43.1 + i * 3 * METER, 5.9, { t: 1_760_000_000_000 + i * 1000 })
    );
  return view;
}

// Appui maintenu sur Stop (1,2 s), jusqu'à l'appel de saveRun.
async function holdStop() {
  fireEvent.pointerDown(screen.getByText("Stop").closest("button")!);
  await waitFor(() => expect(saveRun).toHaveBeenCalled(), { timeout: 4000 });
  await act(() => new Promise((r) => setTimeout(r, 100)));
}

// LOT 1-C : contrat attendu = trackStore exporte listPendingRuns().
it("garde la sortie sur le téléphone si l'envoi en ligne échoue", async () => {
  saveRun.mockRejectedValue(new Error("Failed to fetch"));
  const view = startRun();
  await holdStop();
  view.unmount(); // l'appli est fermée
  const store = (await import("@/lib/trackStore")) as Record<string, unknown>;
  expect(store.listPendingRuns).toBeTypeOf("function");
  const pending = await (store.listPendingRuns as () => Promise<unknown[]>)();
  expect(pending).toHaveLength(1);
}, 10_000);

// LOT 1-H
it("ne compte pas les pauses dans la durée enregistrée", async () => {
  saveRun.mockResolvedValue(undefined);
  const realNow = Date.now.bind(Date);
  let offset = 0;
  vi.spyOn(Date, "now").mockImplementation(() => realNow() + offset);
  startRun();
  fireEvent.click(screen.getByText("Pause"));
  offset = 600_000; // 10 minutes de pause au ravitaillement
  fireEvent.click(screen.getByText("Reprendre"));
  await holdStop();
  expect(saveRun.mock.calls[0][0].durationS).toBeLessThan(60);
}, 10_000);
