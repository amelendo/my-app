// Placement d'un point d'étape : accrochage sur le réseau, mise en attente
// pendant le chargement, retour visuel et confirmation pour rebrousser chemin.
import {
  useCallback,
  useEffect,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { toast } from "sonner";
import { boundsContain, type GeoBounds, type LatLon } from "@/core/geoLines";
import type { PlannerFeedback } from "@/core/plannerGeoJson";
import { findBacktrackedWaypoint } from "@/core/routeCoherence";
import { normalizeReviews, type PlannerDraft } from "@/core/routeDraft";
import { isClosedLoop, type RouteShape } from "@/core/routeEdits";
import {
  flattenLegs,
  nearestTrailWay,
  routeAlongNetwork,
  snapToNetwork,
  SNAP_RELAXED_MAX_M,
  type RouteLeg,
  type SnapPoint,
  type TrailGraph,
} from "@/core/routeRouter";
import type { TrailWay } from "@/core/trailNetwork";
import { snapshotOf } from "@/hooks/usePlannerEdits";

export interface BranchConfirmation {
  snapped: SnapPoint;
  leg: RouteLeg;
  viaIndex: number;
}

interface PlacementArgs {
  draft: PlannerDraft;
  setDraft: Dispatch<SetStateAction<PlannerDraft>>;
  graph: TrailGraph | null;
  networkWays: TrailWay[];
  networkBounds: GeoBounds | null;
  networkLoading: boolean;
  record: (snapshot: RouteShape) => void;
}

export function usePlannerPlacement({
  draft,
  setDraft,
  graph,
  networkWays,
  networkBounds,
  networkLoading,
  record,
}: PlacementArgs) {
  const [pendingPoint, setPendingPoint] = useState<LatLon | null>(null);
  const [feedback, setFeedback] = useState<PlannerFeedback | null>(null);
  const [branch, setBranch] = useState<BranchConfirmation | null>(null);

  // Toute modification du tracé rend caduque une confirmation de rebrousser chemin.
  useEffect(() => {
    setBranch(null);
  }, [draft]);

  const commitLeg = useCallback(
    (base: PlannerDraft, leg: RouteLeg, snapped: SnapPoint) => {
      record(snapshotOf(base));
      const legs = [...base.legs, leg];
      setDraft({
        ...base,
        waypoints: [...base.waypoints, snapped],
        legs,
        reviews: normalizeReviews(base.reviews, flattenLegs(legs).length),
        elevation: undefined,
        status: "draft",
        proposedAt: undefined,
        updatedAt: Date.now(),
      });
    },
    [record, setDraft]
  );

  const tryPlace = useCallback(
    (point: LatLon): boolean => {
      setBranch(null);
      if (!graph || networkWays.length === 0) {
        toast.error("Chargez d'abord les sentiers de la zone.");
        setFeedback({
          point,
          kind: "error",
          message:
            "Sentiers non chargés : zoomez puis chargez les sentiers de la zone.",
        });
        return false;
      }
      if (draft.waypoints.length > 2 && isClosedLoop(draft.waypoints)) {
        toast.info(
          "La boucle est déjà fermée : inversez le sens ou créez un nouveau parcours."
        );
        setFeedback(null);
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
          setFeedback({
            point,
            kind: "error",
            message:
              "Zone non chargée : déplacez la carte pour recharger les sentiers.",
          });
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
          setFeedback({
            point,
            kind: "error",
            message:
              "Sentier le plus proche en accès interdit ou privé : impossible de l'emprunter.",
          });
        } else {
          toast.error(
            `Aucun sentier praticable à moins de ${SNAP_RELAXED_MAX_M} m. Zoomez ou rechargez la zone.`
          );
          setFeedback({
            point,
            kind: "error",
            message: `Aucun sentier praticable à moins de ${SNAP_RELAXED_MAX_M} m du clic. Zoomez ou rechargez la zone.`,
          });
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
        setFeedback(null);
        return true;
      }
      const leg = routeAlongNetwork(graph, prev, snapped);
      if (!leg) {
        toast.error("Aucun chemin connu pour relier ce point au précédent.");
        setFeedback({
          point,
          kind: "error",
          message:
            "Aucun chemin connu depuis le dernier point : choisissez un point relié sur le réseau.",
        });
        return false;
      }
      if (leg.pieces.length === 0) {
        toast.info("Ce point est au même endroit que le précédent.");
        return false;
      }
      const backtrack = findBacktrackedWaypoint(leg, draft.waypoints);
      if (backtrack !== null) {
        setBranch({ snapped, leg, viaIndex: backtrack });
        setFeedback({
          point,
          kind: "confirm",
          message: `Le chemin repasse par le point ${
            backtrack + 1
          } : confirmez pour rebrousser chemin.`,
        });
        toast.info(
          `Le trajet repasse par le point ${
            backtrack + 1
          }. Confirmez pour rebrousser chemin.`
        );
        return false;
      }
      commitLeg(draft, leg, snapped);
      setFeedback(null);
      return true;
    },
    [commitLeg, draft, graph, networkBounds, networkWays, setDraft]
  );

  const addWaypoint = useCallback(
    (point: LatLon): boolean => {
      if (networkLoading) {
        // Pendant un rafraîchissement, la zone déjà chargée reste utilisable.
        const covered =
          graph !== null &&
          networkBounds !== null &&
          boundsContain(networkBounds, point);
        if (covered) {
          setPendingPoint(null);
          return tryPlace(point);
        }
        setPendingPoint(point);
        setBranch(null);
        setFeedback({
          point,
          kind: "pending",
          message:
            "Chargement des sentiers : votre point sera ajouté dès que la zone sera prête.",
        });
        toast.info(
          "Chargement des sentiers de la zone : votre point sera ajouté dès qu'elle sera prête."
        );
        return false;
      }
      setPendingPoint(null);
      return tryPlace(point);
    },
    [graph, networkBounds, networkLoading, tryPlace]
  );

  // Dès que la zone demandée est prête, le clic mis en attente est posé.
  useEffect(() => {
    if (networkLoading || !pendingPoint) return;
    const point = pendingPoint;
    setPendingPoint(null);
    tryPlace(point);
  }, [networkLoading, pendingPoint, tryPlace]);

  const confirmBranch = useCallback(() => {
    if (!branch) return;
    const { leg, snapped } = branch;
    setBranch(null);
    setFeedback(null);
    commitLeg(draft, leg, snapped);
  }, [branch, commitLeg, draft]);

  const dismissBranch = useCallback(() => {
    setBranch(null);
    setFeedback(null);
  }, []);

  const clearPlacement = useCallback(() => {
    setPendingPoint(null);
    setBranch(null);
    setFeedback(null);
  }, []);

  return {
    addWaypoint,
    feedback,
    branch,
    confirmBranch,
    dismissBranch,
    clearPlacement,
  };
}
