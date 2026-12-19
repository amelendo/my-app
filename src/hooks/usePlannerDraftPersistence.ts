// Sauvegarde automatique et reprise du brouillon de parcours en cours de tracé.
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { toast } from "sonner";
import type { PlannerDraft } from "@/core/routeDraft";
import {
  clearPlannerDraft,
  loadPlannerDraft,
  savePlannerDraft,
} from "@/lib/plannerDraftStore";

const SAVE_DELAY_MS = 400;

function isEmptyDraft(draft: PlannerDraft): boolean {
  return (
    draft.waypoints.length === 0 &&
    draft.legs.length === 0 &&
    !draft.name.trim()
  );
}

export function usePlannerDraftPersistence(
  draft: PlannerDraft,
  setDraft: Dispatch<SetStateAction<PlannerDraft>>
): void {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadPlannerDraft()
      .then((restored) => {
        if (cancelled || !restored || isEmptyDraft(restored)) return;
        setDraft((current) =>
          isEmptyDraft(current) ? restored : current
        );
        toast.info("Brouillon précédent restauré.");
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [setDraft]);

  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      const task = isEmptyDraft(draft)
        ? clearPlannerDraft()
        : savePlannerDraft(draft);
      void task.catch(() => {});
    }, SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, hydrated]);
}
