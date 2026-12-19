// Liste des portions du parcours : sélection, signalements et légende carte.
import { CheckCheck, RotateCcw, ShieldAlert, Signpost } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { PieceAssessment, PieceReview } from "@/core/routeQuality";
import { cn } from "@/lib/utils";
import {
  CATEGORY_LABELS,
  CATEGORY_SWATCH,
  formatMeters,
  STATUS_TONE,
  statusLabel,
  TONE_CLASS,
} from "@/components/planner/routeLabels";

export function RouteLegend() {
  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1.5 text-[11px] text-muted-foreground">
      {(
        [
          "official",
          "path",
          "road",
          "scout",
          "acknowledged",
          "forbidden",
        ] as const
      ).map((category) => (
        <span key={category} className="inline-flex items-center gap-1.5">
          <span
            className={cn(
              "h-1 w-4 rounded-full",
              CATEGORY_SWATCH[category],
              (category === "scout" || category === "forbidden") &&
                "opacity-80"
            )}
          />
          {CATEGORY_LABELS[category]}
        </span>
      ))}
    </div>
  );
}

interface PieceListProps {
  assessments: PieceAssessment[];
  selectedIndex: number | null;
  onSelect: (index: number | null) => void;
  onReview: (index: number, flag: keyof PieceReview, value: boolean) => void;
  onClearReview: (index: number) => void;
}

function ReviewPanel({
  assessment,
  onReview,
  onClear,
}: {
  assessment: PieceAssessment;
  onReview: (flag: keyof PieceReview, value: boolean) => void;
  onClear: () => void;
}) {
  const { review } = assessment;
  const hasFlags = Object.values(review).some(Boolean);
  const flagButton = (
    flag: keyof PieceReview,
    label: string,
    activeClass: string
  ) => {
    const active = review[flag] === true;
    return (
      <Button
        type="button"
        size="sm"
        variant={active ? "default" : "outline"}
        aria-pressed={active}
        className={cn("h-9 text-xs", active && activeClass)}
        onClick={() => onReview(flag, !active)}
      >
        {label}
      </Button>
    );
  };

  return (
    <Card className="space-y-3 border-accent/40 p-4">
      <div>
        <p className="text-sm font-semibold">
          Portion {assessment.index + 1} · {assessment.piece.name ?? "Sans nom"}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Signalez ce que vous connaissez de cette portion. Un accès interdit
          bloque toujours le parcours.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {flagButton(
          "forbidden",
          "Accès interdit",
          "bg-destructive text-destructive-foreground hover:bg-destructive/90"
        )}
        {flagButton(
          "uncertain",
          "Accès incertain",
          "bg-sky-600 text-white hover:bg-sky-700"
        )}
        {flagButton(
          "scout",
          "À reconnaître",
          "bg-amber-500 text-slate-950 hover:bg-amber-400"
        )}
        {assessment.needsScout &&
          flagButton(
            "acknowledged",
            "Reconnu",
            "bg-emerald-600 text-white hover:bg-emerald-700"
          )}
      </div>
      {assessment.needsScout && (
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <CheckCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
          « Reconnu » confirme que vous avez parcouru cette portion : le parcours
          devient faisable, mais reste non proposable tant qu'une portion est peu
          fréquentée ou incertaine.
        </p>
      )}
      {hasFlags && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 px-2 text-xs text-muted-foreground"
          onClick={onClear}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Effacer les signalements
        </Button>
      )}
    </Card>
  );
}

export default function PieceList({
  assessments,
  selectedIndex,
  onSelect,
  onReview,
  onClearReview,
}: PieceListProps) {
  if (assessments.length === 0) {
    return (
      <Card className="flex items-start gap-3 p-4">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent/15 text-accent-ink">
          <Signpost className="h-5 w-5" />
        </span>
        <div>
          <p className="font-semibold">Construisez votre parcours</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Chargez les sentiers autour de la carte, puis cliquez sur les chemins
            pour poser vos points d'étape. Le parcours suit toujours les sentiers
            connus, jamais une ligne droite.
          </p>
        </div>
      </Card>
    );
  }

  const selected =
    selectedIndex !== null ? assessments[selectedIndex] : undefined;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">
          Portions du parcours ({assessments.length})
        </h2>
        <span className="text-xs text-muted-foreground">
          Touchez pour signaler
        </span>
      </div>
      <ol className="space-y-2">
        {assessments.map((a) => {
          const selectedRow = selectedIndex === a.index;
          return (
            <li key={a.index}>
              <button
                type="button"
                onClick={() => onSelect(selectedRow ? null : a.index)}
                aria-pressed={selectedRow}
                className={cn(
                  "flex w-full items-start gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selectedRow
                    ? "border-accent ring-1 ring-accent/40"
                    : "border-border hover:border-accent/50"
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white",
                    CATEGORY_SWATCH[a.category]
                  )}
                >
                  {a.index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-semibold">
                      {a.piece.name ??
                        (a.piece.kind === "official"
                          ? "Sentier balisé"
                          : a.piece.kind === "path"
                          ? "Chemin"
                          : "Route / piste")}
                    </span>
                    <span
                      className={cn(
                        "rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                        TONE_CLASS[STATUS_TONE[a.status]]
                      )}
                    >
                      {statusLabel(a.status, a.piece.kind)}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">
                    {formatMeters(a.distanceM)}
                    {a.reasons.length > 0
                      ? ` · ${a.reasons.join(" · ")}`
                      : ""}
                  </span>
                </span>
                {a.status === "forbidden" && (
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
                )}
              </button>
            </li>
          );
        })}
      </ol>
      {selected && (
        <ReviewPanel
          assessment={selected}
          onReview={(flag, value) => onReview(selected.index, flag, value)}
          onClear={() => onClearReview(selected.index)}
        />
      )}
    </div>
  );
}
