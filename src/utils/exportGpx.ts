import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { TrackPoint } from "./gpxParser";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Heure ISO, depuis un horodatage en ms ou une date déjà au format texte. */
function toIsoTime(time: TrackPoint["time"]): string | null {
  if (time === undefined || time === "") return null;
  const ms = Number(time);
  const date = new Date(Number.isNaN(ms) ? time : ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** Construit le contenu GPX (texte XML) à partir d'une liste de points. */
export function buildGpx(points: TrackPoint[], name: string): string {
  if (!Array.isArray(points) || points.length === 0) {
    throw new Error("Points invalides pour l'export GPX");
  }

  const header = `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Trail Navigator" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${escapeXml(name)}</name>
    <trkseg>
`;

  const body = points
    .map((p) => {
      const iso = toIsoTime(p.time);
      const time = iso ? `<time>${iso}</time>` : "";
      const ele = p.ele !== undefined ? `<ele>${p.ele}</ele>` : "";
      return `      <trkpt lat="${p.lat}" lon="${p.lon}">${ele}${time}</trkpt>`;
    })
    .join("\n");

  const footer = `
    </trkseg>
  </trk>
</gpx>`;

  return header + body + footer;
}

function safeFileName(filename: string): string {
  const cleaned = filename.replace(/[\\/:*?"<>|]+/g, "-").trim();
  return cleaned || "trace";
}

/** Télécharge le GPX dans le navigateur (site web). */
function downloadInBrowser(gpx: string, filename: string) {
  const blob = new Blob([gpx], { type: "application/gpx+xml" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = safeFileName(filename) + ".gpx";
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Exporte le GPX. Sur Android, le fichier passe par la feuille de partage
 * (mail, Strava, drive…) au lieu d'un téléchargement invisible dans la WebView.
 */
export async function exportToGpx(
  points: TrackPoint[],
  filename: string
): Promise<void> {
  const gpx = buildGpx(points, filename);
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
