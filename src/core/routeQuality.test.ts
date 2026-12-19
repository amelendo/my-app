import { describe, expect, it } from "vitest";
import type { LatLon } from "@/core/geoLines";
import type { RoutePiece } from "@/core/routeRouter";
import {
  analyzeRoute,
  buildGPXTrack,
  pieceStatusToCategory,
  type PieceReview,
} from "@/core/routeQuality";
import type { RouteElevation } from "@/core/routeStats";
import type { AccessLevel, TrailKind } from "@/core/trailNetwork";
import { distanceMeters } from "@/utils/navigation";

const M_LAT = 111195;
const at = (northM: number): LatLon => ({ lat: 45 + northM / M_LAT, lon: 6 });

function piece(
  lengthM: number,
  opts: {
    kind?: TrailKind;
    access?: AccessLevel;
    lowTraffic?: boolean;
    startNorthM?: number;
    name?: string;
    wayId?: string;
  } = {}
): RoutePiece {
  const s = opts.startNorthM ?? 0;
  const points = [at(s), at(s + lengthM)];
  return {
    wayId: opts.wayId ?? "w",
    kind: opts.kind ?? "official",
    name: opts.name,
    access: opts.access ?? "open",
    lowTraffic: opts.lowTraffic ?? false,
    points,
    distanceM: distanceMeters(points[0], points[1]),
  };
}

describe("analyzeRoute", () => {
  it("refuse un parcours vide ou trop court", () => {
    const empty = analyzeRoute([], []);
    expect(empty.level).toBe("empty");
    expect(empty.canDo).toBe(false);
    expect(empty.canPropose).toBe(false);
    expect(empty.hardBlockers).toContain("Parcours vide");

    const short = analyzeRoute([piece(40)], []);
    expect(short.level).toBe("blocked");
    expect(short.canDo).toBe(false);
    expect(short.hardBlockers.some((b) => b.includes("trop court"))).toBe(
      true
    );
  });

  it("valide un parcours sur sentier balisé", () => {
    const q = analyzeRoute([piece(200, { name: "GR 51" })], []);
    expect(q.level).toBe("can_propose");
    expect(q.canDo).toBe(true);
    expect(q.canPropose).toBe(true);
    expect(q.totalM).toBeCloseTo(200, 1);
    expect(q.officialM).toBeCloseTo(200, 1);
    expect(q.assessments[0].status).toBe("ok");
    expect(q.assessments[0].category).toBe("official");
    expect(q.assessments[0].reasons).toEqual([]);
  });

  it("demande de reconnaître un chemin peu fréquenté avant de le faire", () => {
    const p = piece(200, { kind: "path", lowTraffic: true });
    const q = analyzeRoute([p], []);
    expect(q.level).toBe("to_scout");
    expect(q.canDo).toBe(false);
    expect(q.canPropose).toBe(false);
    expect(q.toScout).toHaveLength(1);
    expect(q.assessments[0].status).toBe("scout");
    expect(q.assessments[0].category).toBe("scout");
    expect(q.assessments[0].reasons.join(" ")).toContain("Peu fréquenté");
    expect(q.scoutM).toBeCloseTo(200, 1);

    const ack: PieceReview[] = [{ acknowledged: true }];
    const q2 = analyzeRoute([p], ack);
    expect(q2.canDo).toBe(true);
    expect(q2.canPropose).toBe(false);
    expect(q2.level).toBe("can_do");
    expect(q2.assessments[0].status).toBe("acknowledged");
    expect(q2.assessments[0].category).toBe("acknowledged");
    expect(q2.toScout).toHaveLength(0);
  });

  it("signale les accès incertains, même sur un sentier balisé", () => {
    const p = piece(200);
    const auto = analyzeRoute([p], [{ uncertain: true }]);
    expect(auto.canDo).toBe(false);
    expect(auto.assessments[0].reasons.join(" ")).toContain("incertain");
    expect(analyzeRoute([p], [{ uncertain: true, acknowledged: true }]).canDo).toBe(
      true
    );

    const fromData = piece(200, { access: "uncertain" });
    const q = analyzeRoute([fromData], []);
    expect(q.canDo).toBe(false);
    expect(q.toScout).toHaveLength(1);
    expect(q.assessments[0].reasons.join(" ")).toContain("incertain");
  });

  it("bloque tout parcours comportant un accès interdit", () => {
    const flagged = analyzeRoute([piece(200)], [{ forbidden: true }]);
    expect(flagged.level).toBe("blocked");
    expect(flagged.canDo).toBe(false);
    expect(flagged.canPropose).toBe(false);
    expect(flagged.forbiddenM).toBeCloseTo(200, 1);
    expect(flagged.assessments[0].category).toBe("forbidden");
    expect(flagged.hardBlockers.join(" ")).toContain("interdit");

    const ack = analyzeRoute(
      [piece(200)],
      [{ forbidden: true, acknowledged: true }]
    );
    expect(ack.canDo).toBe(false);

    const auto = analyzeRoute([piece(200, { access: "forbidden" })], []);
    expect(auto.canDo).toBe(false);
    expect(auto.hardBlockers.join(" ")).toContain("interdit");
  });

  it("accepte un signalement « à reconnaître » puis le lève", () => {
    const p = piece(200);
    const q = analyzeRoute([p], [{ scout: true }]);
    expect(q.level).toBe("to_scout");
    expect(q.assessments[0].reasons.join(" ")).toContain("À reconnaître");
    expect(analyzeRoute([p], [{ scout: true, acknowledged: true }]).canDo).toBe(
      true
    );
    expect(analyzeRoute([p], [{}]).canPropose).toBe(true);
  });

  it("additionne les portions et calcule les distances cumulées", () => {
    const pieces = [
      piece(200, { name: "GR 51" }),
      piece(100, { kind: "path", lowTraffic: true, startNorthM: 200 }),
      piece(80, { kind: "road", startNorthM: 300 }),
    ];
    const q = analyzeRoute(pieces, []);
    expect(q.totalM).toBeCloseTo(380, 0);
    expect(q.officialM).toBeCloseTo(200, 0);
    expect(q.pathM).toBeCloseTo(100, 0);
    expect(q.roadM).toBeCloseTo(80, 0);
    expect(q.scoutM).toBeCloseTo(100, 0);
    expect(q.assessments[1].startM).toBeCloseTo(200, 1);
    expect(q.assessments[1].endM).toBeCloseTo(300, 1);
    expect(q.assessments[1].category).toBe("scout");
    expect(q.level).toBe("to_scout");
  });

  it("expose la catégorie cartographique d'une portion", () => {
    expect(pieceStatusToCategory("ok", "path")).toBe("path");
    expect(pieceStatusToCategory("ok", "road")).toBe("road");
    expect(pieceStatusToCategory("scout", "official")).toBe("scout");
    expect(pieceStatusToCategory("acknowledged", "path")).toBe(
      "acknowledged"
    );
    expect(pieceStatusToCategory("forbidden", "official")).toBe("forbidden");
  });
});

describe("buildGPXTrack", () => {
  it("assemble les portions sans doublon et avec les distances cumulées", () => {
    const pieces = [
      piece(200),
      piece(100, { startNorthM: 200, kind: "path" }),
    ];
    const track = buildGPXTrack("Tour du col", pieces);
    expect(track.name).toBe("Tour du col");
    expect(track.points).toHaveLength(3);
    expect(track.points[0].cumDist).toBe(0);
    expect(track.points[2].cumDist).toBeCloseTo(0.3, 2);
    expect(track.distance).toBeCloseTo(0.3, 2);
    expect(track.elevationGain).toBe(0);
    expect(track.elevationLoss).toBe(0);
  });

  it("attache les altitudes et le bilan de dénivelé", () => {
    const elevation: RouteElevation = {
      gainM: 40,
      lossM: 10,
      minEleM: 980,
      maxEleM: 1020,
      samples: [980, 1020],
    };
    const track = buildGPXTrack("Col", [piece(200)], {
      elevation,
      elevations: [980, 1020],
    });
    expect(track.points[0].ele).toBe(980);
    expect(track.points[1].ele).toBe(1020);
    expect(track.elevationGain).toBe(40);
    expect(track.elevationLoss).toBe(10);
  });
});
