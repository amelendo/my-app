import { describe, expect, it } from "vitest";
import {
  buildFallSmsMessage,
  countdownSecondsLeft,
  formatFallDate,
  isValidPhoneNumber,
} from "@/core/fall";

describe("fall", () => {
  it("formate la date de la chute", () => {
    expect(formatFallDate(new Date(2026, 11, 17, 15, 12).getTime())).toBe(
      "17/12/2026 à 15:12"
    );
    expect(formatFallDate(new Date(2027, 0, 5, 8, 3).getTime())).toBe(
      "05/01/2027 à 08:03"
    );
  });

  it("rédige le SMS d'alerte avec la position", () => {
    const msg = buildFallSmsMessage({
      lat: 45.9237,
      lon: 6.8694,
      accuracyM: 5.4,
      timeMs: new Date(2026, 11, 17, 15, 12).getTime(),
    });
    expect(msg).toContain("ALERTE CHUTE");
    expect(msg).toContain("17/12/2026 à 15:12");
    expect(msg).toContain("45.92370, 6.86940 (±5 m)");
    expect(msg).toContain("https://maps.google.com/?q=45.92370,6.86940");
    expect(msg).toContain("112");
  });

  it("signale l'absence de position", () => {
    const msg = buildFallSmsMessage({
      lat: null,
      lon: null,
      accuracyM: null,
      timeMs: new Date(2026, 11, 17, 15, 12).getTime(),
    });
    expect(msg).toContain("Position : indisponible");
    expect(msg).not.toContain("maps.google");
  });

  it("valide un numéro de contact d'urgence", () => {
    expect(isValidPhoneNumber("+33 6 12 34 56 78")).toBe(true);
    expect(isValidPhoneNumber("06.12.34.56.78")).toBe(true);
    expect(isValidPhoneNumber("123")).toBe(false);
    expect(isValidPhoneNumber("")).toBe(false);
    expect(isValidPhoneNumber("06 12 34 abc")).toBe(false);
  });

  it("décompte les secondes restantes", () => {
    expect(countdownSecondsLeft(30_000, 0)).toBe(30);
    expect(countdownSecondsLeft(30_000, 29_001)).toBe(1);
    expect(countdownSecondsLeft(30_000, 31_000)).toBe(0);
  });
});
