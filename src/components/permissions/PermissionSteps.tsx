// Les trois réglages Android expliqués : position, notification, batterie.
import { Bell, BatteryCharging, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { NativeStatus } from "@/core/nativeStatus";
import type { TrailNativePlugin } from "@/lib/nativePlugin";
import { OK_TEXT, PermissionRow, WARN_TEXT } from "./PermissionRow";

export type RunPermissionAction = (
  label: string,
  action: (native: TrailNativePlugin) => Promise<unknown>
) => void;

interface PermissionStepsProps {
  status: NativeStatus | null;
  disabled: boolean;
  run: RunPermissionAction;
}

const Checking = () => (
  <p className="text-sm text-muted-foreground">Vérification…</p>
);

const PermissionSteps = ({ status, disabled, run }: PermissionStepsProps) => {
  const locationOk = Boolean(
    status && status.location === "precise" && status.locationEnabled
  );
  const notificationsOk = status?.notifications === "granted";
  const batteryOk = Boolean(status?.batteryUnrestricted);

  return (
    <>
      <PermissionRow
        icon={<MapPin className="h-4 w-4 text-accent-ink" />}
        title="Position précise"
        ok={locationOk}
      >
        {!status ? (
          <Checking />
        ) : (
          <>
            {status.location === "precise" ? (
              <p className={OK_TEXT}>Position précise autorisée.</p>
            ) : status.location === "approximate" ? (
              <p className={WARN_TEXT}>
                Position approximative uniquement (plusieurs centaines de
                mètres). Un trail exige la position précise (environ 5 m).
              </p>
            ) : (
              <p className={WARN_TEXT}>
                Localisation refusée. Sans elle, aucune sortie ne peut être
                enregistrée.
              </p>
            )}
            {!status.locationEnabled && (
              <p className={WARN_TEXT}>
                La localisation du téléphone est désactivée. Activez-la pour
                enregistrer votre trace.
              </p>
            )}
            {!locationOk && (
              <div className="flex flex-wrap gap-2">
                {status.location !== "precise" && (
                  <Button
                    size="sm"
                    disabled={disabled}
                    onClick={() => run("location", (p) => p.requestLocation())}
                  >
                    {status.location === "denied"
                      ? "Autoriser la localisation"
                      : "Redemander la position précise"}
                  </Button>
                )}
                {!status.locationEnabled && (
                  <Button
                    size="sm"
                    disabled={disabled}
                    onClick={() =>
                      run("location-settings", (p) => p.openLocationSettings())
                    }
                  >
                    Activer la localisation
                  </Button>
                )}
                {status.location !== "precise" && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={disabled}
                    onClick={() =>
                      run("app-settings", (p) => p.openAppSettings())
                    }
                  >
                    Ouvrir les réglages
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </PermissionRow>

      <PermissionRow
        icon={<Bell className="h-4 w-4 text-accent-ink" />}
        title="Notifications"
        ok={notificationsOk}
      >
        {!status ? (
          <Checking />
        ) : notificationsOk ? (
          <p className={OK_TEXT}>
            Notifications autorisées : le suivi reste visible en arrière-plan.
          </p>
        ) : (
          <>
            <p className={WARN_TEXT}>
              Notifications refusées. Android n'affichera pas la notification du
              suivi en arrière-plan.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                disabled={disabled}
                onClick={() =>
                  run("notifications", (p) => p.requestNotifications())
                }
              >
                Autoriser les notifications
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={disabled}
                onClick={() =>
                  run("notification-settings", (p) => p.openAppSettings())
                }
              >
                Ouvrir les réglages
              </Button>
            </div>
          </>
        )}
      </PermissionRow>

      <PermissionRow
        icon={<BatteryCharging className="h-4 w-4 text-accent-ink" />}
        title="Optimisation de batterie"
        ok={batteryOk}
      >
        {!status ? (
          <Checking />
        ) : batteryOk ? (
          <p className={OK_TEXT}>
            Optimisation de batterie désactivée pour Trail Navigator.
          </p>
        ) : (
          <>
            <p className={WARN_TEXT}>
              L'optimisation de batterie peut arrêter le GPS écran éteint.
              Choisissez « Sans restriction » pour Trail Navigator.
            </p>
            <Button
              size="sm"
              disabled={disabled}
              onClick={() =>
                run("battery-settings", (p) => p.openBatterySettings())
              }
            >
              Ouvrir les réglages de batterie
            </Button>
          </>
        )}
      </PermissionRow>
    </>
  );
};

export default PermissionSteps;
