// Bibliothèque locale des parcours créés (IndexedDB, magasin "routes").
import type { SavedRoute } from "@/core/routeDraft";
import { getDB } from "@/lib/trackStore";

export async function saveRoute(route: SavedRoute): Promise<void> {
  const db = await getDB();
  await db.put("routes", route);
}

export async function listRoutes(): Promise<SavedRoute[]> {
  const db = await getDB();
  const routes = await db.getAll("routes");
  return routes.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getRoute(id: string): Promise<SavedRoute | null> {
  const db = await getDB();
  return (await db.get("routes", id)) ?? null;
}

export async function deleteRoute(id: string): Promise<void> {
  const db = await getDB();
  await db.delete("routes", id);
}
