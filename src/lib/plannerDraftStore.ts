// Brouillon du planificateur : un seul brouillon courant, repris au
// redémarrage pour ne jamais perdre un tracé en cours.
import type { PlannerDraft } from "@/core/routeDraft";
import { getDB } from "@/lib/trackStore";

const CURRENT = "current";

export async function savePlannerDraft(draft: PlannerDraft): Promise<void> {
  const db = await getDB();
  await db.put("drafts", { id: CURRENT, draft, updatedAt: Date.now() });
}

export async function loadPlannerDraft(): Promise<PlannerDraft | null> {
  const db = await getDB();
  const record = await db.get("drafts", CURRENT);
  return record?.draft ?? null;
}

export async function clearPlannerDraft(): Promise<void> {
  const db = await getDB();
  await db.delete("drafts", CURRENT);
}
