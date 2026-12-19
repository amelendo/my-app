// Réglage de la détection de chute (Android) : contact d'urgence et activation.
// Désactivée par défaut, jamais imposée.
import { ShieldAlert } from "lucide-react";
import { isValidPhoneNumber } from "@/core/fall";
import { cn } from "@/lib/utils";
import type { FallPrefs } from "@/lib/fallPrefs";
import type { SmsPermission } from "@/lib/nativePlugin";

interface FallSettingsProps {
  prefs: FallPrefs;
  onChange: (prefs: FallPrefs) => void;
  smsPermission: SmsPermission | null;
  onRequestSms: () => Promise<SmsPermission | null>;
}

const FallSettings = ({
  prefs,
  onChange,
  smsPermission,
  onRequestSms,
}: FallSettingsProps) => {
  const validContact = isValidPhoneNumber(prefs.contact);

  return (
    <section className="space-y-2 rounded-xl border border-border/70 bg-muted/30 p-2.5">
      <p className="flex items-center gap-1.5 text-xs font-semibold">
        <ShieldAlert className="h-3.5 w-3.5 text-accent-ink" />
        Détection de chute (option)
      </p>
      <input
        type="tel"
        inputMode="tel"
        placeholder="Contact d'urgence : 06 12 34 56 78"
        value={prefs.contact}
        onChange={(e) => onChange({ ...prefs, contact: e.target.value })}
        aria-label="Numéro du contact d'urgence"
        className="h-9 w-full rounded-lg border border-input bg-background px-2.5 text-xs shadow-sm focus:outline-none focus:ring-2 focus:ring-ring"
      />
      <label
        className={cn(
          "flex items-start gap-2 rounded-lg px-1 py-0.5 text-xs",
          validContact ? "cursor-pointer" : "opacity-60"
        )}
      >
        <input
          type="checkbox"
          className="mt-0.5"
          checked={prefs.enabled}
          disabled={!validContact}
          onChange={(e) => {
            const enabled = e.target.checked;
            onChange({ ...prefs, enabled });
            if (enabled) void onRequestSms();
          }}
        />
        <span>
          Activer en course (compte à rebours de 30 s pour annuler avant
          l'envoi du SMS)
        </span>
      </label>
      {prefs.enabled && validContact && (
        <p
          className={cn(
            "text-[11px] leading-snug",
            smsPermission === "denied"
              ? "text-destructive"
              : "text-muted-foreground"
          )}
        >
          {smsPermission === "denied"
            ? "SMS refusé : l'alerte restera affichée dans l'application (autorisez les SMS dans les réglages Android)."
            : smsPermission === "granted"
            ? "SMS autorisé. Aucun appel n'est passé automatiquement."
            : "L'autorisation SMS sera demandée au démarrage de la course."}
        </p>
      )}
      <p className="text-[11px] leading-snug text-muted-foreground">
        Seuils prudents (chute libre, impact, puis 8 s d'immobilité). Après une
        chute, ouvrez l'écran d'urgence pour appeler le 112.
      </p>
    </section>
  );
};

export default FallSettings;
