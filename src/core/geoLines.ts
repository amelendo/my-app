// Utilitaires géographiques purs : limites, simplification de lignes.
import { distanceMeters } from "@/utils/navigation";

export interface LatLon {
  lat: number;
  lon: number;
}

export interface GeoBounds {
  west: number;
  east: number;
  south: number;
  north: number;
}

const KM_PER_DEG_LAT = 110.574;

/** Agrandit un rectangle de `bufferKm` kilomètres dans toutes les directions. */
export function expandBounds(b: GeoBounds, bufferKm: number): GeoBounds {
  const dLat = bufferKm / KM_PER_DEG_LAT;
  const midLat = (b.south + b.north) / 2;
  const cos = Math.max(0.2, Math.cos((midLat * Math.PI) / 180));
  const dLon = bufferKm / (111.32 * cos);
  return {
    west: b.west - dLon,
    east: b.east + dLon,
    south: b.south - dLat,
    north: b.north + dLat,
  };
}

/** Rectangle englobant des points, agrandi de `bufferKm`. */
export function boundsAroundPoints(
  points: LatLon[],
  bufferKm: number
): GeoBounds | null {
  if (points.length === 0) return null;
  let west = Infinity;
  let east = -Infinity;
  let south = Infinity;
  let north = -Infinity;
  for (const p of points) {
    if (p.lon < west) west = p.lon;
    if (p.lon > east) east = p.lon;
    if (p.lat < south) south = p.lat;
    if (p.lat > north) north = p.lat;
  }
  return expandBounds({ west, east, south, north }, bufferKm);
}

/** Rectangle carré autour d'un point (rayon en km). */
export function boundsAroundPoint(p: LatLon, radiusKm: number): GeoBounds {
  return boundsAroundPoints([p], radiusKm)!;
}

/**
 * Découpe un rectangle en tuiles d'au plus `maxSpanDeg` de côté, sans trou ni
 * dépassement, et en limitant le nombre de tuiles à `maxCells` (les tuiles
 * sont alors agrandies). Utile pour les requêtes WFS volumineuses.
 */
export function splitBounds(
  b: GeoBounds,
  maxSpanDeg = 0.12,
  maxCells = 16
): GeoBounds[] {
  const width = b.east - b.west;
  const height = b.north - b.south;
  if (width <= maxSpanDeg && height <= maxSpanDeg && maxCells >= 1) return [b];
  if (width <= 0 || height <= 0 || maxCells < 1) return [b];
  let nx = Math.max(1, Math.ceil(width / maxSpanDeg));
  let ny = Math.max(1, Math.ceil(height / maxSpanDeg));
  while (nx * ny > maxCells) {
    if (nx >= ny && nx > 1) nx--;
    else if (ny > 1) ny--;
    else break;
  }
  if (nx === 1 && ny === 1) return [b];
  const cells: GeoBounds[] = [];
  for (let iy = 0; iy < ny; iy++) {
    const south = b.south + (height * iy) / ny;
    const north = iy === ny - 1 ? b.north : b.south + (height * (iy + 1)) / ny;
    for (let ix = 0; ix < nx; ix++) {
      const west = b.west + (width * ix) / nx;
      const east =
        ix === nx - 1 ? b.east : b.west + (width * (ix + 1)) / nx;
      cells.push({ west, east, south, north });
    }
  }
  return cells;
}

/** Vrai si `outer` contient entièrement `inner` (même sans marge). */
export function boundsCover(outer: GeoBounds, inner: GeoBounds): boolean {
  return (
    outer.west <= inner.west &&
    outer.east >= inner.east &&
    outer.south <= inner.south &&
    outer.north >= inner.north
  );
}

/** Vrai si le point est dans le rectangle (marge exprimée en km). */
export function boundsContain(
  b: GeoBounds,
  p: LatLon,
  marginKm = 0
): boolean {
  const expanded = marginKm > 0 ? expandBounds(b, marginKm) : b;
  return (
    p.lon >= expanded.west &&
    p.lon <= expanded.east &&
    p.lat >= expanded.south &&
    p.lat <= expanded.north
  );
}

/**
 * Simplifie une ligne : garde toujours le premier et le dernier point, et
 * supprime les points intermédiaires à moins de `minStepM` du dernier gardé.
 */
export function simplifyLine<T extends LatLon>(
  points: T[],
  minStepM = 15
): T[] {
  if (points.length <= 2) return points.slice();
  const kept: T[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    if (distanceMeters(kept[kept.length - 1], points[i]) >= minStepM) {
      kept.push(points[i]);
    }
  }
  const last = points[points.length - 1];
  if (kept.length > 1 && kept[kept.length - 1] === last) return kept;
  kept.push(last);
  return kept;
}

function vertexKey(p: LatLon): string {
  return `${p.lat.toFixed(7)},${p.lon.toFixed(7)}`;
}

/**
 * Simplifie un ensemble de lignes en gardant toujours les sommets partagés par
 * au moins deux lignes (jonctions du réseau). Sans eux, deux chemins qui se
 * touchent sur le terrain deviennent deux composantes déconnectées et le
 * routage répond « aucun chemin connu ».
 */
export function simplifyLinesKeepingJunctions<T extends LatLon>(
  lines: T[][],
  minStepM = 15
): T[][] {
  const linesByVertex = new Map<string, number>();
  for (const line of lines) {
    const seen = new Set<string>();
    for (const p of line) {
      const key = vertexKey(p);
      if (seen.has(key)) continue;
      seen.add(key);
      linesByVertex.set(key, (linesByVertex.get(key) ?? 0) + 1);
    }
  }
  return lines.map((line) => {
    if (line.length <= 2) return line.slice();
    const junctions = new Set<string>();
    for (let i = 1; i < line.length - 1; i++) {
      const key = vertexKey(line[i]);
      if ((linesByVertex.get(key) ?? 0) > 1) junctions.add(key);
    }
    if (junctions.size === 0) return simplifyLine(line, minStepM);
    const kept: T[] = [line[0]];
    for (let i = 1; i < line.length - 1; i++) {
      const p = line[i];
      const lastKept = kept[kept.length - 1];
      if (junctions.has(vertexKey(p))) {
        if (lastKept.lat !== p.lat || lastKept.lon !== p.lon) kept.push(p);
      } else if (distanceMeters(lastKept, p) >= minStepM) {
        kept.push(p);
      }
    }
    const last = line[line.length - 1];
    const tail = kept[kept.length - 1];
    if (tail.lat !== last.lat || tail.lon !== last.lon) kept.push(last);
    return kept;
  });
}

/** Longueur approchée d'une ligne (m), pour l'affichage d'un bilan. */
export function lineLengthM(points: LatLon[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distanceMeters(points[i - 1], points[i]);
  }
  return total;
}
