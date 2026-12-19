import { expect, it } from "vitest";
import {
  buildSavedRoute,
  newPlannerDraft,
  toPlannerDraft,
  type SavedRoute,
} from "@/core/routeDraft";

it("prépare un brouillon et un instantané enregistrable", () => {
  const draft = newPlannerDraft("  Tour du col  ");
  expect(draft.id).toBeNull();
  expect(draft.status).toBe("draft");
  expect(draft.reviews).toEqual([]);

  const saved = buildSavedRoute(draft, "proposed");
  expect(saved.id).toBeTruthy();
  expect(saved.name).toBe("Tour du col");
  expect(saved.status).toBe("proposed");
  expect(saved.proposedAt).toBeTypeOf("number");

  const again = buildSavedRoute(draft, "draft");
  expect(again.proposedAt).toBeUndefined();
  expect(again.id).not.toBe(saved.id);
});

it("recharge un parcours enregistré avec des signalements alignés", () => {
  const stored: SavedRoute = {
    id: "r1",
    name: "Boucle",
    waypoints: [],
    legs: [],
    reviews: [{ scout: true }],
    status: "proposed",
    createdAt: 1,
    updatedAt: 2,
    proposedAt: 2,
  };
  const draft = toPlannerDraft(stored);
  expect(draft.id).toBe("r1");
  expect(draft.status).toBe("proposed");
  expect(draft.reviews).toEqual([]);
});

it("conserve le dénivelé et les altitudes dans le parcours enregistré", () => {
  const draft = newPlannerDraft("Col");
  const elevation = {
    gainM: 120,
    lossM: 80,
    minEleM: 900,
    maxEleM: 1020,
    samples: [900, 1020],
  };
  const saved = buildSavedRoute({ ...draft, elevation }, "draft");
  expect(saved.elevation).toEqual(elevation);
  expect(toPlannerDraft(saved).elevation).toEqual(elevation);
});
