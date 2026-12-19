import { beforeEach, expect, it } from "vitest";
import type { SavedRoute } from "@/core/routeDraft";
import {
  deleteRoute,
  getRoute,
  listRoutes,
  saveRoute,
} from "@/lib/routeStore";

const route = (id: string, updatedAt: number): SavedRoute => ({
  id,
  name: `Parcours ${id}`,
  waypoints: [],
  legs: [],
  reviews: [],
  status: "draft",
  createdAt: 1,
  updatedAt,
});

beforeEach(async () => {
  for (const r of await listRoutes()) await deleteRoute(r.id);
});

it("enregistre, relit et trie les parcours", async () => {
  await saveRoute(route("a", 10));
  await saveRoute(route("b", 20));
  const list = await listRoutes();
  expect(list.map((r) => r.id)).toEqual(["b", "a"]);
  expect((await getRoute("a"))?.name).toBe("Parcours a");
});

it("supprime un parcours", async () => {
  await saveRoute(route("a", 10));
  await deleteRoute("a");
  expect(await getRoute("a")).toBeNull();
  expect(await listRoutes()).toEqual([]);
});
