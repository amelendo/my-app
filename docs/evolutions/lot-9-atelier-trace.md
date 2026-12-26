# Lot 9 : atelier de tracé

**Dépend de** l'atelier Parcours existant (graphe de sentiers, `analyzeRoute`, historique d'édition).
Aucune dépendance nouvelle ; aucun changement IndexedDB ni Supabase ; web et Android partagent le
même code. Inspiration fonctionnelle uniquement : aucun code ni actif tiers.

## 9-A Tracer d'un geste (esquisse aimantée sur le réseau)

**But** Dessiner une boucle ou un parcours de forme libre en un seul geste (doigt ou souris) sur la
carte, sans poser les points d'étape un par un. Le geste est aimanté sur les sentiers connus : le
tracé obtenu ne comporte que des tronçons du réseau, jamais de segment à vol d'oiseau.

### Principe

- Nouveau bouton **« Tracer d'un geste »** (`aria-pressed`) dans `PlannerMapToolbar`, à côté de
  « Charger les sentiers ». Il active le **mode geste** ; hors de ce mode, le tracé au clic ne
  change pas.
- En mode geste : appui, glissement, relâchement = une esquisse (trait temporaire sur la carte). Un
  simple clic sans glissement n'ajoute pas de point. `Échap` ou le bouton quitte le mode.
- Au relâchement, l'esquisse devient **une seule jambe** au format actuel (`RouteLeg` /
  `RoutePiece`) : points d'étape = départ et arrivée accrochés, morceaux = tronçons du réseau
  traversés. L'esquisse disparaît dès que le tracé (ou le message) s'affiche.
- **Un geste remplace le tracé en cours** : le nom est conservé, signalements et dénivelé sont
  remis à zéro, le statut redevient `draft`. S'il y avait un tracé, « Annuler » / Ctrl+Z rétablit
  l'ancien. Tout l'aval existant s'applique sans changement : contrôle qualité, portions à
  reconnaître, statistiques, D+, enregistrement, export GPX, « Faire ce parcours », Bibliothèque.
- Mode geste actif : le glissement ne déplace plus la carte (`dragPan.disable()`, curseur
  `crosshair`) et un message d'aide s'affiche sur la carte. `touchZoomRotate` et `scrollZoom`
  restent actifs (à vérifier au doigt dans l'essai). À la sortie du mode (bouton, Échap, onglet
  Bibliothèque, ouverture d'un parcours enregistré ou connu, nouveau parcours, démontage) : geste en
  cours annulé, esquisse effacée, `dragPan.enable()` rétabli.
- Le mode n'est pas persisté. Le brouillon produit l'est par `usePlannerDraftPersistence` comme
  aujourd'hui.

### Fonction pure : `src/core/sketchRoute.ts`

```ts
export const SKETCH_SAMPLE_M = 15;        // pas de simplification du geste
export const SKETCH_MIN_LENGTH_M = 25;    // geste plus court refusé
export const SKETCH_MAX_SAMPLES = 400;    // borne de calcul pour un très grand geste
export const SKETCH_TOLERANCE_M = SNAP_MAX_M; // 60 m : même règle que le clic précis
export const SKETCH_LOOKAHEAD_M = 80;     // horizon pour choisir la branche suivante
export const SKETCH_MAX_TURN_DEG = 70;    // au-delà, la branche ne « continue » plus le geste

export interface SketchGap {
  point: LatLon;        // premier point du geste non couvert
  distanceM: number;    // distance de ce point au sentier praticable le plus proche
  reason: "network" | "forbidden"; // "forbidden" si ce sentier est en accès interdit ou privé
}

export type SketchFailure =
  | "short"
  | "start-far"
  | "start-forbidden"
  | "end-far"
  | "end-forbidden"
  | "no-path";

export type SketchRouteResult =
  | {
      ok: true;
      leg: RouteLeg;
      waypoints: [SnapPoint, SnapPoint];
      gap: SketchGap | null;
      coveredM: number;
    }
  | { ok: false; reason: SketchFailure };

export function routeFromSketch(
  graph: TrailGraph,
  ways: TrailWay[],
  stroke: LatLon[]
): SketchRouteResult;
```

Valeurs de départ des constantes, à ajuster avec les tests et l'essai sur téléphone.

**Règles de calcul**

1. Simplifier avec `simplifyLine(stroke, SKETCH_SAMPLE_M)`, puis sous-échantillonner à pas régulier
   au-delà de `SKETCH_MAX_SAMPLES` points. Moins de 2 points ou moins de `SKETCH_MIN_LENGTH_M` :
   `short`.
2. Accrocher le début puis la fin avec `snapToNetwork(graph, point, SKETCH_TOLERANCE_M)` (60 m
   précis uniquement, pas l'accrochage élargi à 150 m). En cas d'échec,
   `nearestTrailWay(ways, point, SNAP_RELAXED_MAX_M)` : sentier `access === "forbidden"` →
   `start-forbidden` / `end-forbidden`, sinon `start-far` / `end-far`.
3. Suivre le **couloir** du geste, sans jamais relier deux points par le plus court chemin :
   partir du point accroché du début et avancer d'arête en arête dans la direction du geste. Dans
   un tronçon, on avance dans le sens du geste. À un nœud, choisir la branche sortante qui colle le
   mieux aux points suivants du geste sur l'horizon `SKETCH_LOOKAHEAD_M` (écart latéral et écart
   angulaire à la direction du geste, au plus `SKETCH_MAX_TURN_DEG`) ; le demi-tour immédiat n'est
   permis que si le geste revient lui-même sur ses pas ou si l'arête est une impasse. S'arrêter dès
   qu'aucune branche ne continue le geste.
4. Le point accroché de fin est atteint quand le parcours suivi arrive à sa position (même `wayId`
   et même `segmentIndex`) : `gap: null`, la jambe se termine exactement sur ce point. Sinon,
   couper au dernier point couvert : `gap.point` = premier point du geste non couvert,
   `gap.distanceM` = distance de ce point au sentier praticable le plus proche (graphe),
   `gap.reason = "forbidden"` si `nearestTrailWay(ways, gap.point, SNAP_RELAXED_MAX_M)` est en
   accès interdit, sinon `"network"`. `coveredM` = longueur du geste couverte. Aucun tronçon
   couvert : `no-path`.
5. Construire la jambe avec `assembleLeg` (exporté de `routeRouter.ts`), mêmes règles de fusion des
   morceaux de même `meta` et de coût que `routeAlongNetwork`. `waypoints = [snap début, snap fin]` ;
   si le geste revient exactement au départ, les deux points sont égaux (pour que `isClosedLoop`
   soit vrai et que « Fermer la boucle » soit désactivé).
6. Garanties : chaque morceau est un `wayId` du graphe (les sentiers `access === "forbidden"`
   n'entrent pas dans `buildTrailGraph` et ne peuvent donc pas être empruntés) ; les tronçons
   `uncertain` ou `lowTraffic` restent empruntables et signalés par `analyzeRoute` comme
   aujourd'hui ; aucun morceau hors réseau, jamais de segment droit entre deux échantillons du
   geste. Un trou (geste qui quitte le réseau puis y revient) n'est pas soudé : le tracé s'arrête à
   la première sortie du couloir.

### Étapes du geste et fichiers

| Fichier | Rôle |
|---|---|
| `src/core/sketchRoute.ts` (nouveau) | fonction pure `routeFromSketch` et constantes |
| `src/core/trailGraph.ts` | exporter `projectOnWay` et `Projection` — aucun changement de comportement |
| `src/core/routeRouter.ts` | exporter `assembleLeg` et `Part` — aucun changement de comportement |
| `src/core/plannerGeoJson.ts` | `sketchGeoJson(points)` : collection vide si moins de 2 points, sinon LineString `[lon, lat]` |
| `src/hooks/plannerMapLayers.ts` | `SKETCH_SOURCE = "tn-planner-sketch"`, `SKETCH_LAYER = "tn-planner-sketch-line"`, calque ligne foncé tireté (`#0f172a`, largeur 4, opacité 0,7, `line-dasharray [1.5, 1.5]`), `setPlannerSketchData(map, points)` |
| `src/hooks/plannerSketchGesture.ts` (nouveau) | hook du geste : `usePlannerSketchGesture(map, ready, enabled, onSketch)` ; événements `mousedown/mousemove/mouseup` et `touchstart/touchmove/touchend/touchcancel`, collecte de `e.lngLat` (un point tous les 8 m), mise à jour de l'esquisse, source vidée et `onSketch(stroke)` appelé au relâchement (au moins 2 points) ; coupe et rétablit `dragPan` et le curseur ; annule le geste si le mode s'éteint ; appels défensifs (`map.dragPan?.disable?.()`, `map.getCanvas?.()`) pour ne pas casser les fausses cartes des tests existants |
| `src/hooks/usePlannerSketch.ts` (nouveau) | `applySketch(stroke)` : contrôles réseau et chargement, appel à `routeFromSketch`, messages, remplacement du brouillon (historique via `edits.record`), repère de coupure |
| `src/hooks/usePlannerPlacement.ts` | exposer `showFeedback` (le `setFeedback` existant) pour le repère de coupure |
| `src/hooks/useRoutePlanner.ts` | brancher `usePlannerSketch` et retourner `applySketch` |
| `src/components/planner/PlannerMapToolbar.tsx` | bouton « Tracer d'un geste » (`aria-pressed={sketchMode}`, icône `Pencil`, variante active, `title` explicite), props `sketchMode`, `onToggleSketchMode` |
| `src/components/planner/PlannerMap.tsx` | props optionnelles `sketchMode`, `onToggleSketchMode`, `onSketch` ; clic Mapbox ignoré en mode geste ; appel au hook de geste ; pastille d'aide `role="status"` quand le mode est actif ; reste sous 300 lignes |
| `src/pages/Routes.tsx` | état `sketchMode`, `Échap`, sortie du mode (onglet Bibliothèque, ouverture d'un parcours, nouveau parcours), props passées à `PlannerMap` |
| `docs/evolutions/README.md` | ligne du lot 9 dans le tableau |

Aucun test existant modifié. Aucune dépendance ajoutée. Aucun fichier de `src/` hors tests au-delà
de 300 lignes.

### `applySketch(stroke)` et messages

- `networkLoading` : `toast.info("Chargement des sentiers en cours : réessayez dans un instant.")`,
  rien d'autre.
- `!graph || networkWays.length === 0` :
  `toast.error("Chargez d'abord les sentiers de la zone.")`.
- Échec de `routeFromSketch` : `toast.error(...)`, tracé et historique inchangés ; le mode geste
  reste actif pour réessayer.
- Succès : `clearPlacement()` ; si le brouillon a du contenu, `edits.record(snapshotOf(draft))` ;
  puis `setDraft({ ...newPlannerDraft(draft.name), waypoints, legs: [leg], reviews:
  normalizeReviews([], leg.pieces.length) })` ; `setSelectedIndex(null)`. En cas de coupure :
  `toast.warning(...)` et `showFeedback({ point: gap.point, kind: "pending", message })` (repère
  ambre existant).

| Cas | Message |
|---|---|
| succès sans coupure | `Parcours tracé d'un geste sur les sentiers connus.` |
| `short` | `Geste trop court : dessinez le tracé d'un seul trait.` |
| `start-far` | `Le départ du geste est trop loin d'un sentier praticable (max 60 m).` (valeur de `SNAP_MAX_M`) |
| `start-forbidden` | `Le sentier le plus proche du départ est en accès interdit ou privé : il ne peut pas être emprunté.` |
| `end-far` | `L'arrivée du geste est trop loin d'un sentier praticable (max 60 m).` |
| `end-forbidden` | `Le sentier le plus proche de l'arrivée est en accès interdit ou privé : il ne peut pas être emprunté.` |
| `no-path` | `Aucun sentier connu ne correspond à ce geste. Zoomez ou rechargez les sentiers de la zone.` |
| coupure, réseau | `Tracé interrompu à {coveredM} m : le geste ne suit plus de sentier connu (sentier praticable le plus proche à {distanceM} m).` |
| coupure, interdit | `Tracé interrompu à {coveredM} m : le geste passe par un accès interdit ou privé.` |

`{coveredM}` et `{distanceM}` sont arrondis au mètre.

**Pastille d'aide sur la carte (mode actif)**
`Mode geste : dessinez le parcours d'un seul trait, puis relâchez. Un simple clic n'ajoute pas de point.`

### Tests

**Nouveaux fichiers uniquement ; ne modifier aucun test existant.**

`src/core/sketchRoute.test.ts` (repère local en mètres comme `routeRouter.test.ts`) :

1. Sentier unique : geste à petits écarts latéraux (< 60 m) → une jambe, un morceau fusionné,
   distance proche du sentier entre début et fin accrochés, `gap: null`, deux points d'étape.
2. Le geste l'emporte sur le plus court chemin : réseau avec un chemin direct de 300 m et un détour
   d'environ 410 m ; geste le long du détour → morceaux = détour uniquement (le plus court chemin
   aurait pris le direct).
3. Boucle : anneau de 800 m avec une corde au milieu ; geste circulaire → `wayId` de l'anneau
   uniquement, jamais la corde, distance proche de 800 m, points d'étape égaux (`isClosedLoop` vrai).
4. Carrefour en croix : geste nord puis est → morceaux `["ns", "ew"]`, ni tout droit au nord, ni
   demi-tour.
5. Geste qui quitte le réseau : le tracé s'arrête avant la sortie ; `gap.reason = "network"`,
   `gap.point` au-delà du coude, `gap.distanceM > 60` ; aucun point du tracé hors du sentier.
6. Accès interdit au milieu : sentier praticable, puis interdit, puis praticable ; geste continu →
   `gap.reason = "forbidden"`, aucun morceau interdit, tracé arrêté sur le premier sentier. Départ
   sur un sentier interdit seul → `start-forbidden`.
7. Départ ou arrivée trop loin (> 60 m) → `start-far` / `end-far` (un geste qui commence sur le
   sentier puis s'en écarte de 120 m → `end-far`).
8. Geste trop court (10 m, ou moins de 2 points) → `short`.
9. Geste dessiné à l'envers → même distance, morceaux dans l'ordre inverse, début et fin échangés.
10. Aller-retour dessiné sur un sentier unique (200 m, demi-tour au bout, léger décalage latéral) →
    `gap: null`, distance proche du double du trajet parcouru, tout reste sur le sentier.
11. Invariant sur tous les résultats `ok` : chaque morceau a un `wayId` présent dans le graphe,
    `access !== "forbidden"`, la somme des longueurs des morceaux est proche de `leg.distanceM`.
12. Même tronçon : geste sur une seule arête de 40 m à 160 m → une jambe de 120 m (pas de détour).

`src/core/plannerGeoJson.sketch.test.ts` : `sketchGeoJson` vide pour 0 ou 1 point, LineString
`[lon, lat]` dans l'ordre pour 2 points et plus.

`src/hooks/plannerMapLayers.sketch.test.ts` : source et calque `SKETCH_*` créés par
`setupPlannerLayers` (type `line`), `setPlannerSketchData` transmet la ligne puis la vide.

`src/pages/Routes.sketch.test.tsx` (fausse carte Mapbox complétée avec `dragPan`, `getCanvas`,
événements `mousedown`/`mousemove`/`mouseup` et tactiles, sur le modèle de
`Routes.fiabilite.test.tsx`) :

1. Réseau chargé, clic sur « Tracer d'un geste » (`aria-pressed="true"`, pastille d'aide visible),
   glissement le long du sentier → le parcours apparaît : « 2 points d'étape posés »,
   « Point 1 : Départ », « Point 2 : Arrivée », portion dans le contrôle qualité, source
   `SKETCH_SOURCE` vidée.
2. Un second geste remplace le tracé ; « Annuler » rétablit le premier.
3. Geste loin du réseau → message d'erreur, tracé précédent intact, historique inchangé.
4. Geste qui quitte le réseau → tracé partiel accepté, message « Tracé interrompu… », repère dans
   `FEEDBACK_SOURCE` au point de coupure.
5. En mode geste, un clic simple n'ajoute aucun point ; hors mode, le clic ajoute un point comme
   avant.
6. `dragPan.disable` est appelé à l'activation, `dragPan.enable` à la désactivation et au démontage ;
   `Échap` désactive le mode ; le passage à l'onglet Bibliothèque ou l'ouverture d'un parcours
   enregistré le désactive aussi.
7. Réseau vide (chargement sans sentier) → « Chargez d'abord les sentiers de la zone. » ; chargement
   en cours → message d'attente.

### Limites à afficher

- « Le tracé ne peut suivre que les sentiers chargés » (pastille d'aide ou message quand le réseau
  manque).
- Un geste remplace le tracé en cours ; « Annuler » rétablit le précédent.
- En mode geste, un simple clic n'ajoute pas de point : quitter le mode pour tracer au clic.
- Dans un lacis très dense, le couloir choisit la branche qui prolonge le mieux le geste : vérifier
  le résultat sur la carte (le contrôle qualité reste affiché).
- Un geste qui quitte le réseau est coupé à l'endroit de la sortie : la partie hors réseau n'est
  jamais inventée.
- Le geste demande un doigt ou une souris ; le tracé au clic reste la solution accessible.

## Essai sur téléphone

Serveur Vite ou APK release reconstruit (même code `src/`). Autour de La Ciotat :

1. Charger les sentiers, activer « Tracer d'un geste », dessiner une boucle au doigt autour du
   massif : le tracé suit les sentiers, aucun trait droit, la distance et le D+ se mettent à jour.
2. Vérifier que le glissement ne déplace plus la carte en mode geste, que le pincement zoome
   toujours, puis désactiver le mode : la carte se déplace de nouveau à un doigt.
3. Dessiner un geste qui traverse une zone sans sentier ou un sentier interdit : message et repère
   de coupure, tracé arrêté avant.
4. Annuler : le tracé précédent revient.
5. Enregistrer, exporter le GPX, rouvrir le parcours depuis la Bibliothèque, puis « Faire ce
   parcours » : le comportement est celui d'un parcours tracé au clic.
6. `npm run check` vert ; essai aussi sur la version web (souris et trackpad).

## Ordre de travail conseillé

1. Écrire `src/core/sketchRoute.test.ts` (échec constaté), puis `sketchRoute.ts` et les deux exports
   `projectOnWay` et `assembleLeg`.
2. Ajouter `plannerGeoJson.sketch.test.ts` et `plannerMapLayers.sketch.test.ts`, puis les helpers
   GeoJSON et calques.
3. Écrire `Routes.sketch.test.tsx` (échec constaté), puis le hook de geste, la barre d'outils, le
   branchement dans `Routes.tsx` et `usePlannerSketch`.
4. `npm run check`, relecture du diff, essai sur téléphone ; mise à jour du tutoriel vidéo hors
   ticket, si Angel le souhaite.
