# Trail Navigator : consignes pour l'agent

Application de suivi GPS et de navigation sur trace GPX pour le trail.
Réponds en français. Textes d'interface, commentaires et messages de commit en français.

## Priorité absolue
Une sortie enregistrée ne doit jamais être perdue : ni sans réseau, ni sans compte, ni si
l'appli est tuée. En cas de doute entre élégance et sécurité des données, choisis la sécurité.

## Pile technique
React 18, TypeScript, Vite 5, Tailwind 3, Mapbox GL 3, recharts, Supabase (compte et sorties),
IndexedDB via `idb`, PWA via `vite-plugin-pwa`. Hébergement Vercel. Node 22, npm uniquement.

## Commandes
- `npm run dev` : serveur local, port 8080
- `npx vitest run src/hooks/useTracker.test.ts` : un seul fichier de test
- `npm run typecheck`, `npm run lint`, `npm run build`
- `npm run check` : tout à la suite ; doit passer à la fin de chaque lot

## Où se trouve quoi
- `src/core/` : logique sans React ni navigateur, entièrement testée
  - `trackerEngine.ts` : filtres GPS, distance, D+, pauses, reprise
  - `locationSource.ts` : source de positions (navigateur ; Android au lot 3)
  - `elevation.ts` : dénivelé filtré, seuil de 3 m
- `src/hooks/useTracker.ts` : relie source GPS, moteur, stockage et affichage
- `src/hooks/useTrailMap.ts` : la carte Mapbox, seul fichier à la piloter (avec `prefetchTiles.ts`)
- `src/hooks/useLivePosition.ts` : position affichée avant le départ
- `src/hooks/useRunSave.ts`, `src/lib/pendingRuns.ts` : fin de course et envoi des sorties
- `src/components/MapView.tsx` : assemble l'écran de sortie
- `src/components/race/` : écran de course ; `src/components/map/` : panneau de départ
- `src/pages/Index.tsx` : accueil, import GPX, reprise d'une sortie interrompue
- `src/lib/trackStore.ts` : stockage sur le téléphone (IndexedDB, version 4)
- `src/lib/runs.ts`, `supabase/schema_1.sql` : sorties en ligne
- `src/utils/` : lecture et export GPX, navigation, formats, tuiles
- `docs/evolutions/` : feuille de route et tickets

## Règles de code
- Import par alias `@/`. Pas de `any` : utilise `unknown` et un test de type.
- Les calculs (distance, dénivelé, navigation) vont dans des fonctions pures testées,
  hors des composants React.
- Aucun fichier de `src/` hors tests ne dépasse 300 lignes.
- Le tracé en cours (`userPath`) est complété sur place : surveille `pointCount`, pas le tableau.
- Une seule fonction de distance : `distanceMeters` dans `src/utils/navigation.ts`.
- Unités dans le nom des variables : `distanceKm`, `durationS`, `gapM`.
- Tout changement de structure IndexedDB augmente la version et conserve les données existantes.
- Tout changement Supabase est un nouveau fichier SQL, avec Row Level Security. N'édite pas
  `schema_1.sql`.
- Pas de nouvelle dépendance si le ticket ne la nomme pas.

## Pièges connus
- Un navigateur mobile suspend le GPS quand l'écran se verrouille. Le Wake Lock limite le
  problème, il ne le supprime pas. Le vrai correctif est le lot 3 (Android).
- Le plein écran est fait en CSS exprès : Android annule l'API Fullscreen au verrouillage.
- L'appui long sur Stop et `onContextMenu` évitent le menu de Chrome. Ne les retire pas.
- L'export Strava est manuel exprès : l'API Strava est payante.
- `VITE_*` est visible par tous dans le code publié. N'y mets jamais de secret.

## Méthode
- Un ticket par session. Ne touche à aucun autre ticket.
- Lis en entier les fichiers cités avant de modifier. Annonce la cause, les fichiers touchés et
  le test qui prouvera le résultat.
- Sans test existant pour le comportement demandé, écris-le d'abord et constate son échec.
- Ne modifie jamais un test existant pour le faire passer.
- Si le même test échoue encore après trois tentatives, arrête-toi et explique ce qui bloque.
- Ne fais ni commit ni push : Angel relit, puis s'en charge.
