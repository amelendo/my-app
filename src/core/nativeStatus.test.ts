import { describe, expect, it } from "vitest";
import {
  allPermissionsReady,
  canStartCourse,
  type NativeStatus,
} from "@/core/nativeStatus";

const ready: NativeStatus = {
  location: "precise",
  locationEnabled: true,
  notifications: "granted",
  batteryUnrestricted: true,
};

describe("nativeStatus", () => {
  it("exige une position précise et la localisation du téléphone activée", () => {
    expect(canStartCourse(ready)).toBe(true);
    expect(canStartCourse({ ...ready, location: "approximate" })).toBe(false);
    expect(canStartCourse({ ...ready, location: "denied" })).toBe(false);
    expect(canStartCourse({ ...ready, locationEnabled: false })).toBe(false);
  });

  it("autorise le départ sans notification ni batterie débridée", () => {
    expect(
      canStartCourse({
        ...ready,
        notifications: "denied",
        batteryUnrestricted: false,
      })
    ).toBe(true);
  });

  it("signale quand tous les réglages sont au vert", () => {
    expect(allPermissionsReady(ready)).toBe(true);
    expect(allPermissionsReady({ ...ready, notifications: "denied" })).toBe(false);
    expect(allPermissionsReady({ ...ready, batteryUnrestricted: false })).toBe(
      false
    );
  });
});
