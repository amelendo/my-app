import { openDB } from "idb";
import { expect, it } from "vitest";

it("conserve les données existantes lors du passage à la version 3", async () => {
  const old = await openDB("trail-tracker", 2, {
    upgrade(db) {
      db.createObjectStore("session", { keyPath: "id" });
      db.createObjectStore("reference", { keyPath: "id" });
    },
  });
  await old.put("session", {
    id: "current", points: [{ lat: 43, lon: 5.9 }], active: true, freeMode: true, updatedAt: 1,
  });
  old.close();
  const { getActiveSession, listPendingRuns } = await import("@/lib/trackStore");
  expect((await getActiveSession())?.points).toHaveLength(1);
  expect(await listPendingRuns()).toEqual([]);
});
