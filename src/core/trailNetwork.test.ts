import { describe, expect, it } from "vitest";
import {
  buildTrailNetworkQuery,
  classifyTrailAccess,
  isLowTrafficWay,
  isNetworkSpanTooLarge,
  officialTrailWays,
  parseOsmTrailWays,
  roadsToTrailWays,
} from "@/core/trailNetwork";

const bounds = { west: 5.9, east: 6.0, south: 45.0, north: 45.1 };

describe("classifyTrailAccess", () => {
  it("lit les interdictions et les accès incertains", () => {
    expect(classifyTrailAccess({})).toBe("open");
    expect(classifyTrailAccess({ access: "private" })).toBe("forbidden");
    expect(classifyTrailAccess({ access: "no" })).toBe("forbidden");
    expect(classifyTrailAccess({ access: "destination" })).toBe("uncertain");
    expect(classifyTrailAccess({ foot: "permissive" })).toBe("open");
  });

  it("donne la priorité à foot sur access", () => {
    expect(classifyTrailAccess({ access: "no", foot: "yes" })).toBe("open");
    expect(classifyTrailAccess({ access: "yes", foot: "no" })).toBe(
      "forbidden"
    );
  });
});

describe("isLowTrafficWay", () => {
  it("ne signale pas les itinéraires officiels", () => {
    expect(
      isLowTrafficWay({ highway: "path", informal: "yes" }, "official", "GR 51")
    ).toBe(false);
  });

  it("signale les sentiers discrets ou sans nom", () => {
    expect(isLowTrafficWay({ highway: "path" }, "path")).toBe(true);
    expect(
      isLowTrafficWay({ highway: "path", name: "Sentier des crêtes" }, "path")
    ).toBe(false);
    expect(
      isLowTrafficWay(
        { highway: "path", name: "Sentier", informal: "yes" },
        "path"
      )
    ).toBe(true);
    expect(
      isLowTrafficWay(
        { highway: "path", name: "Sentier", trail_visibility: "bad" },
        "path"
      )
    ).toBe(true);
    expect(
      isLowTrafficWay(
        { highway: "path", name: "Sentier", sac_scale: "demanding_alpine_hiking" },
        "path"
      )
    ).toBe(true);
    expect(
      isLowTrafficWay({ highway: "track", name: "Piste" }, "road")
    ).toBe(false);
  });
});

describe("parseOsmTrailWays", () => {
  it("classe les chemins, leur accès et leur fréquentation", () => {
    const payload = {
      elements: [
        {
          type: "way",
          id: 42,
          tags: {
            highway: "path",
            name: "Sentier du col",
            access: "private",
          },
          geometry: [
            { lat: 45, lon: 6 },
            { lat: 45.001, lon: 6 },
          ],
        },
        {
          type: "way",
          id: 43,
          tags: { highway: "track" },
          geometry: [
            { lat: 45, lon: 6 },
            { lat: 45, lon: 6.001 },
          ],
        },
        {
          type: "way",
          id: 44,
          tags: { highway: "footway", informal: "yes", foot: "no" },
          geometry: [
            { lat: 45.01, lon: 6 },
            { lat: 45.011, lon: 6 },
          ],
        },
        { type: "node", id: 1, lat: 45, lon: 6 },
        {
          type: "way",
          id: 45,
          tags: { highway: "path" },
          geometry: [{ lat: 45, lon: 6 }],
        },
      ],
    };
    const ways = parseOsmTrailWays(payload, 1);
    expect(ways).toHaveLength(3);
    const first = ways[0];
    expect(first.id).toBe("osm-42");
    expect(first.kind).toBe("path");
    expect(first.name).toBe("Sentier du col");
    expect(first.access).toBe("forbidden");
    expect(first.lowTraffic).toBe(false);
    expect(ways[1].kind).toBe("road");
    expect(ways[1].name).toBeUndefined();
    expect(ways[1].lowTraffic).toBe(false);
    expect(ways[2].access).toBe("forbidden");
    expect(ways[2].lowTraffic).toBe(true);
  });

  it("ignore une réponse inattendue", () => {
    expect(parseOsmTrailWays(null)).toEqual([]);
    expect(parseOsmTrailWays({ elements: "x" })).toEqual([]);
  });
});

describe("adaptateurs", () => {
  it("convertit les itinéraires officiels en sentiers balisés", () => {
    const ways = officialTrailWays([
      {
        id: "gr-1",
        name: "GR 51",
        points: [
          { lat: 45, lon: 6 },
          { lat: 45.001, lon: 6 },
        ],
      },
    ]);
    expect(ways[0].id).toBe("official-gr-1");
    expect(ways[0].kind).toBe("official");
    expect(ways[0].name).toBe("GR 51");
    expect(ways[0].access).toBe("open");
    expect(ways[0].lowTraffic).toBe(false);
  });

  it("convertit routes et sentiers BD TOPO en sentiers du réseau", () => {
    const ways = roadsToTrailWays([
      {
        id: "s1",
        kind: "path",
        points: [
          { lat: 45, lon: 6 },
          { lat: 45.001, lon: 6 },
        ],
      },
      {
        id: "r1",
        kind: "road",
        name: "Route du col",
        points: [
          { lat: 45, lon: 6 },
          { lat: 45.001, lon: 6 },
        ],
      },
    ]);
    expect(ways[0].kind).toBe("path");
    expect(ways[0].lowTraffic).toBe(true);
    expect(ways[1].kind).toBe("road");
    expect(ways[1].name).toBe("Route du col");
    expect(ways[1].lowTraffic).toBe(false);
  });
});

it("construit la requête Overpass et limite la zone chargée", () => {
  const query = buildTrailNetworkQuery(bounds);
  expect(query).toContain("[out:json]");
  expect(query).toContain("45.000000,5.900000,45.100000,6.000000");
  expect(query).toContain("out tags geom;");
  expect(isNetworkSpanTooLarge(bounds)).toBe(false);
  expect(
    isNetworkSpanTooLarge({ west: 2, east: 4, south: 44, north: 46 })
  ).toBe(true);
});
