// Libellés et formats partagés par les composants du planificateur.
import type {
  PieceStatus,
  RouteLevel,
  RouteMapCategory,
} from "@/core/routeQuality";
import type { TrailKind } from "@/core/trailNetwork";

export function formatMeters(m: number): string {
  return `${Math.round(m).toLocaleString("fr-FR")} m`;
}

export function formatKm(m: number): string {
  return `${(m / 1000).toLocaleString("fr-FR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })} km`;
}

export function kindLabel(kind: TrailKind): string {
  if (kind === "official") return "Sentier balisé";
  if (kind === "path") return "Chemin";
  return "Route / piste";
}

export function statusLabel(status: PieceStatus, kind: TrailKind): string {
  if (status === "forbidden") return "Interdit";
  if (status === "scout") return "À reconnaître";
  if (status === "acknowledged") return "Reconnu";
  return kindLabel(kind);
}

export const CATEGORY_LABELS: Record<RouteMapCategory, string> = {
  official: "Sentier balisé",
  path: "Chemin",
  road: "Route / piste",
  scout: "À reconnaître",
  acknowledged: "Reconnu",
  forbidden: "Accès interdit",
};

export const CATEGORY_SWATCH: Record<RouteMapCategory, string> = {
  official: "bg-[#ff5a1f]",
  path: "bg-[#16a34a]",
  road: "bg-[#2563eb]",
  scout: "bg-[#f59e0b]",
  acknowledged: "bg-[#0d9488]",
  forbidden: "bg-[#dc2626]",
};

export const STATUS_TONE: Record<
  PieceStatus,
  "muted" | "warn" | "ok" | "danger"
> = {
  ok: "ok",
  scout: "warn",
  acknowledged: "ok",
  forbidden: "danger",
};

export const LEVEL_LABELS: Record<
  RouteLevel,
  { label: string; tone: "muted" | "warn" | "info" | "success" | "danger" }
> = {
  empty: { label: "Parcours vide", tone: "muted" },
  blocked: { label: "Non conforme", tone: "danger" },
  to_scout: { label: "Portions à reconnaître", tone: "warn" },
  can_do: { label: "Faisable, pas encore proposable", tone: "info" },
  can_propose: { label: "Prêt à proposer", tone: "success" },
};

export const TONE_CLASS: Record<string, string> = {
  muted: "bg-muted text-muted-foreground",
  warn: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  info: "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  success: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  danger: "bg-destructive/15 text-destructive",
  ok: "bg-muted text-foreground",
};
