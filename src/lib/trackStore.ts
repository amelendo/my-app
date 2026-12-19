// src/lib/trackStore.ts
// Persistance IndexedDB (idb) :
//  - "session"   : le parcours ENREGISTRÉ en cours (état, sans les points)
//  - "points"    : ses points, ajoutés par morceaux, dans l'ordre
//  - "reference" : la trace GPX IMPORTÉE (pour la retrouver hors-ligne)
//  - "pending"   : les sorties TERMINÉES pas encore envoyées sur le compte
//  - "roads"     : routes et sentiers autour de la trace (point de repli)
//  - "hiking"    : sentiers de randonnée GR/PR autour de la trace (carte)
//  - "routes"    : parcours créés dans le planificateur (avec contrôle qualité)
//
// La session porte un marqueur "active" : posé au démarrage d'une course,
// retiré à l'arrêt propre (Stop). S'il subsiste au lancement de l'app, c'est
// qu'une course a été interrompue (app tuée/suspendue) → on propose la reprise.

import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { GeoBounds } from "@/core/geoLines";
import type { HikingLine } from "@/core/hikingRoutes";
import type { RoadWay } from "@/core/roads";
import type { PlannerDraft, SavedRoute } from "@/core/routeDraft";
import type { TrackPoint, GPXTrack } from "@/utils/gpxParser";
import type { NewRun } from "@/lib/runs";

interface SessionValue {
  id: string;
  savedCount: number; // nombre de points déjà écrits dans "points"
  active: boolean;
  freeMode: boolean;
  updatedAt: number;
}

/** Sortie terminée, en attente d'envoi. `run.id` évite tout doublon en ligne. */
export interface PendingRun {
  id: string;
  userId: string | null; // compte connecté à l'arrêt, null si aucun
  run: NewRun;
}

/** Routes et sentiers téléchargés autour de la trace (usage hors ligne). */
export interface CachedRoads {
  id: string;
  bounds: GeoBounds;
  ways: RoadWay[];
  fetchedAt: number;
}

/** Sentiers de randonnée (BD TOPO) mis en cache pour l'affichage. */
export interface CachedHiking {
  id: string;
  bounds: GeoBounds;
  lines: HikingLine[];
  fetchedAt: number;
}

/** Brouillon de parcours en cours de tracé (repris au redémarrage). */
export interface StoredPlannerDraft {
  id: string;
  draft: PlannerDraft;
  updatedAt: number;
}

interface TrackerDB extends DBSchema {
  pending: { key: string; value: PendingRun };
  session: { key: string; value: SessionValue };
  points: { key: number; value: TrackPoint[] };
  reference: {
    key: string;
    value: { id: string; track: GPXTrack; updatedAt: number };
  };
  roads: { key: string; value: CachedRoads };
  hiking: { key: string; value: CachedHiking };
  routes: { key: string; value: SavedRoute };
  drafts: { key: string; value: StoredPlannerDraft };
}

const DB_NAME = "trail-tracker";
const DB_VERSION = 7;
const SESSION = "session";
const REFERENCE = "reference";
const POINTS = "points";
const PENDING = "pending";
const ROADS = "roads";
const HIKING = "hiking";
const ROUTES = "routes";
const DRAFTS = "drafts";
const CURRENT = "current";

let dbPromise: Promise<IDBPDatabase<TrackerDB>> | null = null;

export function getDB() {
  if (!dbPromise) {
    const opening = openDB<TrackerDB>(DB_NAME, DB_VERSION, {
      async upgrade(db, _oldVersion, _newVersion, tx) {
        for (const name of [
          SESSION,
          REFERENCE,
          PENDING,
          ROADS,
          HIKING,
          ROUTES,
          DRAFTS,
        ] as const) {
          if (!db.objectStoreNames.contains(name)) {
            db.createObjectStore(name, { keyPath: "id" });
          }
        }
        if (!db.objectStoreNames.contains(POINTS)) {
          const pointStore = db.createObjectStore(POINTS, {
            autoIncrement: true,
          });
          // Avant la version 4, les points étaient dans la session elle-même
          const sessions = tx.objectStore(SESSION);
          const old = (await sessions.get(CURRENT)) as
            | (SessionValue & { points?: TrackPoint[] })
            | undefined;
          if (old) {
            const { points = [], ...rest } = old;
            if (points.length > 0) await pointStore.add(points);
            await sessions.put({ ...rest, savedCount: points.length });
          }
        }
      },
      // Une version plus récente s'ouvre ailleurs : ne pas la bloquer
      blocking() {
        void opening.then((db) => db.close());
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    });
    dbPromise = opening;
    opening.catch(() => {
      dbPromise = null; // permettre un nouvel essai
    });
  }
  return dbPromise;
}

/* ---------- Parcours enregistré (session GPS) ---------- */

/** Démarre (ou reprend, avec ses points) une session : course active. */
export async function beginSession(
  freeMode: boolean,
  points: TrackPoint[] = []
): Promise<void> {
  const db = await getDB();
  const tx = db.transaction([SESSION, POINTS], "readwrite");
  const pointStore = tx.objectStore(POINTS);
  void pointStore.clear();
  if (points.length > 0) void pointStore.add(points);
  void tx.objectStore(SESSION).put({
    id: CURRENT,
    savedCount: points.length,
    active: true,
    freeMode,
    updatedAt: Date.now(),
  });
  await tx.done;
}

/**
 * Sauvegarde le tracé de la session en cours. `points` est le tracé complet,
 * mais seuls les points pas encore écrits le sont.
 * Sans session, ne fait rien : une sauvegarde qui aboutit après le Stop ne
 * doit pas en recréer une.
 */
export async function savePath(points: TrackPoint[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction([SESSION, POINTS], "readwrite");
  const sessions = tx.objectStore(SESSION);
  const session = await sessions.get(CURRENT);
  if (session && points.length > session.savedCount) {
    void tx.objectStore(POINTS).add(points.slice(session.savedCount));
    void sessions.put({
      ...session,
      savedCount: points.length,
      updatedAt: Date.now(),
    });
  }
  await tx.done;
}

/** Fin propre (Stop) : efface la session (rien à reprendre). */
export async function endSession(): Promise<void> {
  const db = await getDB();
  const tx = db.transaction([SESSION, POINTS], "readwrite");
  void tx.objectStore(SESSION).delete(CURRENT);
  void tx.objectStore(POINTS).clear();
  await tx.done;
}

/** Session interrompue récupérable, ou null. */
export async function getActiveSession(): Promise<{
  points: TrackPoint[];
  freeMode: boolean;
} | null> {
  const db = await getDB();
  const tx = db.transaction([SESSION, POINTS]);
  const session = await tx.objectStore(SESSION).get(CURRENT);
  const points = (await tx.objectStore(POINTS).getAll()).flat();
  if (!session?.active || points.length === 0) return null;
  return { points, freeMode: session.freeMode };
}

/* ---------- Sorties terminées en attente d'envoi ---------- */

export async function addPendingRun(
  run: NewRun,
  userId: string | null
): Promise<void> {
  const db = await getDB();
  await db.put(PENDING, { id: run.id, userId, run });
}

export async function listPendingRuns(): Promise<PendingRun[]> {
  const db = await getDB();
  return db.getAll(PENDING);
}

export async function removePendingRun(id: string): Promise<void> {
  const db = await getDB();
  await db.delete(PENDING, id);
}

/* ---------- Trace de référence importée (GPX) ---------- */
export async function saveReferenceTrack(track: GPXTrack): Promise<void> {
  const db = await getDB();
  await db.put(REFERENCE, { id: CURRENT, track, updatedAt: Date.now() });
}

export async function loadReferenceTrack(): Promise<GPXTrack | null> {
  const db = await getDB();
  const rec = await db.get(REFERENCE, CURRENT);
  return rec?.track ?? null;
}

export async function clearReferenceTrack(): Promise<void> {
  const db = await getDB();
  await db.delete(REFERENCE, CURRENT);
}

/* ---------- Routes et sentiers pour le point de repli ---------- */

export async function saveRoadsCache(entry: CachedRoads): Promise<void> {
  const db = await getDB();
  await db.put(ROADS, entry);
}

export async function loadRoadsCache(): Promise<CachedRoads | null> {
  const db = await getDB();
  return (await db.get(ROADS, CURRENT)) ?? null;
}

export async function clearRoadsCache(): Promise<void> {
  const db = await getDB();
  await db.delete(ROADS, CURRENT);
}

/* ---------- Sentiers GR/PR affichés sur la carte ---------- */

export async function saveHikingCache(entry: CachedHiking): Promise<void> {
  const db = await getDB();
  await db.put(HIKING, entry);
}

export async function loadHikingCache(): Promise<CachedHiking | null> {
  const db = await getDB();
  return (await db.get(HIKING, CURRENT)) ?? null;
}
