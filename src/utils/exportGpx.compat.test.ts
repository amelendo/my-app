import { describe, expect, it } from "vitest";
import { buildGpx } from "@/utils/exportGpx";
import { parseGPX } from "@/utils/gpxParser";

const planned = [
  { lat: 45.123456789, lon: 6.123456789, ele: 1234.56 },
  { lat: 45.123556789, lon: 6.123556789, ele: 1236.24 },
];

describe("buildGpx compatible Visorando / Garmin", () => {
  it("déclare le schéma GPX 1.1 et des métadonnées", () => {
    const xml = buildGpx(planned, "Tour du col");
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    const gpx = doc.documentElement;
    expect(gpx.tagName).toBe("gpx");
    expect(gpx.getAttribute("version")).toBe("1.1");
    expect(gpx.getAttribute("xmlns")).toBe("http://www.topografix.com/GPX/1/1");
    expect(gpx.getAttribute("xmlns:xsi")).toBe(
      "http://www.w3.org/2001/XMLSchema-instance"
    );
    expect(gpx.getAttribute("xsi:schemaLocation")).toContain(
      "http://www.topografix.com/GPX/1/1/gpx.xsd"
    );
    expect(doc.querySelector("metadata > name")?.textContent).toBe("Tour du col");
    const metaTime = doc.querySelector("metadata > time")?.textContent ?? "";
    expect(metaTime).toMatch(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
    );
    expect(doc.querySelector("trk > name")?.textContent).toBe("Tour du col");
  });

  it("écrit des coordonnées et altitudes propres, sans &apos; ni null", () => {
    const xml = buildGpx(
      [
        {
          lat: 45.123456789,
          lon: 6.123456789,
          ele: null as unknown as number,
        },
        { lat: 45.123556789, lon: 6.123556789, ele: 1236.24 },
        { lat: Number.NaN, lon: 6.1, ele: 10 },
      ],
      "Col de l'Abbaye"
    );
    expect(xml).not.toContain("&apos;");
    expect(xml).not.toContain("null");
    expect(xml).not.toContain("NaN");
    expect(xml).toContain("Col de l'Abbaye");

    const doc = new DOMParser().parseFromString(xml, "text/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    const pts = Array.from(doc.querySelectorAll("trkpt"));
    expect(pts).toHaveLength(2);
    expect(pts[0].getAttribute("lat")).toBe("45.1234568");
    expect(pts[0].querySelector("ele")).toBeNull();
    expect(pts[1].querySelector("ele")?.textContent).toBe("1236.2");

    const track = parseGPX(xml);
    expect(track.name).toBe("Col de l'Abbaye");
    expect(track.points).toHaveLength(2);
    expect(track.points[1].ele).toBe(1236.2);
  });

  it("conserve les horodatages réels des sorties enregistrées", () => {
    const xml = buildGpx(
      [{ lat: 43.1, lon: 5.9, ele: 10, time: 1_760_000_000_000 }],
      "Faron"
    );
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    expect(doc.querySelector("trkpt > time")?.textContent).toBe(
      new Date(1_760_000_000_000).toISOString()
    );
  });

  it("refuse un fichier sans aucun point exploitable", () => {
    expect(() => buildGpx([], "Vide")).toThrow();
    expect(() => buildGpx([{ lat: Number.NaN, lon: 6 }], "Vide")).toThrow();
  });
});
