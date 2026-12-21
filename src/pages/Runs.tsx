// src/pages/Runs.tsx — liste des sorties enregistrées sur le compte.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  CalendarDays,
  Download,
  Loader2,
  Mountain,
  Route,
  Timer,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { totalsFor } from "@/core/runStats";
import { listRuns, getRun, deleteRun, type RunRecord } from "@/lib/runs";
import { listPendingRuns, type PendingRun } from "@/lib/trackStore";
import { RUNS_SYNCED_EVENT } from "@/lib/pendingRuns";
import { useAuth } from "@/hooks/useAuth";
import { exportToGpx } from "@/utils/exportGpx";
import { toast } from "sonner";
import { errorMessage } from "@/utils/errorMessage";

function formatDuration(s: number | null): string {
  if (!s) return "—";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0
    ? `${h}h${String(m).padStart(2, "0")}`
    : `${m}:${String(sec).padStart(2, "0")}`;
}

function formatDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const chip =
  "inline-flex items-center gap-1 rounded-lg bg-muted px-2 py-1 text-xs font-medium tabular-nums";

const Runs = () => {
  const [runs, setRuns] = useState<RunRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<PendingRun[]>([]);
  const { user } = useAuth();

  const refresh = () => {
    setLoading(true);
    listPendingRuns()
      .then(setPending)
      .catch((e) => console.warn("Sorties en attente illisibles :", e));
    listRuns()
      .then(setRuns)
      .catch((e) => toast.error(errorMessage(e, "Chargement impossible")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    refresh();
    window.addEventListener(RUNS_SYNCED_EVENT, refresh);
    return () => window.removeEventListener(RUNS_SYNCED_EVENT, refresh);
  }, []);

  // Les sorties faites avec un autre compte ne sont pas montrées ici.
  const myPending = pending.filter((p) => !p.userId || p.userId === user?.id);
  const totals = totalsFor([
    ...runs.map((r) => ({
      distanceKm: r.distance_km,
      elevationM: r.elevation_m,
      durationS: r.duration_s,
    })),
    ...myPending.map((p) => ({
      distanceKm: p.run.distanceKm,
      elevationM: p.run.elevationM,
      durationS: p.run.durationS,
    })),
  ]);

  const handleExport = async (id: string, name: string | null) => {
    try {
      const run = await getRun(id);
      if (!run?.points?.length) {
        toast.error("Cette sortie ne contient pas de tracé.");
        return;
      }
      const label = name ?? "sortie";
      await exportToGpx(
        run.points,
        label.replace(/\s+/g, "_"),
        label
      );
    } catch (e) {
      toast.error(errorMessage(e, "Export impossible"));
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Supprimer cette sortie ?")) return;
    try {
      await deleteRun(id);
      setRuns((r) => r.filter((x) => x.id !== id));
      toast.success("Sortie supprimée.");
    } catch (e) {
      toast.error(errorMessage(e, "Suppression impossible"));
    }
  };

  return (
    <main className="container mx-auto max-w-2xl px-4 pb-16 pt-8">
      <div className="mb-6">
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-accent-ink">
          Carnet de route
        </p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight">Mes sorties</h1>
      </div>

      {!loading && totals.count > 0 && (
        <div className="mb-6 grid grid-cols-3 gap-2 sm:gap-3">
          <Card className="p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <Route className="h-3.5 w-3.5 text-accent-ink" />
              Sorties
            </p>
            <p className="mt-1.5 text-xl font-bold tabular-nums">
              {totals.count}
            </p>
          </Card>
          <Card className="p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <TrendingUp className="h-3.5 w-3.5 text-success" />
              Distance
            </p>
            <p className="mt-1.5 truncate text-xl font-bold tabular-nums">
              {totals.distanceKm.toLocaleString("fr-FR", {
                maximumFractionDigits: 1,
              })}{" "}
              <span className="text-sm font-semibold text-muted-foreground">
                km
              </span>
            </p>
          </Card>
          <Card className="p-3">
            <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              <Mountain className="h-3.5 w-3.5 text-accent-ink" />
              D+
            </p>
            <p className="mt-1.5 truncate text-xl font-bold tabular-nums">
              {Math.round(totals.elevationM).toLocaleString("fr-FR")}{" "}
              <span className="text-sm font-semibold text-muted-foreground">
                m
              </span>
            </p>
          </Card>
        </div>
      )}

      {myPending.length > 0 && (
        <section className="mb-6 space-y-2.5">
          <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            En attente d'envoi
          </h2>
          {myPending.map(({ id, run }) => (
            <Card
              key={id}
              className="flex items-center justify-between gap-3 border-accent/40 bg-accent/[0.06] p-4"
            >
              <div className="min-w-0">
                <p className="truncate font-semibold">{run.name}</p>
                <p className="text-xs text-muted-foreground">
                  Sur ce téléphone, en attente d'envoi
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <span className={chip}>
                    {run.distanceKm.toFixed(2)} km
                  </span>
                  <span className={chip}>
                    {Math.round(run.elevationM)} m D+
                  </span>
                  <span className={chip}>{formatDuration(run.durationS)}</span>
                </div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                onClick={() =>
                  exportToGpx(
                    run.points,
                    run.name.replace(/\s+/g, "_"),
                    run.name
                  )
                }
                aria-label="Exporter en GPX"
              >
                <Download className="h-4 w-4" />
              </Button>
            </Card>
          ))}
        </section>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Chargement des sorties">
          {[0, 1, 2].map((i) => (
            <Card key={i} className="h-24 animate-pulse bg-muted/60" />
          ))}
        </div>
      ) : runs.length === 0 && myPending.length > 0 ? null : runs.length === 0 ? (
        <Card className="flex flex-col items-center gap-4 p-10 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-accent/15 text-accent-ink">
            <Mountain className="h-8 w-8" />
          </span>
          <div>
            <p className="font-semibold">Aucune sortie pour l'instant</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Aucune sortie enregistrée pour l'instant.
            </p>
          </div>
          <Button asChild>
            <Link to="/">Démarrer une sortie</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {runs.map((run) => (
            <Card key={run.id} className="p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Mountain className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">
                      {run.name ?? "Sortie"}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarDays className="h-3.5 w-3.5" />
                      {formatDate(run.started_at)}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className={chip}>
                        <Route className="h-3.5 w-3.5 text-accent-ink" />
                        {(run.distance_km ?? 0).toFixed(2)} km
                      </span>
                      <span className={chip}>
                        <TrendingUp className="h-3.5 w-3.5 text-success" />
                        {Math.round(run.elevation_m ?? 0)} m D+
                      </span>
                      <span className={chip}>
                        <Timer className="h-3.5 w-3.5 text-muted-foreground" />
                        {formatDuration(run.duration_s)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 gap-0.5">
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleExport(run.id, run.name)}
                    aria-label="Exporter en GPX"
                  >
                    <Download className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    onClick={() => handleDelete(run.id)}
                    aria-label="Supprimer"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </main>
  );
};

export default Runs;
