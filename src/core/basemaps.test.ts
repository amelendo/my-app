import { describe, expect, it } from "vitest";
import {
  BASEMAP_ORDER,
  BASEMAPS,
  CONTOUR_TILES,
  PLAN_IGN_TILES,
  basemapCredits,
  isBasemapId,
} from "@/core/basemaps";

describe("basemaps", () => {
  it("reconnaît les identifiants de fonds", () => {
    expect(isBasemapId("ign")).toBe(true);
    expect(isBasemapId("opentopomap")).toBe(true);
    expect(isBasemapId("scan25")).toBe(false);
    expect(isBasemapId(null)).toBe(false);
  });

  it("déclare les tuiles Plan IGN v2 et courbes de niveau", () => {
    expect(PLAN_IGN_TILES).toContain(
      "LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2"
    );
    expect(PLAN_IGN_TILES).toContain("TILEMATRIXSET=PM_0_19");
    expect(PLAN_IGN_TILES).toContain("{z}");
    expect(CONTOUR_TILES).toContain("LAYER=ELEVATION.CONTOUR.LINE");
    expect(CONTOUR_TILES).toContain("TILEMATRIXSET=PM_6_18");
  });

  it("fournit des tuiles pour tous les fonds sauf Mapbox", () => {
    expect(BASEMAPS.ign.tiles?.[0]).toBe(PLAN_IGN_TILES);
    expect(BASEMAPS.osm.tiles?.[0]).toContain("{z}/{x}/{y}");
    expect(BASEMAPS.opentopomap.tiles?.[0]).toContain("{z}/{x}/{y}");
    expect(BASEMAPS.mapbox.tiles).toBeUndefined();
    expect(BASEMAP_ORDER.slice().sort()).toEqual(
      Object.keys(BASEMAPS).sort()
    );
  });

  it("compose les mentions légales selon les calques actifs", () => {
    expect(basemapCredits("ign", false, false)).toContain("IGN");
    expect(basemapCredits("ign", false, false)).not.toContain("Courbes");
    expect(basemapCredits("osm", true, true)).toContain(
      "OpenStreetMap contributors"
    );
    expect(basemapCredits("osm", true, true)).toContain("Courbes de niveau");
    expect(basemapCredits("osm", true, true)).toContain("GR/PR");
    expect(basemapCredits("opentopomap", false, false)).toContain("CC-BY-SA");
  });
});
