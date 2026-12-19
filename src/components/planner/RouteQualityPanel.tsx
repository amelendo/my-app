// Panneau de contrôle qualité : niveau, statistiques, blocages et actions
// (faire le parcours, proposer, enregistrer, exporter en GPX).
import {
  AlertTriangle,
  BadgeCheck,
  Download,
  Footprints,
  Save,
  ShieldCheck,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import type { RouteQuality } from "@/core/routeQuality";
import type { RouteStatus } from "@/core/routeDraft";
import { cn } from "@/lib/utils";
import {
  formatKm,
  formatMeters,
  LEVEL_LABELS,
  TONE_CLASS,
} from "@/components/planner/routeLabels";

interface RouteQualityPanelProps {
  quality: RouteQuality;
  status: RouteStatus;
  saving: boolean;
  hasRoute: boolean;
  onSaveDraft: () => void;
  onPropose: () => void;
  onStart: () => void;
  onExport: () => void;
}

function levelExplanation(quality: RouteQuality): string {
  if (quality.level === "empty") {
    return "Placez au moins deux points sur les sentiers pour créer un parcours.";
  }
  if (quality.level === "blocked") {
    return "Le parcours ne peut ni être fait ni être proposé tant que des blocages subsistent.";
  }
  if (quality.level === "to_scout") {
    const toScoutM = quality.toScout.reduce((sum, a) => sum + a.distanceM, 0);
    return `${quality.toScout.length} portion${
      quality.toScout.length > 1 ? "s" : ""
    } à reconnaître (${formatMeters(
      toScoutM
    )}). Marquez-les « Reconnu » après les avoir parcourues, ou retirez-les, pour pouvoir faire le parcours.`;
  }
  if (quality.level === "can_do") {
    return "Les portions à reconnaître ont été confirmées : le parcours peut être fait, mais il contient encore des passages peu fréquentés ou incertains et ne peut pas être proposé.";
  }
  return "Toutes les portions sont sur des sentiers connus et sans accès incertain : le parcours peut être fait et proposé.";
}

export default function RouteQualityPanel({
  quality,
  status,
  saving,
  hasRoute,
  onSaveDraft,
  onPropose,
  onStart,
  onExport,
}: RouteQualityPanelProps) {
  const badge = LEVEL_LABELS[quality.level];
  const chips: string[] = [];
  if (quality.totalM > 0) chips.push(`Distance : ${formatKm(quality.totalM)}`);
  if (quality.officialM > 0) chips.push(`Balisé : ${formatMeters(quality.officialM)}`);
  if (quality.pathM > 0) chips.push(`Chemins : ${formatMeters(quality.pathM)}`);
  if (quality.roadM > 0) chips.push(`Routes : ${formatMeters(quality.roadM)}`);
  if (quality.scoutM > 0) chips.push(`À reconnaître : ${formatMeters(quality.scoutM)}`);
  if (quality.forbiddenM > 0)
    chips.push(`Interdit : ${formatMeters(quality.forbiddenM)}`);

  return (
    <Card className="space-y-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent/15 text-accent-ink">
            <ShieldCheck className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold tracking-tight">Contrôle qualité</h2>
            <p className="text-xs text-muted-foreground">
              Obligatoire avant de faire ou de proposer un parcours
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {status === "proposed" && (
            <span className="rounded-md bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
              Proposé
            </span>
          )}
          <span
            className={cn(
              "rounded-md px-2 py-1 text-[11px] font-semibold",
              TONE_CLASS[badge.tone]
            )}
          >
            {badge.label}
          </span>
        </div>
      </div>

      <p className="text-sm text-muted-foreground">{levelExplanation(quality)}</p>

      {quality.hardBlockers.length > 0 && (
        <ul className="space-y-1.5 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          {quality.hardBlockers.map((blocker) => (
            <li key={blocker} className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{blocker}</span>
            </li>
          ))}
        </ul>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <span
              key={chip}
              className="rounded-lg bg-muted px-2 py-1 text-xs font-medium tabular-nums"
            >
              {chip}
            </span>
          ))}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Button
          type="button"
          size="sm"
          className="h-10"
          disabled={!quality.canDo}
          title={
            quality.canDo
              ? "Lancer la navigation sur ce parcours"
              : "Contrôle qualité non satisfait"
          }
          onClick={onStart}
        >
          <Footprints className="h-4 w-4" />
          Faire ce parcours
        </Button>
        <Button
          type="button"
          size="sm"
          variant="accent"
          className="h-10"
          disabled={!quality.canPropose}
          title={
            quality.canPropose
              ? "Enregistrer comme parcours proposé dans la bibliothèque"
              : "Contrôle qualité complet exigé (aucune portion à reconnaître)"
          }
          onClick={onPropose}
        >
          <BadgeCheck className="h-4 w-4" />
          Proposer
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-10"
          disabled={!hasRoute || saving}
          onClick={onSaveDraft}
        >
          <Save className="h-4 w-4" />
          Enregistrer
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-10"
          disabled={!hasRoute}
          onClick={onExport}
        >
          <Download className="h-4 w-4" />
          Exporter GPX
        </Button>
      </div>

      <div className="space-y-1 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground">
        <p>
          « Proposer » exige un contrôle qualité complet : le parcours est
          enregistré comme proposé dans la bibliothèque locale ; exportez son GPX
          pour le partager.
        </p>
        <p>
          La faible fréquentation est <strong>estimée</strong> à partir des
          données ouvertes (chemin informel, sans nom, visibilité mauvaise,
          itinéraire alpin exigeant) et de vos signalements : aucune donnée de
          comptage réelle n'est disponible.
        </p>
      </div>
    </Card>
  );
}
