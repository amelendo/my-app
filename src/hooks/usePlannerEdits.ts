// Édition du tracé : historique annuler/rétablir, suppression de points,
// fermeture de boucle, aller-retour et inversion du sens.
import {
  useCallback,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { toast } from "sonner";
import { normalizeReviews, type PlannerDraft } from "@/core/routeDraft";
import {
  appendLoopRoute,
  isClosedLoop,
  outAndBackRoute,
  removeWaypointAt,
  reverseRoute,
  type RouteShape,
} from "@/core/routeEdits";
import {
  flattenLegs,
  routeAlongNetwork,
  type RouteLeg,
  type SnapPoint,
  type TrailGraph,
} from "@/core/routeRouter";

interface PlannedHistory {
  past: RouteShape[];
  future: RouteShape[];
}

const EMPTY_HISTORY: PlannedHistory = { past: [], future: [] };

export function snapshotOf(draft: PlannerDraft): RouteShape {
  return {
    waypoints: draft.waypoints,
    legs: draft.legs,
    reviews: draft.reviews,
  };
}

function withShape(draft: PlannerDraft, shape: RouteShape): PlannerDraft {
  return {
    ...draft,
    waypoints: shape.waypoints,
    legs: shape.legs,
    reviews: normalizeReviews(
      shape.reviews,
      flattenLegs(shape.legs).length
    ),
    elevation: undefined,
    status: "draft",
    proposedAt: undefined,
    updatedAt: Date.now(),
  };
}

interface PlannerEditsArgs {
  draft: PlannerDraft;
  setDraft: Dispatch<SetStateAction<PlannerDraft>>;
  graph: TrailGraph | null;
  setSelectedIndex: (index: number | null) => void;
}

export function usePlannerEdits({
  draft,
  setDraft,
  graph,
  setSelectedIndex,
}: PlannerEditsArgs) {
  const [history, setHistory] = useState<PlannedHistory>(EMPTY_HISTORY);

  const record = useCallback((snapshot: RouteShape) => {
    setHistory((h) => ({ past: [...h.past, snapshot], future: [] }));
  }, []);

  const commit = useCallback(
    (shape: RouteShape) => {
      record(snapshotOf(draft));
      setDraft(withShape(draft, shape));
      setSelectedIndex(null);
    },
    [draft, record, setDraft, setSelectedIndex]
  );

  const reroute = useCallback(
    (from: SnapPoint, to: SnapPoint): RouteLeg | null =>
      graph ? routeAlongNetwork(graph, from, to) : null,
    [graph]
  );

  const undo = useCallback(() => {
    const prev = history.past[history.past.length - 1];
    if (!prev) return;
    setHistory({
      past: history.past.slice(0, -1),
      future: [...history.future, snapshotOf(draft)],
    });
    setDraft(withShape(draft, prev));
    setSelectedIndex(null);
  }, [draft, history, setDraft, setSelectedIndex]);

  const redo = useCallback(() => {
    const next = history.future[history.future.length - 1];
    if (!next) return;
    setHistory({
      past: [...history.past, snapshotOf(draft)],
      future: history.future.slice(0, -1),
    });
    setDraft(withShape(draft, next));
    setSelectedIndex(null);
  }, [draft, history, setDraft, setSelectedIndex]);

  const removePoint = useCallback(
    (index: number) => {
      const res = removeWaypointAt(snapshotOf(draft), index, reroute);
      if (!res.ok) {
        if (res.reason === "route") {
          toast.error("Aucun chemin connu pour relier les points voisins.");
        }
        return;
      }
      commit(res.route);
    },
    [commit, draft, reroute]
  );

  const closeLoop = useCallback(() => {
    const res = appendLoopRoute(snapshotOf(draft), reroute);
    if (!res.ok) {
      if (res.reason === "route") {
        toast.error("Aucun chemin connu pour revenir au départ.");
      }
      return;
    }
    commit(res.route);
  }, [commit, draft, reroute]);

  const makeOutAndBack = useCallback(() => {
    commit(outAndBackRoute(snapshotOf(draft)));
  }, [commit, draft]);

  const reverseDirection = useCallback(() => {
    commit(reverseRoute(snapshotOf(draft)));
  }, [commit, draft]);

  const resetHistory = useCallback(() => setHistory(EMPTY_HISTORY), []);

  const waypoints = draft.waypoints;
  const closed = isClosedLoop(waypoints);
  const canShape = waypoints.length >= 2 && !closed;

  return {
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    canCloseLoop: canShape,
    canOutAndBack: canShape,
    canReverse: waypoints.length >= 2 && draft.legs.length > 0,
    record,
    undo,
    redo,
    removePoint,
    closeLoop,
    makeOutAndBack,
    reverseDirection,
    resetHistory,
  };
}
