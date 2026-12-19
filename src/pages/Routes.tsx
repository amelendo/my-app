// Atelier de création de parcours : carte de sentiers, contrôle qualité,
// signalements par portion et bibliothèque locale des parcours.
import { useMemo, useState } from "react";
import {
  Library,
  MapPinned,
  Pencil,
  Route as RouteIcon,
  Trash2,
  Undo2,
} from "lucide-react";
import PieceList, { RouteLegend } from "@/components/planner/PieceList";
import PlannerMap from "@/components/planner/PlannerMap";
import RouteLibrary from "@/components/planner/RouteLibrary";
import RouteQualityPanel from "@/components/planner/RouteQualityPanel";
import RouteStatsBar from "@/components/planner/RouteStatsBar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import type { LatLon } from "@/core/geoLines";
import type { SavedRoute } from "@/core/routeDraft";
import { flattenLegs } from "@/core/routeRouter";
import { routePointsFromPieces, type RouteElevation } from "@/core/routeStats";
import { useMapPrefs } from "@/hooks/useMapPrefs";
import { useRouteElevation } from "@/hooks/useRouteElevation";
import { useRoutePlanner } from "@/hooks/useRoutePlanner";

type Tab = "planner" | "library";

const INPUT =
  "h-11 w-full rounded-xl border border-input bg-background px-3.5 text-sm shadow-sm transition-shadow placeholder:text-muted-foreground/70 focus:outline-none focus:ring-2 focus:ring-ring";

function savedRoutePoints(route: SavedRoute): LatLon[] {
  if (route.waypoints.length > 0) return route.waypoints.map((w) => w.point);
  return flattenLegs(route.legs).flatMap((piece) => piece.points);
}

export default function Routes() {
  const [tab, setTab] = useState<Tab>("planner");
  const [prefs] = useMapPrefs();
  const [focus, setFocus] = useState<{ points: LatLon[]; key: number } | null>(
    null
  );
  const planner = useRoutePlanner();
  const { draft, pieces, quality } = planner;
  const trailPoints = useMemo(() => routePointsFromPieces(pieces), [pieces]);
  const elevation = useRouteElevation(trailPoints);
  const elevationSnapshot: RouteElevation | null =
    elevation.status === "ready" &&
    elevation.stats.gainM !== null &&
    elevation.stats.lossM !== null
      ? {
          gainM: elevation.stats.gainM,
          lossM: elevation.stats.lossM,
          minEleM: elevation.stats.minEleM,
          maxEleM: elevation.stats.maxEleM,
          samples: elevation.elevationSamples,
        }
      : null;

  const handleOpenSaved = (route: SavedRoute) => {
    planner.loadSavedRoute(route);
    setFocus((f) => ({
      points: savedRoutePoints(route),
      key: (f?.key ?? 0) + 1,
    }));
    setTab("planner");
  };

  const handleCreateNew = () => {
    planner.clearRoute();
    setFocus(null);
    setTab("planner");
  };

  const handleClearRoute = () => {
    planner.clearRoute();
    setFocus(null);
  };

  return (
    <main className="container mx-auto max-w-3xl px-4 pb-16 pt-6 sm:pt-8">
      <div className="mb-5">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink">
          <MapPinned className="h-3.5 w-3.5" />
          Atelier trace
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">
          Créer un parcours
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          Tracez sur les sentiers balisés et les chemins connus, contrôlez chaque
          portion, puis faites ou proposez votre parcours.
        </p>
      </div>

      <Segmented<Tab>
        ariaLabel="Sections du planificateur"
        className="mb-5"
        value={tab}
        onChange={setTab}
        options={[
          {
            value: "planner",
            label: (
              <>
                <Pencil className="h-3.5 w-3.5" />
                Planifier
              </>
            ),
          },
          {
            value: "library",
            label: (
              <>
                <Library className="h-3.5 w-3.5" />
                Bibliothèque
              </>
            ),
          },
        ]}
      />

      {tab === "planner" ? (
        <div className="space-y-4 animate-fade-in">
          <div className="space-y-1.5">
            <label
              htmlFor="route-name"
              className="text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            >
              Nom du parcours
            </label>
            <input
              id="route-name"
              value={draft.name}
              maxLength={80}
              onChange={(e) => planner.setName(e.target.value)}
              placeholder="Ex. Tour du col des Écrins"
              className={INPUT}
            />
          </div>

          <RouteStatsBar stats={elevation.stats} status={elevation.status} />

          <PlannerMap
            prefs={prefs}
            networkWays={planner.networkWays}
            assessments={quality.assessments}
            waypoints={draft.waypoints}
            selectedIndex={planner.selectedIndex}
            networkLoading={planner.networkLoading}
            networkError={planner.networkError}
            focusPoints={focus?.points}
            focusKey={focus?.key ?? 0}
            onMapPoint={(point) => {
              planner.addWaypoint(point);
            }}
            onLoadNetwork={(bounds) => {
              void planner.loadNetwork(bounds);
            }}
          />

          <Card className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold">
                  <RouteIcon className="h-4 w-4 text-accent-ink" />
                  Sentiers et portions
                </p>
                <p className="text-xs text-muted-foreground">
                  {draft.waypoints.length} point
                  {draft.waypoints.length > 1 ? "s" : ""} d'étape posé
                  {draft.waypoints.length > 1 ? "s" : ""} · cliquez sur la carte
                  pour poursuivre le tracé
                </p>
              </div>
              <div className="flex gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-9 text-xs"
                  disabled={draft.waypoints.length === 0}
                  onClick={planner.undoLast}
                >
                  <Undo2 className="h-3.5 w-3.5" />
                  Dernier point
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-9 text-xs text-muted-foreground"
                  disabled={draft.waypoints.length === 0}
                  onClick={handleClearRoute}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Effacer
                </Button>
              </div>
            </div>
            <RouteLegend />
            <p className="text-xs leading-relaxed text-muted-foreground">
              Cliquez près d'un sentier pour y accrocher un point d'étape : le
              parcours relie les points en suivant le réseau connu. Un point
              d'accrochage doit être à moins de 60 m d'un sentier.
            </p>
          </Card>

          <RouteQualityPanel
            quality={quality}
            status={draft.status}
            saving={planner.saving}
            hasRoute={pieces.length > 0}
            onSaveDraft={() => void planner.saveDraft(elevationSnapshot)}
            onPropose={() => void planner.proposeRoute(elevationSnapshot)}
            onStart={() => void planner.startRoute(elevationSnapshot)}
            onExport={() => void planner.exportCurrentGpx(elevationSnapshot)}
          />

          <PieceList
            assessments={quality.assessments}
            selectedIndex={planner.selectedIndex}
            onSelect={planner.setSelectedIndex}
            onReview={planner.updateReview}
            onClearReview={planner.resetPieceReview}
          />
        </div>
      ) : (
        <div className="space-y-4 animate-fade-in">
          <p className="text-sm text-muted-foreground">
            Parcours enregistrés sur ce téléphone. Ouvrez un parcours pour le
            modifier dans le planificateur, ou lancez-le directement s'il est
            faisable.
          </p>
          <RouteLibrary
            version={planner.libraryVersion}
            onOpen={handleOpenSaved}
            onStart={(route) => void planner.startSavedRoute(route)}
            onCreateNew={handleCreateNew}
          />
        </div>
      )}
    </main>
  );
}
