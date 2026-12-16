import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { useTracker } from "@/hooks/useTracker";
import { endSession, getActiveSession, savePath } from "@/lib/trackStore";
import { installFakeGps, METER } from "@/test/fakeGps";

const LAT = 43.12;
const LON = 5.93;

describe("useTracker", () => {
  let gps: ReturnType<typeof installFakeGps>;
  beforeEach(async () => {
    gps = installFakeGps();
    await endSession();
  });

  // Coureur à 3 m/s : un point par seconde, horodaté comme un vrai GPS.
  const T0 = 1_760_000_000_000;
  const at = (meters: number, seconds: number) =>
    act(() => gps.emit(LAT + meters * METER, LON, { t: T0 + seconds * 1000 }));

  it("cumule la distance d'une course normale", () => {
    const { result } = renderHook(() => useTracker());
    act(() => result.current.startTracking(true));
    for (let i = 0; i <= 100; i++) at(i * 3, i);
    expect(result.current.distanceDone).toBeGreaterThan(0.28);
    expect(result.current.distanceDone).toBeLessThan(0.31);
  });

  // LOT 1-A
  it("continue d'enregistrer après un trou GPS de plus de 100 m", () => {
    const { result } = renderHook(() => useTracker());
    act(() => result.current.startTracking(true));
    for (let i = 0; i < 10; i++) at(i * 3, i);
    const before = result.current.userPath.length;
    // Écran verrouillé 3 min : 540 m sans aucun point, puis 60 points normaux.
    for (let i = 0; i < 60; i++) at(570 + i * 3, 190 + i);
    expect(result.current.userPath.length).toBeGreaterThan(before + 40);
    // Le trou est compté en ligne droite (747 m au total, lissage compris).
    expect(result.current.distanceDone).toBeGreaterThan(0.7);
    expect(result.current.distanceDone).toBeLessThan(0.78);
  });

  // LOT 1-A : un point fou ne doit ni être compté ni polluer le lissage.
  it("ignore un point aberrant isolé", () => {
    const { result } = renderHook(() => useTracker());
    act(() => result.current.startTracking(true));
    for (let i = 0; i < 20; i++) at(i * 3, i);
    at(5000, 20);
    for (let i = 21; i < 40; i++) at(i * 3, i);
    expect(result.current.distanceDone).toBeGreaterThan(0.1);
    expect(result.current.distanceDone).toBeLessThan(0.125);
    expect(result.current.userPath.length).toBeGreaterThan(35);
  });

  // LOT 1-E
  it("ne recrée pas une session active après l'arrêt", async () => {
    await endSession();
    await savePath([{ lat: LAT, lon: LON }]); // sauvegarde tardive, après Stop
    expect(await getActiveSession()).toBeNull();
  });
});
