import { describe, expect, it } from "vitest";
import { buildGpx } from "@/utils/exportGpx";
import { parseGPX } from "@/utils/gpxParser";

const planned = [
  { lat: 45.1234567, lon: 6.1234567 },
  { lat: 45.1244567, lon: 6.1244567 },
  { lat: 45.1254567, lon: 6.1254567 },
];

describe("buildGpx : compatibilité Komoot / Garmin Connect / Visorando", () => {
  it("horodate les points planifiés sans altitude et type la trace", () => {
    const xml = buildGpx(planned, "Tour du col");
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    expect(doc.querySelector("parsererror")).toBeNull();
    expect(xml).not.toContain("null");
    expect(xml).not.toContain("NaN");
    expect(xml).not.toContain("&apos;");

    const pts = Array.from(doc.querySelectorAll("trkpt"));
    expect(pts).toHaveLength(3);
    const times = pts.map((pt) => pt.querySelector("time")?.textContent ?? "");
    for (const [index, time] of times.entries()) {
      expect(time).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/
      );
      if (index > 0) {
        expect(Date.parse(time)).toBeGreaterThan(Date.parse(times[index - 1]));
      }
    }
    // L'altitude n'est jamais inventée quand elle est inconnue.
    expect(pts[0].querySelector("ele")).toBeNull();
    expect(xml).not.toContain("<ele>");

    expect(doc.querySelector("trk > type")?.textContent).toBe("hiking");
    const authorLink = doc.querySelector("metadata > author > link");
    expect(authorLink?.getAttribute("href")).toMatch(/^https:\/\//);
    expect(authorLink?.querySelector("text")?.textContent).toBeTruthy();
    const metaLink = doc.querySelector("metadata > link");
    expect(metaLink?.getAttribute("href")).toMatch(/^https:\/\//);

    // Ordre XSD : name, author, link, time.
    const tags = Array.from(doc.querySelector("metadata")?.children ?? []).map(
      (el) => el.tagName
    );
    expect(tags).toEqual(["name", "author", "link", "time"]);
  });

  it("conserve les horodatages réels et complète les points qui n'en ont pas", () => {
    const realMs = 1_760_000_000_000;
    const xml = buildGpx(
      [
        { lat: 43.1, lon: 5.9 },
        { lat: 43.101, lon: 5.9, time: realMs },
        { lat: 43.102, lon: 5.9 },
      ],
      "Faron"
    );
    const doc = new DOMParser().parseFromString(xml, "text/xml");
    const times = Array.from(doc.querySelectorAll("trkpt > time")).map(
      (el) => el.textContent ?? ""
    );
    expect(times).toHaveLength(3);
    expect(times[1]).toBe(new Date(realMs).toISOString());
    expect(Date.parse(times[0])).toBeLessThan(realMs);
    expect(Date.parse(times[2])).toBeGreaterThan(realMs);
    expect(times[0]).toMatch(/Z$/);
    expect(times[2]).toMatch(/Z$/);

    const parsed = parseGPX(xml);
    expect(parsed.points).toHaveLength(3);
    expect(parsed.points.every((p) => typeof p.time === "string")).toBe(true);
  });
});
