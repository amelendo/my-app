// Écrans plein cadre de la détection de chute : compte à rebours annulable
// puis alerte (SMS envoyé ou en attente de réseau) avec appel 112 possible.
import { useEffect, useState } from "react";
import { Phone, ShieldAlert } from "lucide-react";
import { countdownSecondsLeft } from "@/core/fall";
import type { EmergencyAlert } from "@/lib/nativePlugin";

interface FallCountdownOverlayProps {
  sinceMs: number;
  countdownS: number;
  onCancel: () => void;
}

export function FallCountdownOverlay({
  sinceMs,
  countdownS,
  onCancel,
}: FallCountdownOverlayProps) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(id);
  }, []);
  const left = countdownSecondsLeft(sinceMs + countdownS * 1000, now);

  return (
    <div
      className="fixed inset-0 z-[300] flex flex-col items-center justify-center gap-4 bg-gradient-to-br from-red-600 via-red-700 to-red-900 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))] text-center text-white"
      role="alertdialog"
      aria-label="Chute détectée"
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15 shadow-lift">
        <ShieldAlert className="h-8 w-8" />
      </span>
      <p className="text-2xl font-bold tracking-tight">Chute détectée ?</p>
      <p
        className="text-6xl font-bold tabular-nums drop-shadow-lg"
        aria-live="polite"
      >
        {left}
      </p>
      <p className="max-w-sm text-base font-medium">
        {left > 0
          ? `Alerte SMS au contact d'urgence dans ${left} s.`
          : "Envoi de l'alerte…"}
      </p>
      <p className="max-w-sm text-sm text-white/80">
        Si vous pouvez lire ceci, vous êtes en sécurité : annulez l'alerte.
      </p>
      <button
        type="button"
        onClick={onCancel}
        className="mt-2 min-h-[52px] w-full max-w-sm rounded-2xl bg-white px-6 py-4 text-lg font-bold text-red-700 shadow-lift transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
      >
        Je vais bien — Annuler
      </button>
    </div>
  );
}

interface EmergencyAlertOverlayProps {
  alert: EmergencyAlert;
  onDismiss: () => void;
}

export function EmergencyAlertOverlay({
  alert,
  onDismiss,
}: EmergencyAlertOverlayProps) {
  const contact = alert.contact.replace(/[^\d+]/g, "");
  const status = alert.sent
    ? `SMS envoyé à ${alert.contact}.`
    : alert.queued
    ? `SMS en attente de réseau : il sera envoyé à ${alert.contact} dès que possible.`
    : `SMS non envoyé à ${alert.contact}. Prévenez-le manuellement.`;

  return (
    <div
      className="fixed inset-0 z-[300] flex flex-col justify-center gap-4 overflow-y-auto bg-gradient-to-b from-[#7f1d1d] to-red-950 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))] text-white"
      role="alertdialog"
      aria-label="Alerte chute"
    >
      <p className="text-center text-2xl font-bold tracking-tight">
        ⚠ Alerte chute
      </p>
      <p className="mx-auto max-w-md text-center text-sm font-medium text-white/90">
        {status}
      </p>
      <pre className="mx-auto w-full max-w-md whitespace-pre-wrap rounded-2xl border border-white/10 bg-black/25 p-3.5 text-xs leading-relaxed">
        {alert.message}
      </pre>
      <a
        href="tel:112"
        className="mx-auto flex min-h-[56px] w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-white px-5 py-4 text-lg font-bold text-red-700 shadow-lift transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-white/50"
      >
        <Phone className="h-5 w-5" />
        Appeler le 112
      </a>
      {contact && (
        <a
          href={`sms:${contact}?body=${encodeURIComponent(alert.message)}`}
          className="mx-auto block w-full max-w-md rounded-2xl border border-white/15 bg-white/10 px-5 py-3 text-center font-semibold"
        >
          Envoyer un SMS manuel à {alert.contact}
        </a>
      )}
      <button
        type="button"
        onClick={onDismiss}
        className="mx-auto min-h-[48px] w-full max-w-md rounded-2xl border border-white/40 px-5 py-3 font-medium"
      >
        Je vais bien / Fermer l'alerte
      </button>
    </div>
  );
}
