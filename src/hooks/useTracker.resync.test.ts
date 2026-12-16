import { act, renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useTracker } from "@/hooks/useTracker";
import { installFakeGps, METER } from "@/test/fakeGps";

it("se re-cale quand c'est le premier point qui était faux", () => {
  const gps = installFakeGps();
  const { result } = renderHook(() => useTracker());
  act(() => result.current.startTracking(true));
  const at = (meters: number, s: number) =>
    act(() => gps.emit(43 + meters * METER, 5.9, { t: 1_760_000_000_000 + s * 1000 }));
  at(50_000, 0); // position en cache, à 50 km
  for (let i = 1; i <= 60; i++) at(i * 3, i);
  expect(result.current.userPath.length).toBeGreaterThan(50);
  expect(result.current.distanceDone).toBeLessThan(0.2); // les 50 km ne comptent pas
});

it("renvoie la sortie complète à l'arrêt, une seule fois", () => {
  const gps = installFakeGps();
  const { result } = renderHook(() => useTracker());
  act(() => result.current.startTracking(true));
  act(() => gps.emit(43, 5.9));
  act(() => gps.emit(43 + 3 * METER, 5.9));
  let first: unknown, second: unknown;
  act(() => {
    first = result.current.stopTracking();
    second = result.current.stopTracking();
  });
  expect(first).toMatchObject({ points: [{}, {}] });
  expect(second).toBeNull();
});
