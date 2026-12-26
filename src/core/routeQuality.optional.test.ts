import { describe, expect, it } from "vitest";
import type { LatLon } from "@/core/geoLines";
import type { RoutePiece } from "@/core/routeRouter";
import {
  analyzeRoute,
  canDownloadRoute,
  routeDownloadWarning,
} from "@/core/routeQuality";

const M_LAT = 111195;
const at = (northM: number): LatLon => ({ lat: 45 + northM / M_LAT, lon: 6 });

const piece = (
  id: string,
  points: LatLon[],
  opts: { lowTraffic?: boolean; access?: RoutePiece["access"] } = {}
): RoutePiece => ({
  wayId: id,
  kind: "official",
  name: id,
  points,
  distanceM: 300,
  access: opts.access ?? "open",
  lowTraffic: opts.lowTraffic ?? false,
});

describe("téléchargement d'un parcours sans contrôle qualité complet", () => {
  it("reste possible avec des portions à reconnaître, avec un avertissement", () => {
    const quality = analyzeRoute(
      [
        piece("sentier", [at(0), at(300)]),
        piece("chemin", [at(300), at(600)], { lowTraffic: true }),
      ],
      []
    );
    expect(quality.level).toBe("to_scout");
    expect(canDownloadRoute(quality)).toBe(true);
    const warning = routeDownloadWarning(quality);
    expect(warning).toContain("1 portion à reconnaître");
    expect(warning).toContain("300 m");
    expect(warning).toContain("navigation");
  });

  it("reste possible malgré un accès interdit ou un parcours court", () => {
    const forbidden = analyzeRoute(
      [piece("sentier", [at(0), at(300)], { access: "forbidden" })],
      []
    );
    expect(forbidden.level).toBe("blocked");
    expect(canDownloadRoute(forbidden)).toBe(true);
    const forbiddenWarning = routeDownloadWarning(forbidden);
    expect(forbiddenWarning).toContain("accès interdit");
    expect(forbiddenWarning).toContain("navigation");

    const short = analyzeRoute([piece("court", [at(0), at(40)])], []);
    expect(short.level).toBe("blocked");
    expect(canDownloadRoute(short)).toBe(true);
    expect(routeDownloadWarning(short)).toContain("trop court");
  });

  it("n'affiche aucun avertissement quand le parcours est faisable ou vide", () => {
    const ok = analyzeRoute([piece("sentier", [at(0), at(300)])], []);
    expect(ok.canDo).toBe(true);
    expect(canDownloadRoute(ok)).toBe(true);
    expect(routeDownloadWarning(ok)).toBeNull();

    const empty = analyzeRoute([], []);
    expect(canDownloadRoute(empty)).toBe(false);
    expect(routeDownloadWarning(empty)).toBeNull();
  });
});
