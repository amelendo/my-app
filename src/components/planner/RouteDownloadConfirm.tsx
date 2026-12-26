// Confirmation avant de télécharger un parcours dont le contrôle qualité est
// incomplet : l'utilisateur reste maître de naviguer malgré l'avertissement.
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface RouteDownloadConfirmProps {
  warning: string;
  compact?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export default function RouteDownloadConfirm({
  warning,
  compact = false,
  onConfirm,
  onCancel,
}: RouteDownloadConfirmProps) {
  const small = compact ? "text-xs" : "";
  return (
    <div
      role="alert"
      className={`space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 ${
        compact ? "text-xs" : "text-sm"
      }`}
    >
      <p className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>{warning}</span>
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          className={`h-9 ${small}`}
          onClick={onConfirm}
        >
          Télécharger quand même
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className={`h-9 ${small}`}
          onClick={onCancel}
        >
          Annuler
        </Button>
      </div>
    </div>
  );
}
