import { beforeEach, expect, it, vi } from "vitest";

const saveRun = vi.hoisted(() => vi.fn());
vi.mock("@/lib/runs", () => ({ saveRun }));

import { syncPendingRuns } from "@/lib/pendingRuns";
import {
  addPendingRun,
  listPendingRuns,
  removePendingRun,
} from "@/lib/trackStore";

const run = (id: string) => ({
  id,
  name: id,
  startedAt: 0,
  durationS: 60,
  distanceKm: 1,
  elevationM: 0,
  points: [],
});

beforeEach(async () => {
  saveRun.mockReset();
  for (const p of await listPendingRuns()) await removePendingRun(p.id);
});

it("garde une sortie dont l'envoi échoue, puis l'envoie au second essai", async () => {
  await addPendingRun(run("a"), "u1");
  saveRun.mockRejectedValueOnce(new Error("hors ligne"));
  expect(await syncPendingRuns("u1")).toEqual({ sent: 0, failed: 1 });
  expect(await listPendingRuns()).toHaveLength(1);

  expect(await syncPendingRuns("u1")).toEqual({ sent: 1, failed: 0 });
  expect(await listPendingRuns()).toHaveLength(0);
  expect(saveRun.mock.calls[0][0].id).toBe(saveRun.mock.calls[1][0].id);
});

it("envoie les sorties faites sans compte, pas celles d'un autre compte", async () => {
  await addPendingRun(run("sans-compte"), null);
  await addPendingRun(run("autre"), "u2");
  expect(await syncPendingRuns("u1")).toEqual({ sent: 1, failed: 0 });
  expect((await listPendingRuns()).map((p) => p.id)).toEqual(["autre"]);
});

it("n'envoie pas deux fois une sortie lors d'appels simultanés", async () => {
  await addPendingRun(run("a"), "u1");
  await Promise.all([syncPendingRuns("u1"), syncPendingRuns("u1")]);
  expect(saveRun).toHaveBeenCalledTimes(1);
});
