import { describe, expect, it } from "vitest";
import { buildGpx } from "@/utils/exportGpx";
import { parseGPX } from "@/utils/gpxParser";

const points = [
  { lat: 43.1, lon: 5.9, ele: 10, time: 1_760_000_000_000 },
  { lat: 43.101, lon: 5.9, ele: 30, time: 1_760_000_010_000 },
];

describe("buildGpx", () => {
  it("fait l'aller-retour avec parseGPX", () => {
    const track = parseGPX(buildGpx(points, "Faron"));
    expect(track.name).toBe("Faron");
    expect(track.points).toHaveLength(2);
    expect(track.elevationGain).toBe(20);
  });

  // LOT 1-F
  it("échappe les caractères XML dans le nom", () => {
    const xml = buildGpx(points, "Faron & Coudon <17 km>");
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(doc.querySelector("name")?.textContent).toBe("Faron & Coudon <17 km>");
  });
});
