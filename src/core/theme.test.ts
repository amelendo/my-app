import { describe, expect, it } from "vitest";
import {
  nextThemePref,
  parseThemePref,
  resolveTheme,
  themeMetaColor,
  themePrefLabel,
} from "@/core/theme";

describe("thème : préférence et résolution", () => {
  it("lit une préférence stockée et retombe sur Système sinon", () => {
    expect(parseThemePref("light")).toBe("light");
    expect(parseThemePref("dark")).toBe("dark");
    expect(parseThemePref("system")).toBe("system");
    expect(parseThemePref(null)).toBe("system");
    expect(parseThemePref("bleu")).toBe("system");
    expect(parseThemePref("")).toBe("system");
  });

  it("résout le thème effectif selon la préférence système", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });

  it("fait tourner clair, sombre puis système", () => {
    expect(nextThemePref("light")).toBe("dark");
    expect(nextThemePref("dark")).toBe("system");
    expect(nextThemePref("system")).toBe("light");
  });

  it("donne un libellé français et une couleur de barre système", () => {
    expect(themePrefLabel("light")).toBe("Clair");
    expect(themePrefLabel("dark")).toBe("Sombre");
    expect(themePrefLabel("system")).toBe("Système");
    expect(themeMetaColor("dark")).not.toBe(themeMetaColor("light"));
    expect(themeMetaColor("dark")).toMatch(/^#[0-9a-f]{6}$/i);
    expect(themeMetaColor("light")).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
