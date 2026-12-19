// Ligne d'un réglage Android : icône, titre, état OK / à régler, détail.
import type { ReactNode } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const OK_TEXT = "text-sm text-success";
export const WARN_TEXT = "text-sm text-warning";

export function PermissionRow({
  icon,
  title,
  ok,
  children,
}: {
  icon: ReactNode;
  title: string;
  ok: boolean;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "space-y-2 rounded-2xl border p-3.5 transition-colors",
        ok
          ? "border-success/30 bg-success/[0.06]"
          : "border-warning/40 bg-warning/[0.06]"
      )}
    >
      <div className="flex items-center gap-2 text-sm font-semibold">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-card shadow-sm">
          {icon}
        </span>
        <span className="flex-1">{title}</span>
        {ok ? (
          <CheckCircle2
            className="h-5 w-5 text-success"
            aria-label="Réglage OK"
          />
        ) : (
          <AlertTriangle
            className="h-5 w-5 text-warning"
            aria-label="À régler"
          />
        )}
      </div>
      {children}
    </div>
  );
}
