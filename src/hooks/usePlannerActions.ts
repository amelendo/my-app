// Enregistrement, proposition, lancement de la navigation et export GPX
// d'un parcours en cours de création, avec son dénivelé quand il est connu.
import {
  useCallback,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  buildSavedRoute,
  type PlannerDraft,
  type RouteStatus,
  type SavedRoute,
} from "@/core/routeDraft";
import {
  analyzeRoute,
  canDownloadRoute,
  type RouteQuality,
} from "@/core/routeQuality";
import { flattenLegs, type RoutePiece } from "@/core/routeRouter";
import type { RouteElevation } from "@/core/routeStats";
import { clearPlannerDraft } from "@/lib/plannerDraftStore";
import {
  exportRouteGpx,
  launchRouteTrack,
  trackOptionsForPieces,
  trackOptionsForRoute,
} from "@/lib/routeLaunch";
import { saveRoute } from "@/lib/routeStore";
import { errorMessage } from "@/utils/errorMessage";

interface PlannerActionsArgs {
  draft: PlannerDraft;
  setDraft: Dispatch<SetStateAction<PlannerDraft>>;
  pieces: RoutePiece[];
  quality: RouteQuality;
}

export function usePlannerActions({
  draft,
  setDraft,
  pieces,
  quality,
}: PlannerActionsArgs) {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [libraryVersion, setLibraryVersion] = useState(0);

  const persist = useCallback(
    async (
      status: RouteStatus,
      successMessage: string,
      elevation?: RouteElevation | null
    ) => {
      if (!draft.name.trim()) {
        toast.error("Donnez un nom à votre parcours.");
        return null;
      }
      const saved = buildSavedRoute(
        { ...draft, elevation: elevation ?? draft.elevation },
        status
      );
      setSaving(true);
      try {
        await saveRoute(saved);
        setDraft((d) => ({
          ...d,
          id: saved.id,
          name: saved.name,
          status: saved.status,
          updatedAt: saved.updatedAt,
          proposedAt: saved.proposedAt,
        }));
        setLibraryVersion((v) => v + 1);
        toast.success(successMessage);
        return saved;
      } catch (err) {
        toast.error(errorMessage(err, "Enregistrement impossible."));
        return null;
      } finally {
        setSaving(false);
      }
    },
    [draft, setDraft]
  );

  const saveDraft = useCallback(
    async (elevation?: RouteElevation | null) => {
      if (pieces.length === 0) {
        toast.error("Ajoutez des points sur les sentiers avant d'enregistrer.");
        return null;
      }
      return persist(
        "draft",
        "Parcours enregistré dans la bibliothèque.",
        elevation
      );
    },
    [persist, pieces.length]
  );

  const proposeRoute = useCallback(
    async (elevation?: RouteElevation | null) => {
      if (!quality.canPropose) {
        toast.error("Contrôle qualité non satisfait : parcours non proposable.");
        return null;
      }
      return persist(
        "proposed",
        "Parcours proposé : contrôle qualité réussi. Exportez le GPX pour le partager.",
        elevation
      );
    },
    [persist, quality.canPropose]
  );

  /** Enregistre le brouillon puis lance la navigation sur le téléphone. */
  const launchCurrentRoute = useCallback(
    async (elevation?: RouteElevation | null) => {
      const name = draft.name.trim() || "Parcours";
      const snapshot = elevation ?? draft.elevation;
      const saved = buildSavedRoute(
        { ...draft, name, ...(snapshot ? { elevation: snapshot } : {}) },
        draft.status
      );
      try {
        await saveRoute(saved);
        setDraft((d) => ({ ...d, id: saved.id, name }));
        setLibraryVersion((v) => v + 1);
        await launchRouteTrack(
          saved.name,
          pieces,
          trackOptionsForPieces(pieces, snapshot)
        );
        await clearPlannerDraft();
        navigate("/");
      } catch (err) {
        toast.error(errorMessage(err, "Lancement impossible."));
      }
    },
    [draft, navigate, pieces, setDraft]
  );

  const startRoute = useCallback(
    async (elevation?: RouteElevation | null) => {
      if (!quality.canDo) {
        toast.error(
          "Contrôle qualité non satisfait : parcours impossible à faire."
        );
        return;
      }
      await launchCurrentRoute(elevation);
    },
    [launchCurrentRoute, quality.canDo]
  );

  /** Télécharge le parcours pour naviguer, sans exiger le contrôle qualité. */
  const downloadRoute = useCallback(
    async (elevation?: RouteElevation | null) => {
      if (!canDownloadRoute(quality)) {
        toast.error("Le parcours est vide.");
        return;
      }
      await launchCurrentRoute(elevation);
    },
    [launchCurrentRoute, quality]
  );

  const startSavedRoute = useCallback(
    async (route: SavedRoute) => {
      const routePieces = flattenLegs(route.legs);
      if (!analyzeRoute(routePieces, route.reviews).canDo) {
        toast.error(
          "Parcours non faisable en l'état : consultez le contrôle qualité."
        );
        return;
      }
      try {
        await launchRouteTrack(
          route.name,
          routePieces,
          trackOptionsForRoute(route)
        );
        navigate("/");
      } catch (err) {
        toast.error(errorMessage(err, "Lancement impossible."));
      }
    },
    [navigate]
  );

  /** Téléchargement d'un parcours enregistré : le contrôle qualité est optionnel. */
  const downloadSavedRoute = useCallback(
    async (route: SavedRoute) => {
      const routePieces = flattenLegs(route.legs);
      if (!canDownloadRoute(analyzeRoute(routePieces, route.reviews))) {
        toast.error("Le parcours est vide.");
        return;
      }
      try {
        await launchRouteTrack(
          route.name,
          routePieces,
          trackOptionsForRoute(route)
        );
        navigate("/");
      } catch (err) {
        toast.error(errorMessage(err, "Lancement impossible."));
      }
    },
    [navigate]
  );

  const exportCurrentGpx = useCallback(
    async (elevation?: RouteElevation | null) => {
      if (pieces.length === 0) {
        toast.error("Le parcours est vide.");
        return;
      }
      const name = draft.name.trim() || "Parcours";
      try {
        await exportRouteGpx(
          name,
          pieces,
          trackOptionsForPieces(pieces, elevation ?? draft.elevation)
        );
        toast.success("GPX prêt à partager.");
      } catch (err) {
        toast.error(errorMessage(err, "Export GPX impossible."));
      }
    },
    [draft.elevation, draft.name, pieces]
  );

  return {
    saving,
    libraryVersion,
    saveDraft,
    proposeRoute,
    startRoute,
    downloadRoute,
    startSavedRoute,
    downloadSavedRoute,
    exportCurrentGpx,
  };
}
