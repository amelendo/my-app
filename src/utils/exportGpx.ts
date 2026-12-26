import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { TrackPoint } from "./gpxParser";
import { distanceMeters } from "@/utils/navigation";

const GPX_NAMESPACE = "http://www.topografix.com/GPX/1/1";
const XSI_NAMESPACE = "http://www.w3.org/2001/XMLSchema-instance";
const GPX_SCHEMA_URL = "http://www.topografix.com/GPX/1/1/gpx.xsd";
const SITE_URL = "https://my-app-ochre-mu-84.vercel.app";
const TRACK_TYPE = "hiking";

/** Retire les caractères de contrôle interdits en XML 1.0. */
function stripInvalidXmlChars(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code === 0x09 || code === 0x0a || code === 0x0d || code >= 0x20) {
      out += ch;
    }
  }
  return out;
}

function escapeXml(text: string): string {
  return stripInvalidXmlChars(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Horodatage en ms, depuis un nombre ou une date déjà au format texte. */
function toTimeMs(time: TrackPoint["time"]): number | null {
  if (time === undefined || time === "") return null;
  const ms = Number(time);
  const date = new Date(Number.isNaN(ms) ? time : ms);
  const value = date.getTime();
  return Number.isNaN(value) ? null : value;
}

/** Durée estimée entre deux points pour un parcours planifié (allure randonnée). */
function stepMsBetween(a: TrackPoint, b: TrackPoint): number {
  const ms = Math.round((distanceMeters(a, b) / 1.2) * 1000);
  return Math.min(120_000, Math.max(1_000, ms));
}

/**
 * Complète les horodatages manquants sans jamais modifier un horodatage réel.
 * Garmin Connect exige un `<time>` sur chaque point ; Komoot et Visorando
 * acceptent mieux les traces horodatées et strictement croissantes.
 */
function fillMissingTimes(
  points: TrackPoint[],
  realTimes: Array<number | null>
): number[] {
  const count = points.length;
  const times: Array<number | null> = [...realTimes];
  const firstReal = realTimes.findIndex((t) => t !== null);

  if (firstReal === -1) {
    const filled = new Array<number>(count);
    let cursor = Date.now();
    filled[count - 1] = cursor;
    for (let i = count - 2; i >= 0; i--) {
      cursor -= stepMsBetween(points[i], points[i + 1]);
      filled[i] = cursor;
    }
    return filled;
  }

  for (let i = firstReal - 1; i >= 0; i--) {
    times[i] =
      (times[i + 1] as number) - stepMsBetween(points[i], points[i + 1]);
  }

  let index = firstReal;
  while (index < count) {
    let nextReal = -1;
    for (let j = index + 1; j < count; j++) {
      if (times[j] !== null) {
        nextReal = j;
        break;
      }
    }
    if (nextReal === -1) {
      for (let j = index + 1; j < count; j++) {
        times[j] =
          (times[j - 1] as number) + stepMsBetween(points[j - 1], points[j]);
      }
      break;
    }
    const missing = nextReal - index - 1;
    if (missing > 0) {
      const left = times[index] as number;
      const right = times[nextReal] as number;
      const span = right - left;
      if (span > missing) {
        for (let k = 0; k < missing; k++) {
          const target = Math.round(left + (span * (k + 1)) / (missing + 1));
          const latest = right - (missing - k);
          const previous = k === 0 ? left : (times[index + k] as number);
          const value = Math.max(previous + 1, Math.min(target, latest));
          times[index + 1 + k] = value;
        }
      } else {
        // Pas assez de place entre deux horodatages réels : on garde les
        // horodatages réels tels quels et on reste croissant.
        for (let k = 0; k < missing; k++) {
          times[index + 1 + k] = left + k + 1;
        }
      }
    }
    index = nextReal;
  }
  return times as number[];
}

/** Altitude GPX : uniquement un nombre fini, arrondi au décimètre. */
function formatEle(ele: TrackPoint["ele"]): string {
  if (typeof ele !== "number" || !Number.isFinite(ele)) return "";
  return `<ele>${Math.round(ele * 10) / 10}</ele>`;
}

function hasValidCoords(p: TrackPoint): boolean {
  return (
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lon) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    p.lon >= -180 &&
    p.lon <= 180
  );
}

/** Construit le contenu GPX (texte XML) à partir d'une liste de points. */
export function buildGpx(points: TrackPoint[], name: string): string {
  if (!Array.isArray(points)) {
    throw new Error("Points invalides pour l'export GPX");
  }

  const valid: TrackPoint[] = [];
  for (const p of points) {
    if (p && typeof p === "object" && hasValidCoords(p)) valid.push(p);
  }
  if (valid.length === 0) {
    throw new Error("Points invalides pour l'export GPX");
  }

  const times = fillMissingTimes(valid, valid.map((p) => toTimeMs(p.time)));
  const lines = valid.map((p, index) => {
    const time = `<time>${new Date(times[index]).toISOString()}</time>`;
    return (
      `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(
        7
      )}">${formatEle(p.ele)}${time}</trkpt>`
    );
  });

  const rawName = typeof name === "string" ? name.trim() : "";
  const safeName = escapeXml(rawName || "Parcours");
  const createdAt = new Date().toISOString();

  const header = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Trail Navigator" xmlns="${GPX_NAMESPACE}" xmlns:xsi="${XSI_NAMESPACE}" xsi:schemaLocation="${GPX_NAMESPACE} ${GPX_SCHEMA_URL}">
  <metadata>
    <name>${safeName}</name>
    <author>
      <link href="${SITE_URL}">
        <text>Trail Navigator</text>
      </link>
    </author>
    <link href="${SITE_URL}">
      <text>Trail Navigator</text>
    </link>
    <time>${createdAt}</time>
  </metadata>
  <trk>
    <name>${safeName}</name>
    <type>${TRACK_TYPE}</type>
    <trkseg>
`;

  const footer = `
    </trkseg>
  </trk>
</gpx>`;

  return header + lines.join("\n") + footer;
}

function safeFileName(filename: string): string {
  const cleaned = filename.replace(/[\\/:*?"<>|]+/g, "-").trim();
  return cleaned || "trace";
}

/** Télécharge le GPX dans le navigateur (site web). */
function downloadInBrowser(gpx: string, filename: string) {
  const blob = new Blob([gpx], { type: "application/gpx+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = safeFileName(filename) + ".gpx";
  link.rel = "noopener";
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Laisse au navigateur le temps de lire le Blob avant de libérer l'URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exporte le GPX. Sur Android, le fichier passe par la feuille de partage
 * (mail, Strava, drive…) au lieu d'un téléchargement invisible dans la WebView.
 * `displayName` est le nom lisible du parcours ; `filename` sert au fichier.
 */
export async function exportToGpx(
  points: TrackPoint[],
  filename: string,
  displayName?: string
): Promise<void> {
  const name = displayName?.trim() || filename;
  const gpx = buildGpx(points, name);
  if (!Capacitor.isNativePlatform()) {
    downloadInBrowser(gpx, filename);
    return;
  }

  const safeName = safeFileName(filename);
  const { uri } = await Filesystem.writeFile({
    path: `${safeName}.gpx`,
    data: gpx,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });
  await Share.share({
    title: safeName,
    dialogTitle: "Partager le GPX",
    files: [uri],
  });
}
