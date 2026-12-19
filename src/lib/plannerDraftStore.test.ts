import { beforeEach, expect, it } from "vitest";
import { newPlannerDraft } from "@/core/routeDraft";
import {
  clearPlannerDraft,
  loadPlannerDraft,
  savePlannerDraft,
} from "@/lib/plannerDraftStore";

beforeEach(async () => {
  await clearPlannerDraft();
});

it("enregistre, recharge et efface le brouillon", async () => {
  expect(await loadPlannerDraft()).toBeNull();
  const draft = newPlannerDraft("Brouillon du soir");
  await savePlannerDraft(draft);
  const loaded = await loadPlannerDraft();
  expect(loaded?.name).toBe("Brouillon du soir");
  expect(loaded?.status).toBe("draft");
  await clearPlannerDraft();
  expect(await loadPlannerDraft()).toBeNull();
});

it("remplace le brouillon précédent", async () => {
  await savePlannerDraft(newPlannerDraft("Premier"));
  await savePlannerDraft(newPlannerDraft("Second"));
  expect((await loadPlannerDraft())?.name).toBe("Second");
});
