import { describe, expect, it, vi } from "vitest";
import type { LatLon } from "@/core/geoLines";
import {
  appendLoopRoute,
  isClosedLoop,
  outAndBackRoute,
  removeWaypointAt,
  reverseRoute,
  type RerouteFn,
  type RouteShape,
} from "@/core/routeEdits";
import type { RouteLeg, RoutePiece, SnapPoint } from "@/core/routeRouter";

const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number, eastM = 0): LatLon => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});
const snap = (northM: number): SnapPoint =>
  ({ point: at(northM) } as SnapPoint);
const piece = (
  wayId: string,
  points: LatLon[],
  distanceM: number
): RoutePiece => ({
  wayId,
  kind: "official",
  access: "open",
  lowTraffic: false,
  points,
  distanceM,
});

function leg(
  id: string,
  from: number,
  to: number,
  splitAt?: number
): RouteLeg {
  if (splitAt !== undefined) {
    return {
      points: [at(from), at(splitAt), at(to)],
      pieces: [
        piece(id, [at(from), at(splitAt)], splitAt - from),
        piece(id, [at(splitAt), at(to)], to - splitAt),
      ],
      distanceM: to - from,
      cost: to - from,
    };
  }
  return {
    points: [at(from), at(to)],
    pieces: [piece(id, [at(from), at(to)], to - from)],
    distanceM: to - from,
    cost: to - from,
  };
}

describe("routeEdits", () => {
  it("inverse le sens du parcours, des portions et des signalements", () => {
    const route: RouteShape = {
      waypoints: [snap(0), snap(100), snap(300)],
      legs: [leg("a", 0, 100), leg("b", 100, 300, 200)],
      reviews: [{ scout: true }, { uncertain: true }, { forbidden: true }],
    };
    const reversed = reverseRoute(route);
    expect(reversed.waypoints.map((w) => w.point)).toEqual([
      at(300),
      at(100),
      at(0),
    ]);
    expect(reversed.legs.map((l) => l.pieces.map((p) => p.wayId))).toEqual([
      ["b", "b"],
      ["a"],
    ]);
    expect(reversed.legs[0].pieces[0].points).toEqual([at(300), at(200)]);
    expect(reversed.legs[0].pieces[1].points).toEqual([at(200), at(100)]);
    expect(reversed.legs[1].points).toEqual([at(100), at(0)]);
    expect(reversed.reviews).toEqual([
      { forbidden: true },
      { uncertain: true },
      { scout: true },
    ]);
    expect(route.waypoints.map((w) => w.point)).toEqual([
      at(0),
      at(100),
      at(300),
    ]);
  });

  it("crée un aller-retour en reprenant le tracé inverse", () => {
    const route: RouteShape = {
      waypoints: [snap(0), snap(100), snap(300)],
      legs: [leg("a", 0, 100), leg("b", 100, 300)],
      reviews: [{ scout: true }, { uncertain: true }],
    };
    const round = outAndBackRoute(route);
    expect(round.waypoints.map((w) => w.point)).toEqual([
      at(0),
      at(100),
      at(300),
      at(100),
      at(0),
    ]);
    expect(round.legs).toHaveLength(4);
    expect(round.reviews).toEqual([
      { scout: true },
      { uncertain: true },
      { uncertain: true },
      { scout: true },
    ]);
    const total = (legs: RouteLeg[]) =>
      legs.reduce((sum, item) => sum + item.distanceM, 0);
    expect(total(round.legs)).toBe(total(route.legs) * 2);
  });

  it("supprime le premier ou le dernier point sans recalculer", () => {
    const reroute = vi.fn(() => null);
    const route: RouteShape = {
      waypoints: [snap(0), snap(100), snap(200)],
      legs: [leg("a", 0, 100), leg("b", 100, 200)],
      reviews: [{ scout: true }, { uncertain: true }],
    };
    const first = removeWaypointAt(route, 0, reroute);
    expect(first.ok).toBe(true);
    if (first.ok) {
      expect(first.route.waypoints.map((w) => w.point)).toEqual([
        at(100),
        at(200),
      ]);
      expect(first.route.legs.map((l) => l.pieces[0].wayId)).toEqual(["b"]);
      expect(first.route.reviews).toEqual([{ uncertain: true }]);
    }
    const last = removeWaypointAt(route, 2, reroute);
    expect(last.ok).toBe(true);
    if (last.ok) {
      expect(last.route.waypoints.map((w) => w.point)).toEqual([
        at(0),
        at(100),
      ]);
      expect(last.route.legs.map((l) => l.pieces[0].wayId)).toEqual(["a"]);
      expect(last.route.reviews).toEqual([{ scout: true }]);
    }
    expect(reroute).not.toHaveBeenCalled();
  });

  it("recalcule le trajet entre les voisins d'un point intermédiaire", () => {
    const route: RouteShape = {
      waypoints: [snap(0), snap(100), snap(200), snap(300)],
      legs: [
        leg("a", 0, 100),
        leg("b", 100, 200),
        leg("c", 200, 300),
      ],
      reviews: [{ scout: true }, { uncertain: true }, { forbidden: true }],
    };
    const newLeg = leg("nouveau", 0, 200);
    let from: SnapPoint | null = null;
    let to: SnapPoint | null = null;
    const reroute: RerouteFn = (a, b) => {
      from = a;
      to = b;
      return newLeg;
    };
    const res = removeWaypointAt(route, 1, reroute);
    expect(from!.point).toEqual(at(0));
    expect(to!.point).toEqual(at(200));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.route.waypoints.map((w) => w.point)).toEqual([
        at(0),
        at(200),
        at(300),
      ]);
      expect(res.route.legs.map((l) => l.pieces[0].wayId)).toEqual([
        "nouveau",
        "c",
      ]);
      expect(res.route.reviews).toEqual([{}, { forbidden: true }]);
    }
  });

  it("supprime le sommet d'un aller-retour sans recalculer", () => {
    const route: RouteShape = {
      waypoints: [snap(0), snap(100), snap(0)],
      legs: [leg("a", 0, 100), leg("b", 100, 0)],
      reviews: [{ scout: true }, { uncertain: true }],
    };
    const reroute = vi.fn(() => null);
    const res = removeWaypointAt(route, 1, reroute);
    expect(reroute).not.toHaveBeenCalled();
    expect(res).toEqual({
      ok: true,
      route: { waypoints: [route.waypoints[0]], legs: [], reviews: [] },
    });
  });

  it("refuse un point intermédiaire sans liaison connue ou hors limites", () => {
    const route: RouteShape = {
      waypoints: [snap(0), snap(100), snap(200)],
      legs: [leg("a", 0, 100), leg("b", 100, 200)],
      reviews: [],
    };
    expect(removeWaypointAt(route, 1, () => null)).toEqual({
      ok: false,
      reason: "route",
    });
    expect(removeWaypointAt(route, 5, () => null)).toEqual({
      ok: false,
      reason: "index",
    });
  });

  it("supprime le seul point du parcours", () => {
    const route: RouteShape = { waypoints: [snap(0)], legs: [], reviews: [] };
    expect(removeWaypointAt(route, 0, () => null)).toEqual({
      ok: true,
      route: { waypoints: [], legs: [], reviews: [] },
    });
  });

  it("ferme la boucle en reliant le dernier point au départ", () => {
    const route: RouteShape = {
      waypoints: [snap(0), snap(100)],
      legs: [leg("a", 0, 100)],
      reviews: [{ scout: true }],
    };
    const back = leg("retour", 100, 0);
    let from: SnapPoint | null = null;
    let to: SnapPoint | null = null;
    const reroute: RerouteFn = (a, b) => {
      from = a;
      to = b;
      return back;
    };
    const res = appendLoopRoute(route, reroute);
    expect(from!.point).toEqual(at(100));
    expect(to!.point).toEqual(at(0));
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.route.waypoints.map((w) => w.point)).toEqual([
        at(0),
        at(100),
        at(0),
      ]);
      expect(res.route.legs).toHaveLength(2);
      expect(res.route.legs[1]).toBe(back);
      expect(res.route.reviews).toEqual([{ scout: true }, {}]);
    }
  });

  it("refuse une boucle vide, déjà fermée ou sans liaison", () => {
    expect(
      appendLoopRoute(
        { waypoints: [snap(0)], legs: [], reviews: [] },
        () => null
      )
    ).toEqual({ ok: false, reason: "empty" });
    expect(
      appendLoopRoute(
        {
          waypoints: [snap(0), snap(100), snap(0)],
          legs: [leg("a", 0, 100), leg("b", 100, 0)],
          reviews: [],
        },
        () => null
      )
    ).toEqual({ ok: false, reason: "closed" });
    expect(
      appendLoopRoute(
        {
          waypoints: [snap(0), snap(100)],
          legs: [leg("a", 0, 100)],
          reviews: [],
        },
        () => null
      )
    ).toEqual({ ok: false, reason: "route" });
  });

  it("détecte une boucle fermée par ses coordonnées", () => {
    expect(isClosedLoop([snap(0), snap(100)])).toBe(false);
    expect(isClosedLoop([snap(0), snap(100), snap(0)])).toBe(true);
    expect(isClosedLoop([snap(0)])).toBe(false);
  });
});
