// Parcours connus autour de la zone : itinéraires officiels balisés (BD TOPO
// IGN et OpenStreetMap) à charger comme base modifiable dans le planificateur.
import { Loader2, Route as RouteIcon, Signpost } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatKm } from "@/components/planner/routeLabels";
import type { KnownRoute } from "@/core/knownRoutes";

interface KnownRoutesPanelProps {
  routes: KnownRoute[];
  loading: boolean;
  networkLoaded: boolean;
  onLoad: (route: KnownRoute) => void;
}

export default function KnownRoutesPanel({
  routes,
  loading,
  networkLoaded,
  onLoad,
}: KnownRoutesPanelProps) {
  return (
    <Card className="space-y-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-sm font-semibold">
            <Signpost className="h-4 w-4 text-accent-ink" />
            Parcours connus
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
            Itinéraires officiels balisés repérés autour de la zone chargée
            (IGN BD TOPO et OpenStreetMap, hors escalade). Chargez-en un comme
            base, puis modifiez-le librement sur la carte.
          </p>
        </div>
        {loading && (
          <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted-foreground" />
        )}
      </div>

      {routes.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {loading
            ? "Recherche des parcours connus…"
            : !networkLoaded
            ? "Chargez les sentiers de la zone : les itinéraires officiels connus apparaîtront ici."
            : "Aucun itinéraire officiel nommé autour de la zone. Déplacez la carte ou zoomez, puis rechargez les sentiers."}
        </p>
      ) : (
        <ul
          className="max-h-72 space-y-2 overflow-y-auto pr-1"
          aria-label="Parcours connus disponibles"
        >
          {routes.map((route) => (
            <li
              key={route.id}
              className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/30 p-2.5"
            >
              <div className="min-w-0">
                <p
                  id={`known-route-${route.id}`}
                  className="truncate text-sm font-semibold"
                >
                  {route.name}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  <span>{formatKm(route.distanceM)} de sentier balisé</span>
                  {route.pieces.length > 1 && (
                    <span> · {route.pieces.length} tronçons</span>
                  )}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 shrink-0 text-xs"
                aria-describedby={`known-route-${route.id}`}
                onClick={() => onLoad(route)}
              >
                <RouteIcon className="h-3.5 w-3.5" />
                Charger ce parcours
              </Button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
