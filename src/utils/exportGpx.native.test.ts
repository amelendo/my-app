import { beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({ isNative: false }));
vi.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: () => native.isNative },
}));

const writeFile = vi.hoisted(() =>
  vi.fn(async (_options: { path: string; data: string }) => ({
    uri: "file:///cache/Faron_run.gpx",
  }))
);
vi.mock("@capacitor/filesystem", () => ({
  Filesystem: { writeFile },
  Directory: { Cache: "CACHE" },
  Encoding: { UTF8: "utf8" },
}));

const share = vi.hoisted(() =>
  vi.fn(async (_options: { title?: string; files?: string[] }) => ({}))
);
vi.mock("@capacitor/share", () => ({ Share: { share } }));

import { exportToGpx } from "@/utils/exportGpx";

const points = [
  { lat: 43.1, lon: 5.9, ele: 10, time: 1_760_000_000_000 },
  { lat: 43.101, lon: 5.9, ele: 30, time: 1_760_000_010_000 },
];

describe("exportToGpx sur Android", () => {
  beforeEach(() => {
    writeFile.mockClear();
    share.mockClear();
  });

  it("écrit le GPX puis ouvre la feuille de partage", async () => {
    native.isNative = true;
    await exportToGpx(points, "Faron_run");
    expect(writeFile).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "Faron_run.gpx",
        directory: "CACHE",
        encoding: "utf8",
        data: expect.stringContaining("<gpx"),
      })
    );
    expect(share).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Faron_run",
        files: ["file:///cache/Faron_run.gpx"],
      })
    );
  });

  it("nettoie les caractères interdits du nom de fichier", async () => {
    native.isNative = true;
    await exportToGpx(points, "Faron: 17 km");
    expect(writeFile.mock.calls[0][0].path).toBe("Faron- 17 km.gpx");
  });
});
