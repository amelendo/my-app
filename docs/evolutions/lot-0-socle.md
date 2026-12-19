# Lot 0 : socle propre

**Fait. Ne pas refaire.** Reste la dernière section, à faire par Angel.

## 0-A Supprimer les fichiers morts
Supprimer : `files.zip`, `trail-navigator.patch`, `~$DEPLOY.md`, `src/App.css`,
`src/hooks/use-toast.ts`, `src/hooks/use-mobile.tsx`, `src/utils/progression.ts`,
`src/components/ui/sonner.tsx`. Ajouter `~$*` au `.gitignore`.
Vérifier avant chaque suppression qu'aucun import ne vise le fichier.
**Fini quand** `npm run typecheck` et `npm run build` passent (l'unique erreur de types actuelle
vient de `use-toast.ts`).

## 0-B Retirer les dépendances inutilisées
Paquets hérités de Lovable et importés nulle part : les `@radix-ui/*` sauf `react-slot` et
`react-tooltip`, `@hookform/resolvers`, `react-hook-form`, `zod`, `cmdk`, `date-fns`,
`embla-carousel-react`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `vaul`,
`next-themes` (après 0-A), `@types/mapbox-gl` (Mapbox 3 fournit ses types), `lovable-tagger`
(le retirer aussi de `vite.config.ts`).
Garder `tailwindcss-animate` : il est chargé par `tailwind.config.ts`.
Puis `npm audit fix`, sans `--force`.
**Fini quand** `npm ci && npm run build` passe et que `npm audit` annonce moins d'alertes que
les 34 relevées au départ.

## 0-C Types stricts et lint vert
Passer `strict` et `noImplicitAny` à `true` dans `tsconfig.app.json` et `tsconfig.json`.
Corriger les 7 erreurs ESLint : `any` dans `useTracker`, `Login`, `Runs`, et
`require()` dans `tailwind.config.ts`.
**Fini quand** `npm run typecheck && npm run lint` ne renvoie aucune erreur.

## 0-D Identité et configuration
- `package.json` : nom `trail-navigator`.
- `index.html` : `lang="fr"`, titre et description en français, plus aucune référence à Lovable.
- `TrackStats.tsx` : libellés en français.
- `README.md` : présentation, installation, commandes. `DEPLOY.md` : retirer la section 6 (Strava
  par API) et l'étape du patch, devenues fausses.

## À faire par Angel, pas par l'agent
Un jeton Mapbox public figure dans l'historique de ce dépôt public. S'il est encore actif, le
révoquer sur account.mapbox.com, en créer un autre limité au domaine de production et à localhost,
puis mettre à jour Vercel. Réécrire l'historique git est inutile une fois le jeton révoqué.
