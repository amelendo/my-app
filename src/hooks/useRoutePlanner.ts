// État du planificateur de parcours : brouillon, contrôle qualité et
// signalements ; les actions sont dans usePlannerActions.
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import { boundsContain, type LatLon } from "@/core/geoLines";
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
import { findBacktrackedWaypoint } from "@/core/routeCoherence";
import { isClosedLoop } from "@/core/routeEdits";
import {
  flattenLegs,
  nearestTrailWay,
  routeAlongNetwork,
  snapToNetwork,
  SNAP_RELAXED_MAX_M,
} from "@/core/routeRouter";
import { usePlannerActions } from "@/hooks/usePlannerActions";
import { usePlannerDraftPersistence } from "@/hooks/usePlannerDraftPersistence";
import { snapshotOf, usePlannerEdits } from "@/hooks/usePlannerEdits";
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

  const pieces = useMemo(() => flattenLegs(draft.legs), [draft.legs]);
  const quality = useMemo(
    () => analyzeRoute(pieces, draft.reviews),
    [pieces, draft.reviews]
  );
  const actions = usePlannerActions({ draft, setDraft, pieces, quality });

  const setName = useCallback((name: string) => {
    setDraft((d) => ({ ...d, name }));
  }, []);

  const addWaypoint = useCallback(
    (point: LatLon): boolean => {
      if (networkLoading) {
        toast.info("Chargement des sentiers de la zone en cours…");
        return false;
      }
      if (!graph || networkWays.length === 0) {
        toast.error("Chargez d'abord les sentiers de la zone.");
        return false;
      }
      if (draft.waypoints.length > 2 && isClosedLoop(draft.waypoints)) {
        toast.info(
          "La boucle est déjà fermée : inversez le sens ou créez un nouveau parcours."
        );
        return false;
      }
      let snapped = snapToNetwork(graph, point);
      let relaxed = false;
      if (!snapped) {
        snapped = snapToNetwork(graph, point, SNAP_RELAXED_MAX_M);
        relaxed = snapped !== null;
      }
      if (!snapped) {
        if (networkBounds && !boundsContain(networkBounds, point)) {
          toast.error(
            "Les sentiers de cette zone ne sont pas encore chargés. Déplacez la carte pour les recharger."
          );
          return false;
        }
        const nearest = nearestTrailWay(
          networkWays,
          point,
          SNAP_RELAXED_MAX_M
        );
        if (nearest?.way.access === "forbidden") {
          toast.error(
            "Le sentier le plus proche est en accès interdit ou privé : il ne peut pas être emprunté."
          );
        } else {
          toast.error(
            `Aucun sentier praticable à moins de ${SNAP_RELAXED_MAX_M} m. Zoomez ou rechargez la zone.`
          );
        }
        return false;
      }
      if (relaxed) {
        toast.warning(
          `Point accroché au sentier le plus proche, à ${Math.round(
            snapped.distanceM
          )} m du clic. Vérifiez sa position sur la carte.`
        );
      }
      const prev = draft.waypoints[draft.waypoints.length - 1];
      if (!prev) {
        setDraft({
          ...draft,
          waypoints: [snapped],
          elevation: undefined,
          updatedAt: Date.now(),
        });
        return true;
      }
      const leg = routeAlongNetwork(graph, prev, snapped);
      if (!leg) {
        toast.error("Aucun chemin connu pour relier ce point au précédent.");
        return false;
      }
      if (leg.pieces.length === 0) {
        toast.info("Ce point est au même endroit que le précédent.");
        return false;
      }
      const backtrack = findBacktrackedWaypoint(leg, draft.waypoints);
      if (backtrack !== null) {
        toast.error(
          `Ce point n'est pas dans la continuité : le chemin reviendrait au point ${
            backtrack + 1
          }. Choisissez un point sur la même branche ou utilisez « Fermer la boucle ».`
        );
        return false;
      }
      edits.record(snapshotOf(draft));
      const legs = [...draft.legs, leg];
      setDraft({
        ...draft,
        waypoints: [...draft.waypoints, snapped],
        legs,
        reviews: normalizeReviews(draft.reviews, flattenLegs(legs).length),
        elevation: undefined,
        status: "draft",
        proposedAt: undefined,
        updatedAt: Date.now(),
      });
      return true;
    },
    [draft, edits, graph, networkBounds, networkLoading, networkWays]
  );

  const undoLast = useCallback(() => {
    if (draft.waypoints.length === 0) return;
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
  }, [draft, edits]);

  const clearRoute = useCallback(() => {
    const hasContent =
      draft.waypoints.length > 0 ||
      draft.legs.length > 0 ||
      draft.reviews.length > 0;
    if (hasContent) edits.record(snapshotOf(draft));
    setDraft(newPlannerDraft(draft.name));
    setSelectedIndex(null);
  }, [draft, edits]);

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
      setDraft(toPlannerDraft(route));
      setSelectedIndex(null);
      edits.resetHistory();
    },
    [edits]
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
    undoLast,
    clearRoute,
    updateReview,
    resetPieceReview,
    loadSavedRoute,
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
