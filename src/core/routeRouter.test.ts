import { describe, expect, it } from "vitest";
import type { LatLon } from "@/core/geoLines";
import {
  buildTrailGraph,
  flattenLegs,
  routeAlongNetwork,
  snapToNetwork,
} from "@/core/routeRouter";
import type { AccessLevel, TrailKind, TrailWay } from "@/core/trailNetwork";
import { distanceMeters } from "@/utils/navigation";

// Repère local en mètres autour de (45, 6).
const M_LAT = 111195;
const M_LON = 111195 * Math.cos((45 * Math.PI) / 180);
const at = (northM: number, eastM = 0): LatLon => ({
  lat: 45 + northM / M_LAT,
  lon: 6 + eastM / M_LON,
});

function way(
  id: string,
  kind: TrailKind,
  points: LatLon[],
  opts: { name?: string; access?: AccessLevel; lowTraffic?: boolean } = {}
): TrailWay {
  return {
    id,
    kind,
    name: opts.name,
    points,
    access: opts.access ?? "open",
    lowTraffic: opts.lowTraffic ?? false,
  };
}

describe("snapToNetwork", () => {
  it("projette un clic sur le segment le plus proche", () => {
    const w = way("a", "official", [at(0), at(200)], { name: "GR" });
    const graph = buildTrailGraph([w]);
    const snapped = snapToNetwork(graph, at(120, 25));
    expect(snapped).not.toBeNull();
    expect(snapped!.wayId).toBe("a");
    expect(snapped!.segmentIndex).toBe(0);
    expect(snapped!.point.lat).toBeCloseTo(at(120).lat, 6);
    expect(snapped!.distanceM).toBeGreaterThan(20);
    expect(snapped!.distanceM).toBeLessThan(35);
  });

  it("refuse un point trop loin du réseau", () => {
    const graph = buildTrailGraph([way("a", "official", [at(0), at(200)])]);
    expect(snapToNetwork(graph, at(500), 60)).toBeNull();
  });

  it("ignore les chemins en accès interdit", () => {
    const graph = buildTrailGraph([
      way("prive", "path", [at(0), at(200)], { access: "forbidden" }),
    ]);
    expect(snapToNetwork(graph, at(100))).toBeNull();
  });
});

describe("routeAlongNetwork", () => {
  it("suit le sentier entre deux points projetés", () => {
    const w = way("a", "official", [at(0), at(100), at(200)], {
      name: "GR 51",
    });
    const graph = buildTrailGraph([w]);
    const from = snapToNetwork(graph, at(5))!;
    const to = snapToNetwork(graph, at(195))!;
    const leg = routeAlongNetwork(graph, from, to)!;
    expect(leg).not.toBeNull();
    expect(leg.pieces).toHaveLength(1);
    expect(leg.pieces[0].wayId).toBe("a");
    expect(leg.pieces[0].kind).toBe("official");
    expect(leg.distanceM).toBeGreaterThan(180);
    expect(leg.distanceM).toBeLessThan(200);
    expect(
      leg.points.some((p) => distanceMeters(p, at(100)) < 1)
    ).toBe(true);
  });

  it("change de sentier à une intersection partagée", () => {
    const a = way("a", "official", [at(0), at(100), at(200)]);
    const b = way("b", "path", [at(100, 0), at(100, 150)], {
      name: "Chemin du lac",
    });
    const graph = buildTrailGraph([a, b]);
    const from = snapToNetwork(graph, at(20))!;
    const to = snapToNetwork(graph, at(100, 150))!;
    const leg = routeAlongNetwork(graph, from, to)!;
    expect(leg.pieces.map((p) => p.wayId)).toEqual(["a", "b"]);
    expect(leg.distanceM).toBeGreaterThan(220);
    expect(leg.distanceM).toBeLessThan(245);
  });

  it("préfère le sentier balisé au chemin peu fréquenté", () => {
    const official = way("balise", "official", [at(0), at(150), at(300)]);
    const quiet = way(
      "discret",
      "path",
      [at(0), at(150, 80), at(300)],
      { lowTraffic: true }
    );
    const graph = buildTrailGraph([official, quiet]);
    const from = snapToNetwork(graph, at(0))!;
    const to = snapToNetwork(graph, at(300))!;
    const leg = routeAlongNetwork(graph, from, to)!;
    expect(leg.pieces.map((p) => p.wayId)).toEqual(["balise"]);
  });

  it("renvoie null sans liaison connue", () => {
    const a = way("a", "official", [at(0), at(50)]);
    const b = way("b", "official", [at(1000), at(1100)]);
    const graph = buildTrailGraph([a, b]);
    const from = snapToNetwork(graph, at(25))!;
    const to = snapToNetwork(graph, at(1050))!;
    expect(routeAlongNetwork(graph, from, to)).toBeNull();
  });

  it("relie directement deux points d'un même segment", () => {
    const w = way("a", "path", [at(0), at(300)]);
    const graph = buildTrailGraph([w]);
    const from = snapToNetwork(graph, at(40))!;
    const to = snapToNetwork(graph, at(160))!;
    const leg = routeAlongNetwork(graph, from, to)!;
    expect(leg.pieces).toHaveLength(1);
    expect(leg.distanceM).toBeCloseTo(120, 0);
  });

  it("aplatit les jambes en portions ordonnées", () => {
    const w = way("a", "official", [at(0), at(100), at(200), at(300)]);
    const graph = buildTrailGraph([w]);
    const p1 = snapToNetwork(graph, at(10))!;
    const p2 = snapToNetwork(graph, at(110))!;
    const p3 = snapToNetwork(graph, at(290))!;
    const leg1 = routeAlongNetwork(graph, p1, p2)!;
    const leg2 = routeAlongNetwork(graph, p2, p3)!;
    const pieces = flattenLegs([leg1, leg2]);
    expect(pieces).toHaveLength(2);
    expect(pieces[0].points.at(-1)?.lat).toBeCloseTo(
      pieces[1].points[0].lat,
      8
    );
  });
});
