import { describe, expect, it } from "vitest";
import { isLowTrafficWay } from "@/core/trailNetwork";

describe("fréquentation estimée d'après OSM", () => {
  it("considère un chemin bien visible ou coté randonnée comme fréquenté même sans nom", () => {
    expect(
      isLowTrafficWay({ highway: "path", trail_visibility: "good" }, "path")
    ).toBe(false);
    expect(
      isLowTrafficWay({ highway: "path", trail_visibility: "excellent" }, "path")
    ).toBe(false);
    expect(
      isLowTrafficWay({ highway: "path", sac_scale: "hiking" }, "path")
    ).toBe(false);
  });

  it("garde les signaux de faible fréquentation prioritaires", () => {
    expect(
      isLowTrafficWay(
        { highway: "path", trail_visibility: "good", informal: "yes" },
        "path"
      )
    ).toBe(true);
    expect(
      isLowTrafficWay({ highway: "path", trail_visibility: "bad" }, "path")
    ).toBe(true);
    expect(
      isLowTrafficWay(
        { highway: "path", sac_scale: "hiking", trail_visibility: "bad" },
        "path"
      )
    ).toBe(true);
    expect(
      isLowTrafficWay(
        {
          highway: "path",
          trail_visibility: "good",
          sac_scale: "difficult_alpine_hiking",
        },
        "path"
      )
    ).toBe(true);
  });
});
