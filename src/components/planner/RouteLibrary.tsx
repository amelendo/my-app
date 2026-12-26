// Bibliothèque locale des parcours créés : ouvrir, faire, exporter, supprimer.
import { useEffect, useState } from "react";
import {
  BadgeCheck,
  Download,
  Footprints,
  HardDriveDownload,
  Loader2,
  Pencil,
  Route as RouteIcon,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { SavedRoute } from "@/core/routeDraft";
import {
  analyzeRoute,
  buildGPXTrack,
  canDownloadRoute,
  routeDownloadWarning,
} from "@/core/routeQuality";
import { flattenLegs } from "@/core/routeRouter";
import { trackOptionsForRoute } from "@/lib/routeLaunch";
import { deleteRoute, listRoutes } from "@/lib/routeStore";
import { exportToGpx } from "@/utils/exportGpx";
import { errorMessage } from "@/utils/errorMessage";
import { cn } from "@/lib/utils";
import RouteDownloadConfirm from "@/components/planner/RouteDownloadConfirm";
import {
  formatKm,
  formatMeters,
  LEVEL_LABELS,
  TONE_CLASS,
} from "@/components/planner/routeLabels";

interface RouteLibraryProps {
  version: number;
  onOpen: (route: SavedRoute) => void;
  onStart: (route: SavedRoute) => void;
  onDownload: (route: SavedRoute) => void;
  onCreateNew: () => void;
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default function RouteLibrary({
  version,
  onOpen,
  onStart,
  onDownload,
  onCreateNew,
}: RouteLibraryProps) {
  const [routes, setRoutes] = useState<SavedRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    listRoutes()
      .then((list) => {
        if (!cancelled) setRoutes(list);
      })
      .catch((err) => {
        if (!cancelled) {
          toast.error(errorMessage(err, "Bibliothèque illisible."));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [version]);

  const handleExport = async (route: SavedRoute) => {
    try {
      const track = buildGPXTrack(
        route.name,
        flattenLegs(route.legs),
        trackOptionsForRoute(route)
      );
      await exportToGpx(
        track.points,
        route.name.replace(/\s+/g, "_"),
        route.name
      );
    } catch (err) {
      toast.error(errorMessage(err, "Export GPX impossible."));
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Supprimer ce parcours ?")) return;
    try {
      await deleteRoute(id);
      setRoutes((list) => list.filter((r) => r.id !== id));
      toast.success("Parcours supprimé.");
    } catch (err) {
      toast.error(errorMessage(err, "Suppression impossible."));
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Chargement de la bibliothèque…
      </div>
    );
  }

  if (routes.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-accent/15 text-accent-ink">
          <RouteIcon className="h-7 w-7" />
        </span>
        <div>
          <p className="font-semibold">Aucun parcours enregistré</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Créez un parcours dans l'onglet Planifier : il apparaîtra ici avec
            son statut de contrôle qualité.
          </p>
        </div>
        <Button type="button" variant="outline" onClick={onCreateNew}>
          <Pencil className="h-4 w-4" />
          Planifier un parcours
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-3">
      {routes.map((route) => {
        const pieces = flattenLegs(route.legs);
        const quality = analyzeRoute(pieces, route.reviews);
        const level = LEVEL_LABELS[quality.level];
        const warning = routeDownloadWarning(quality);
        return (
          <Card key={route.id} className="space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-semibold">{route.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Modifié le {formatDate(route.updatedAt)}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-medium tabular-nums">
                    {formatKm(quality.totalM)}
                  </span>
                  {route.elevation && (
                    <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-medium tabular-nums">
                      D+ {formatMeters(route.elevation.gainM)}
                    </span>
                  )}
                  <span className="rounded-md bg-muted px-2 py-1 text-[11px] font-medium">
                    {pieces.length} portion{pieces.length > 1 ? "s" : ""}
                  </span>
                  <span
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-semibold",
                      TONE_CLASS[level.tone]
                    )}
                  >
                    {level.label}
                  </span>
                </div>
              </div>
              <span
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold",
                  route.status === "proposed"
                    ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                    : "bg-muted text-muted-foreground"
                )}
              >
                {route.status === "proposed" ? (
                  <>
                    <BadgeCheck className="h-3.5 w-3.5" />
                    Proposé
                  </>
                ) : (
                  "Brouillon"
                )}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 text-xs"
                onClick={() => onOpen(route)}
              >
                <Pencil className="h-3.5 w-3.5" />
                Ouvrir
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-9 text-xs"
                disabled={!quality.canDo}
                title={
                  quality.canDo
                    ? "Lancer la navigation sur ce parcours"
                    : "Contrôle qualité non satisfait"
                }
                onClick={() => onStart(route)}
              >
                <Footprints className="h-3.5 w-3.5" />
                Faire
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="h-9 text-xs"
                disabled={!canDownloadRoute(quality)}
                title={
                  canDownloadRoute(quality)
                    ? "Télécharger sur le téléphone pour naviguer, même si le contrôle qualité n'est pas complet"
                    : "Parcours vide"
                }
                onClick={() => {
                  if (warning) setConfirmId(route.id);
                  else onDownload(route);
                }}
              >
                <HardDriveDownload className="h-3.5 w-3.5" />
                Télécharger
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-9 text-xs"
                onClick={() => void handleExport(route)}
              >
                <Download className="h-3.5 w-3.5" />
                GPX
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="ml-auto h-9 w-9"
                aria-label={`Supprimer ${route.name}`}
                onClick={() => void handleDelete(route.id)}
              >
                <Trash2 className="h-4 w-4 text-destructive" />
              </Button>
            </div>

            {confirmId === route.id && warning && (
              <RouteDownloadConfirm
                warning={warning}
                compact
                onConfirm={() => {
                  setConfirmId(null);
                  onDownload(route);
                }}
                onCancel={() => setConfirmId(null)}
              />
            )}
          </Card>
        );
      })}
    </div>
  );
}
