import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import BasemapControls from "@/components/map/BasemapControls";
import { DEFAULT_MAP_PREFS } from "@/lib/mapPrefs";

describe("BasemapControls", () => {
  it("propose les quatre fonds et les cases Courbes / GR-PR par défaut", () => {
    render(
      <BasemapControls prefs={DEFAULT_MAP_PREFS} onChange={() => {}} />
    );
    expect(screen.getByRole("button", { name: "IGN" }).getAttribute("aria-pressed")).toBe(
      "true"
    );
    expect(screen.getByRole("button", { name: "OpenTopo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "OSM" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Mapbox" })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: /Courbes/ })).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: /GR\/PR/ })).toBeTruthy();
  });

  it("masque GR/PR quand showHiking est faux et transmet le fond choisi", () => {
    const onChange = vi.fn();
    render(
      <BasemapControls
        prefs={DEFAULT_MAP_PREFS}
        onChange={onChange}
        showHiking={false}
      />
    );
    expect(screen.queryByRole("checkbox", { name: /GR\/PR/ })).toBeNull();
    expect(screen.getByRole("checkbox", { name: /Courbes/ })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "OSM" }));
    expect(onChange).toHaveBeenCalledWith({
      ...DEFAULT_MAP_PREFS,
      basemap: "osm",
    });
  });

  it("transmet le réglage des courbes de niveau", () => {
    const onChange = vi.fn();
    render(
      <BasemapControls
        prefs={{ basemap: "osm", contours: false, hiking: false }}
        onChange={onChange}
        showHiking={false}
      />
    );
    fireEvent.click(screen.getByRole("checkbox", { name: /Courbes/ }));
    expect(onChange).toHaveBeenCalledWith({
      basemap: "osm",
      contours: true,
      hiking: false,
    });
  });
});
