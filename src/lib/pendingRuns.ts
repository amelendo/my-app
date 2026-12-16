// src/lib/pendingRuns.ts — envoi des sorties gardées sur le téléphone.
import { saveRun } from "@/lib/runs";
import { listPendingRuns, removePendingRun } from "@/lib/trackStore";

/** Émis sur window quand au moins une sortie a été envoyée. */
export const RUNS_SYNCED_EVENT = "trail:runs-synced";

export interface SyncResult {
  sent: number;
  failed: number;
}

async function sendAll(userId: string): Promise<SyncResult> {
  const result: SyncResult = { sent: 0, failed: 0 };
  for (const pending of await listPendingRuns()) {
    // Une sortie faite avec un autre compte attend le retour de ce compte.
    if (pending.userId !== null && pending.userId !== userId) continue;
    try {
      await saveRun(pending.run);
      await removePendingRun(pending.id); // seulement une fois l'envoi confirmé
      result.sent++;
    } catch (err) {
      console.warn("Sortie gardée sur le téléphone, envoi impossible :", err);
      result.failed++;
    }
  }
  if (result.sent > 0) window.dispatchEvent(new Event(RUNS_SYNCED_EVENT));
  return result;
}

// Un seul envoi à la fois : les appels suivants attendent leur tour.
let queue: Promise<unknown> = Promise.resolve();

export function syncPendingRuns(userId: string): Promise<SyncResult> {
  const next = queue.then(() => sendAll(userId));
  queue = next.catch(() => {});
  return next;
}
