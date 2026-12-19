// État du planificateur de parcours : brouillon, contrôle qualité et
// signalements ; les actions sont dans usePlannerActions.
import { useCallback, useMemo, useState } from "react";
import { toast } from "sonner";
import type { LatLon } from "@/core/geoLines";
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
import {
  flattenLegs,
  routeAlongNetwork,
  snapToNetwork,
} from "@/core/routeRouter";
import { usePlannerActions } from "@/hooks/usePlannerActions";
import { usePlannerDraftPersistence } from "@/hooks/usePlannerDraftPersistence";
import { useTrailNetwork } from "@/hooks/useTrailNetwork";

export function useRoutePlanner() {
  const [draft, setDraft] = useState<PlannerDraft>(() => newPlannerDraft());
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  usePlannerDraftPersistence(draft, setDraft);
  const {
    networkWays,
    graph,
    networkLoading,
    networkError,
    loadNetwork,
  } = useTrailNetwork();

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
      if (!graph || networkWays.length === 0) {
        toast.error("Chargez d'abord les sentiers de la zone.");
        return false;
      }
      const snapped = snapToNetwork(graph, point);
      if (!snapped) {
        toast.error(
          "Aucun sentier praticable à moins de 60 m. Zoomez ou rechargez la zone."
        );
        return false;
      }
      const prev = draft.waypoints[draft.waypoints.length - 1];
      if (!prev) {
        setDraft((d) => ({
          ...d,
          waypoints: [snapped],
          elevation: undefined,
          updatedAt: Date.now(),
        }));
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
      setDraft((d) => {
        const legs = [...d.legs, leg];
        return {
          ...d,
          waypoints: [...d.waypoints, snapped],
          legs,
          reviews: normalizeReviews(d.reviews, flattenLegs(legs).length),
          elevation: undefined,
          status: "draft",
          proposedAt: undefined,
          updatedAt: Date.now(),
        };
      });
      return true;
    },
    [draft.waypoints, graph, networkWays.length]
  );

  const undoLast = useCallback(() => {
    setDraft((d) => {
      if (d.waypoints.length === 0) return d;
      const waypoints = d.waypoints.slice(0, -1);
      const legs = d.legs.slice(0, Math.max(0, waypoints.length - 1));
      return {
        ...d,
        waypoints,
        legs,
        reviews: normalizeReviews(d.reviews, flattenLegs(legs).length),
        elevation: undefined,
        status: "draft",
        proposedAt: undefined,
        updatedAt: Date.now(),
      };
    });
    setSelectedIndex(null);
  }, []);

  const clearRoute = useCallback(() => {
    setDraft((d) => newPlannerDraft(d.name));
    setSelectedIndex(null);
  }, []);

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

  const loadSavedRoute = useCallback((route: SavedRoute) => {
    setDraft(toPlannerDraft(route));
    setSelectedIndex(null);
  }, []);

  return {
    draft,
    pieces,
    quality,
    selectedIndex,
    setSelectedIndex,
    networkWays,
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
    ...actions,
  };
}

export type RoutePlanner = ReturnType<typeof useRoutePlanner>;
