# Lot 2 : découper pour pouvoir évoluer

**Fait. Ne pas refaire.** Gardé comme explication des choix.

Aucun changement visible. **Dépend du** lot 1, dont les tests protègent ce découpage.

## 2-A Moteur de suivi hors de React
Créer `src/core/trackerEngine.ts` : fonctions pures `start`, `addFix`, `pause`, `resume`, `restore`,
`stats`. Aucun accès à `navigator`, `window` ou React. `useTracker` ne fait plus que relier GPS,
moteur et affichage. `addFix` et `restore` partagent le même calcul de distance et de D+ (dupliqué
aujourd'hui). Ajouter les points à la liste sans la recopier à chaque position.

## 2-B Source GPS interchangeable
Créer `src/core/locationSource.ts` : interface
`{ start(onFix, onError): Promise<void>; stop(): Promise<void> }` et une version navigateur.
C'est le point de branchement du lot 3.

## 2-C Sauvegarde par morceaux
Aujourd'hui tout le tracé est réécrit toutes les 4 s. Enregistrer seulement les nouveaux points,
dans un magasin `points` indexé par session. Migrer une session existante.

## 2-D Découper MapView
Un composant par commit, sans changer le rendu : `RaceScreen`, `HoldButton` (appui long),
`OfflinePanel`, `usePrefetch`, `useRunSave`, `useScrollLock`. La carte se recrée à chaque changement
de trace : mettre à jour la source `route` à la place.
**Fini quand** aucun fichier de `src/` hors tests ne dépasse 300 lignes.

## 2-E Une seule formule de distance
Remplacer les copies de `useTracker.ts` et `gpxParser.ts` par `distanceMeters`.
