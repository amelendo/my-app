import { openDB } from "idb";
import { beforeEach, expect, it } from "vitest";
import {
  beginSession,
  endSession,
  getActiveSession,
  savePath,
} from "@/lib/trackStore";

const points = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ lat: 43 + i / 1e5, lon: 5.9, time: i }));

beforeEach(endSession);

it("n'écrit que les nouveaux points et les relit dans l'ordre", async () => {
  await beginSession(true);
  await savePath(points(3));
  await savePath(points(3)); // rien de neuf
  await savePath(points(250));
  const db = await openDB("trail-tracker");
  const chunks = (await db.getAll("points")) as unknown[][];
  db.close();
  expect(chunks.map((c) => c.length)).toEqual([3, 247]);
  expect((await getActiveSession())?.points).toEqual(points(250));
});

it("garde tout le tracé lors de sauvegardes simultanées", async () => {
  await beginSession(false);
  await Promise.all([savePath(points(10)), savePath(points(20)), savePath(points(30))]);
  expect((await getActiveSession())?.points).toEqual(points(30));
});

it("une nouvelle course ne garde rien de la précédente", async () => {
  await beginSession(true);
  await savePath(points(50));
  await beginSession(false);
  expect(await getActiveSession()).toBeNull();
  await savePath(points(2));
  expect((await getActiveSession())?.points).toHaveLength(2);
});
