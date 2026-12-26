// Panneau d'édition du tracé : annuler/rétablir, points d'étape numérotés,
// suppression d'un point, boucle, aller-retour et inversion du sens.
import {
  ArrowDownUp,
  ArrowLeftRight,
  CornerDownLeft,
  CornerUpLeft,
  Redo2,
  Repeat2,
  Route as RouteIcon,
  Trash2,
  Undo2,
} from "lucide-react";
import { RouteLegend } from "@/components/planner/PieceList";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { isClosedLoop } from "@/core/routeEdits";
import {
  SNAP_MAX_M,
  SNAP_RELAXED_MAX_M,
  type SnapPoint,
} from "@/core/routeRouter";
import type { RoutePlanner } from "@/hooks/useRoutePlanner";

interface PlannerEditPanelProps {
  planner: RoutePlanner;
  onClear: () => void;
}

function pointLabel(waypoints: SnapPoint[], index: number): string {
  const count = waypoints.length;
  if (index === 0) return "Départ";
  if (index === count - 1) {
    return count > 2 && isClosedLoop(waypoints) ? "Retour" : "Arrivée";
  }
  return `Étape ${index + 1}`;
}

export default function PlannerEditPanel({
  planner,
  onClear,
}: PlannerEditPanelProps) {
  const { draft, selectedIndex } = planner;
  const count = draft.waypoints.length;
  const selected =
    selectedIndex !== null && selectedIndex < count ? selectedIndex : null;

  return (
    <Card className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold">
            <RouteIcon className="h-4 w-4 text-accent-ink" />
            Sentiers et portions
          </p>
          <p className="text-xs text-muted-foreground">
            {count} point{count > 1 ? "s" : ""} d'étape posé
            {count > 1 ? "s" : ""} · cliquez sur la carte pour poursuivre le
            tracé
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 text-xs"
            disabled={!planner.canUndo}
            onClick={planner.undo}
          >
            <Undo2 className="h-3.5 w-3.5" />
            Annuler
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 text-xs"
            disabled={!planner.canRedo}
            onClick={planner.redo}
          >
            <Redo2 className="h-3.5 w-3.5" />
            Rétablir
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-9 text-xs"
            disabled={count === 0}
            onClick={planner.undoLast}
          >
            <CornerUpLeft className="h-3.5 w-3.5" />
            Dernier point
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-9 text-xs text-muted-foreground"
            disabled={count === 0}
            onClick={onClear}
          >
            <Trash2 className="h-3.5 w-3.5" />
            Effacer
          </Button>
        </div>
      </div>

      {planner.branchConfirmation && (
        <div
          role="alert"
          className="space-y-2 rounded-xl border border-warning/50 bg-warning/10 p-3 text-xs"
        >
          <p className="leading-relaxed">
            Pour rejoindre ce point, le chemin repasse par le{" "}
            <strong>
              point {planner.branchConfirmation.viaIndex + 1}
              {planner.branchConfirmation.viaIndex === 0 ? " (départ)" : ""}
            </strong>{" "}
            déjà posé. Rebroussez chemin pour continuer sur cette branche, ou
            choisissez un autre point.
          </p>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              className="h-8 text-xs"
              onClick={planner.confirmBranch}
            >
              <CornerDownLeft className="h-3.5 w-3.5" />
              Rebrousser chemin
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 text-xs"
              onClick={planner.dismissBranch}
            >
              Choisir un autre point
            </Button>
          </div>
        </div>
      )}

      {count > 0 && (
        <div className="space-y-2">
          <div
            className="flex flex-wrap gap-1.5"
            aria-label="Points d'étape"
            role="group"
          >
            {draft.waypoints.map((waypoint, index) => {
              const active = selected === index;
              const label = `Point ${index + 1} : ${pointLabel(
                draft.waypoints,
                index
              )}`;
              return (
                <button
                  key={`${waypoint.point.lat}:${waypoint.point.lon}:${index}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    planner.setSelectedIndex(active ? null : index)
                  }
                  className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? "border-accent bg-accent text-accent-foreground shadow-soft"
                      : "border-border bg-background text-foreground hover:border-accent/60"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
          {selected !== null && (
            <Button
              type="button"
              size="sm"
              variant="destructive"
              className="h-8 text-xs"
              onClick={() => planner.removePoint(selected)}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Supprimer le point {selected + 1}
            </Button>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 text-xs"
          disabled={!planner.canCloseLoop}
          onClick={planner.closeLoop}
        >
          <Repeat2 className="h-3.5 w-3.5" />
          Fermer la boucle
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 text-xs"
          disabled={!planner.canOutAndBack}
          onClick={planner.makeOutAndBack}
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          Aller-retour
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-9 text-xs"
          disabled={!planner.canReverse}
          onClick={planner.reverseDirection}
        >
          <ArrowDownUp className="h-3.5 w-3.5" />
          Inverser le sens
        </Button>
      </div>

      <RouteLegend />
      <p className="text-xs leading-relaxed text-muted-foreground">
        Cliquez près d'un sentier pour y accrocher un point d'étape : le
        parcours relie les points en suivant le réseau connu. L'accrochage est
        précis à moins de {SNAP_MAX_M} m, puis élargi à {SNAP_RELAXED_MAX_M} m
        avec un avertissement. Touchez un point sur la carte ou dans la liste
        pour le sélectionner et le supprimer ; si le trajet repasse par un
        point déjà posé, confirmez pour rebrousser chemin. Ctrl+Z annule,
        Ctrl+Maj+Z rétablit.
      </p>
    </Card>
  );
}
