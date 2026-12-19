import { openDB } from "idb";
import { expect, it } from "vitest";
import type { SavedRoute } from "@/core/routeDraft";

it("conserve parcours et brouillon en passant de la version 6 à 7", async () => {
  const old = await openDB("trail-tracker", 6, {
    upgrade(db) {
      for (const name of [
        "session",
        "reference",
        "pending",
        "roads",
        "hiking",
        "routes",
      ]) {
        db.createObjectStore(name, { keyPath: "id" });
      }
    },
  });
  const route: SavedRoute = {
    id: "r1",
    name: "Boucle existante",
    waypoints: [],
    legs: [],
    reviews: [],
    status: "draft",
    createdAt: 1,
    updatedAt: 2,
  };
  await old.put("routes", route);
  old.close();

  const { listRoutes } = await import("@/lib/routeStore");
  const { loadPlannerDraft } = await import("@/lib/plannerDraftStore");
  const routes = await listRoutes();
  expect(routes).toHaveLength(1);
  expect(routes[0].name).toBe("Boucle existante");
  expect(await loadPlannerDraft()).toBeNull();
});
