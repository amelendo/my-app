// État du planificateur de parcours : brouillon, contrôle qualité et
// signalements ; les actions sont dans usePlannerActions.
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  knownRouteToLeg,
  listKnownRoutes,
  type KnownRoute,
} from "@/core/knownRoutes";
import {
  clearReview,
  newPlannerDraft,
  normalizeReviews,
  setReviewFlag,
  toPlannerDraft,
  type PlannerDraft,
  type SavedRoute,
} from "@/core/routeDraft";
import { analyzeRoute, type PieceReview } from "@/core/routeQuality";
import { flattenLegs } from "@/core/routeRouter";
import { usePlannerActions } from "@/hooks/usePlannerActions";
import { usePlannerDraftPersistence } from "@/hooks/usePlannerDraftPersistence";
import { snapshotOf, usePlannerEdits } from "@/hooks/usePlannerEdits";
import { usePlannerPlacement } from "@/hooks/usePlannerPlacement";
import { useTrailNetwork } from "@/hooks/useTrailNetwork";

export function useRoutePlanner() {
  const [draft, setDraft] = useState<PlannerDraft>(() => newPlannerDraft());
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  usePlannerDraftPersistence(draft, setDraft);
  const {
    networkWays,
    networkBounds,
    graph,
    networkLoading,
    networkError,
    loadNetwork,
  } = useTrailNetwork();
  const edits = usePlannerEdits({
    draft,
    setDraft,
    graph,
    setSelectedIndex,
  });
  const placement = usePlannerPlacement({
    draft,
    setDraft,
    graph,
    networkWays,
    networkBounds,
    networkLoading,
    record: edits.record,
  });
  const { addWaypoint, clearPlacement } = placement;

  const pieces = useMemo(() => flattenLegs(draft.legs), [draft.legs]);
  const knownRoutes = useMemo(
    () => listKnownRoutes(networkWays),
    [networkWays]
  );
  const quality = useMemo(
    () => analyzeRoute(pieces, draft.reviews),
    [pieces, draft.reviews]
  );
  const actions = usePlannerActions({ draft, setDraft, pieces, quality });

  const setName = useCallback((name: string) => {
    setDraft((d) => ({ ...d, name }));
  }, []);

  const undoLast = useCallback(() => {
    if (draft.waypoints.length === 0) return;
    clearPlacement();
    edits.record(snapshotOf(draft));
    const waypoints = draft.waypoints.slice(0, -1);
    const legs = draft.legs.slice(0, Math.max(0, waypoints.length - 1));
    setDraft({
      ...draft,
      waypoints,
      legs,
      reviews: normalizeReviews(draft.reviews, flattenLegs(legs).length),
      elevation: undefined,
      status: "draft",
      proposedAt: undefined,
      updatedAt: Date.now(),
    });
    setSelectedIndex(null);
  }, [clearPlacement, draft, edits]);

  const clearRoute = useCallback(() => {
    clearPlacement();
    const hasContent =
      draft.waypoints.length > 0 ||
      draft.legs.length > 0 ||
      draft.reviews.length > 0;
    if (hasContent) edits.record(snapshotOf(draft));
    setDraft(newPlannerDraft(draft.name));
    setSelectedIndex(null);
  }, [clearPlacement, draft, edits]);

  const updateReview = useCallback(
    (index: number, flag: keyof PieceReview, value: boolean) => {
      setDraft((d) => {
        const count = flattenLegs(d.legs).length;
        return {
          ...d,
          reviews: normalizeReviews(
            setReviewFlag(d.reviews, index, flag, value),
            count
          ),
          status: "draft",
          proposedAt: undefined,
          updatedAt: Date.now(),
        };
      });
    },
    []
  );

  const resetPieceReview = useCallback((index: number) => {
    setDraft((d) => ({
      ...d,
      reviews: normalizeReviews(
        clearReview(d.reviews, index),
        flattenLegs(d.legs).length
      ),
      status: "draft",
      proposedAt: undefined,
      updatedAt: Date.now(),
    }));
  }, []);

  const loadSavedRoute = useCallback(
    (route: SavedRoute) => {
      clearPlacement();
      setDraft(toPlannerDraft(route));
      setSelectedIndex(null);
      edits.resetHistory();
    },
    [clearPlacement, edits]
  );

  /** Charge un parcours connu comme base modifiable (annulable si un tracé existait). */
  const loadKnownRoute = useCallback(
    (route: KnownRoute): boolean => {
      const built = knownRouteToLeg(route);
      if (!built) {
        toast.error("Ce parcours connu n'a pas de tracé exploitable.");
        return false;
      }
      clearPlacement();
      const hasContent =
        draft.waypoints.length > 0 ||
        draft.legs.length > 0 ||
        draft.reviews.length > 0;
      if (hasContent) edits.record(snapshotOf(draft));
      setDraft({
        ...newPlannerDraft(route.name),
        waypoints: built.waypoints,
        legs: [built.leg],
        reviews: normalizeReviews([], built.leg.pieces.length),
      });
      setSelectedIndex(null);
      toast.success(`Parcours connu chargé : ${route.name}.`);
      return true;
    },
    [clearPlacement, draft, edits]
  );

  return {
    draft,
    pieces,
    quality,
    selectedIndex,
    setSelectedIndex,
    networkWays,
    networkBounds,
    networkLoading,
    networkError,
    loadNetwork,
    setName,
    addWaypoint,
    clickFeedback: placement.feedback,
    branchConfirmation: placement.branch,
    confirmBranch: placement.confirmBranch,
    dismissBranch: placement.dismissBranch,
    undoLast,
    clearRoute,
    updateReview,
    resetPieceReview,
    loadSavedRoute,
    knownRoutes,
    loadKnownRoute,
    canUndo: edits.canUndo,
    canRedo: edits.canRedo,
    canCloseLoop: edits.canCloseLoop,
    canOutAndBack: edits.canOutAndBack,
    canReverse: edits.canReverse,
    undo: edits.undo,
    redo: edits.redo,
    removePoint: edits.removePoint,
    closeLoop: edits.closeLoop,
    makeOutAndBack: edits.makeOutAndBack,
    reverseDirection: edits.reverseDirection,
    ...actions,
  };
}

export type RoutePlanner = ReturnType<typeof useRoutePlanner>;
