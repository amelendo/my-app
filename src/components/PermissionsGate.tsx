// Écran d'autorisations Android affiché avant la première course.
import { useCallback, useEffect, useRef, useState } from "react";
import { ShieldCheck, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import PermissionSteps, {
  type RunPermissionAction,
} from "@/components/permissions/PermissionSteps";
import { canStartCourse, type NativeStatus } from "@/core/nativeStatus";
import { trailNative } from "@/lib/nativePlugin";
import { errorMessage } from "@/utils/errorMessage";

interface PermissionsGateProps {
  onClose: () => void;
  onStart: () => void;
  onStatus?: (status: NativeStatus | null) => void;
}

const PermissionsGate = ({
  onClose,
  onStart,
  onStatus,
}: PermissionsGateProps) => {
  const [status, setStatus] = useState<NativeStatus | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const statusCallback = useRef(onStatus);
  statusCallback.current = onStatus;

  const refresh = useCallback(async () => {
    const native = trailNative();
    if (!native) return;
    try {
      const next = await native.getStatus();
      setStatus(next);
      statusCallback.current?.(next);
    } catch (err) {
      console.warn("Lecture des autorisations impossible :", err);
    }
  }, []);

  // Au retour des réglages Android, l'état est relu automatiquement.
  useEffect(() => {
    void refresh();
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [refresh]);

  const run: RunPermissionAction = (label, action) => {
    const native = trailNative();
    if (!native) return;
    setBusy(label);
    void action(native)
      .catch((err) => toast.error(errorMessage(err, "Action impossible")))
      .finally(() => {
        setBusy(null);
        void refresh();
      });
  };

  const disabled = busy !== null || status === null;

  return (
    <div
      className="fixed inset-0 z-[200] overflow-y-auto bg-background/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="permissions-title"
    >
      <div className="flex min-h-full items-start justify-center p-4 sm:items-center">
        <Card className="my-4 w-full max-w-md space-y-4 p-5 shadow-lift animate-rise-in sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-accent/15 text-accent-ink">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="permissions-title" className="text-lg font-bold tracking-tight">
                Avant votre première course
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Trois réglages Android permettent au GPS de continuer écran
                éteint, téléphone dans le sac.
              </p>
            </div>
            <button
              onClick={onClose}
              aria-label="Fermer"
              className="-mr-1 rounded-full p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <PermissionSteps status={status} disabled={disabled} run={run} />

          {busy && (
            <p className="text-center text-xs text-muted-foreground">
              En attente de votre choix…
            </p>
          )}

          {status && !canStartCourse(status) ? (
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              La position précise et la localisation activée sont obligatoires
              pour démarrer la course.
            </p>
          ) : status ? (
            <p className="text-sm text-muted-foreground">
              Vous pourrez revoir ces réglages plus tard depuis l'écran de
              départ.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Vérification des autorisations…
            </p>
          )}

          <div className="flex flex-col gap-2">
            <Button
              size="lg"
              onClick={onStart}
              disabled={!status || !canStartCourse(status)}
              className="w-full"
            >
              Démarrer la course
            </Button>
            <Button variant="ghost" onClick={onClose} className="w-full">
              Plus tard
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
};

export default PermissionsGate;
