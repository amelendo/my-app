// Détection de chute : logique pure (message SMS d'alerte, validation du
// contact, compte à rebours). Le capteur et l'envoi sont dans le greffon Android.

export interface FallAlertInput {
  lat: number | null;
  lon: number | null;
  accuracyM: number | null;
  timeMs: number;
}

export const FALL_COUNTDOWN_S = 30;

const pad2 = (n: number) => String(n).padStart(2, "0");

/** Date locale lisible : « 17/12/2026 à 15:12 ». */
export function formatFallDate(timeMs: number): string {
  const d = new Date(timeMs);
  return (
    `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ` +
    `à ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
  );
}

/** SMS envoyé au contact d'urgence après le compte à rebours. */
export function buildFallSmsMessage(input: FallAlertInput): string {
  const when = formatFallDate(input.timeMs);
  const hasPosition =
    typeof input.lat === "number" &&
    typeof input.lon === "number" &&
    Number.isFinite(input.lat) &&
    Number.isFinite(input.lon);
  const lines = [
    "ALERTE CHUTE - Trail Navigator",
    `Chute détectée le ${when}.`,
  ];
  if (hasPosition) {
    const lat = input.lat as number;
    const lon = input.lon as number;
    const acc =
      typeof input.accuracyM === "number" && Number.isFinite(input.accuracyM)
        ? ` (±${Math.round(input.accuracyM)} m)`
        : "";
    lines.push(`Position : ${lat.toFixed(5)}, ${lon.toFixed(5)}${acc}`);
    lines.push(`Carte : https://maps.google.com/?q=${lat.toFixed(5)},${lon.toFixed(5)}`);
  } else {
    lines.push("Position : indisponible (GPS perdu).");
  }
  lines.push("Je ne réponds pas à l'alerte. Prévenez les secours (112).");
  return lines.join("\n");
}

/** Numéro de téléphone plausible : 6 à 15 chiffres, indicatif + accepté. */
export function isValidPhoneNumber(raw: string): boolean {
  const cleaned = raw.replace(/[\s.\-()]/g, "");
  return /^\+?\d{6,15}$/.test(cleaned);
}

/** Secondes restantes (arrondi au-dessus) avant l'envoi de l'alerte. */
export function countdownSecondsLeft(deadlineMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((deadlineMs - nowMs) / 1000));
}
