# Lot 1 : ne plus perdre de sortie

**Déjà fait dans la pull request n° 1. Ne pas refaire.** Gardé comme explication des choix.

## 1-A L'enregistrement se fige après un trou GPS (critique)
**Fichier** `src/hooks/useTracker.ts`, `handlePosition`. **Test** `useTracker.test.ts`.
**Cause** Un point à plus de 100 m du dernier est rejeté (`JUMP_MAX_M`). Après un écran verrouillé,
les points suivants sont tous à plus de 100 m du dernier point gardé : ils sont rejetés tant que
le coureur n'y revient pas. En outre, un point fou rejeté a déjà faussé le lissage (`emaRef`).
**Attendu** Juger le saut avant le lissage, sur la position brute, par la vitesse :
écart > 100 m ET vitesse depuis le dernier point > 12 m/s = rejet, sans toucher à `emaRef`.
Sinon, accepter le point, réinitialiser le lissage dessus et compter l'écart en ligne droite.

## 1-B « Reprendre la sortie » sans effet avec une trace GPX (critique)
**Fichiers** `Index.tsx`, `MapView.tsx`. **Test** `Index.test.tsx`.
**Cause** La trace restaurée affiche déjà `MapView` quand on clique. L'effet de reprise a une
liste de dépendances vide : il ne voit jamais arriver `resumeInitial`.
**Attendu** La reprise part quand `resumeInitial` arrive, une seule fois par reprise. Une sortie
libre interrompue se reprend en sortie libre, même si une trace est chargée (test à ajouter).

## 1-C Sortie perdue si l'envoi échoue (critique)
**Fichiers** `trackStore.ts`, `runs.ts`, `MapView.tsx` (`handleStop`), `useTracker.ts`.
**Test** `Index.test.tsx`.
**Cause** `stopTracking` efface la session locale avant l'envoi à Supabase. Sans réseau, ou sans
compte, la sortie n'existe plus qu'en mémoire.
**Attendu** Nouveau magasin IndexedDB `pending` (version 3 de la base) et trois fonctions dans
`trackStore.ts` : `addPendingRun`, `listPendingRuns`, `removePendingRun`. Au Stop, dans cet ordre :
écrire la sortie dans `pending`, effacer la session, tenter l'envoi, retirer de `pending` si l'envoi
réussit. Sans compte, la sortie reste dans `pending`.
Réessayer les envois au démarrage, au retour du réseau (`online`) et à la connexion.
Chaque sortie porte un identifiant créé sur le téléphone et envoyé comme `id` : un second envoi ne
crée pas de doublon.

## 1-D Écran blanc sans Supabase
**Fichier** `src/lib/supabase.ts`. **Test** `supabase.test.ts`.
**Cause** `createClient("")` lève une erreur au chargement.
**Attendu** Sans configuration, l'appli fonctionne hors compte et la connexion est masquée.

## 1-E Fausse « sortie interrompue »
**Fichier** `trackStore.ts`, `savePath`. **Test** `useTracker.test.ts`.
**Cause** Une sauvegarde qui se termine après le Stop recrée une session active.
**Attendu** Sans session existante, `savePath` ne fait rien. Lecture et écriture se font dans une
même transaction.

## 1-F GPX illisible si le nom contient & ou <
**Fichier** `exportGpx.ts`. **Test** `exportGpx.test.ts`.
**Attendu** Échapper `&`, `<`, `>`, `"` et `'`. Ajouter l'espace de noms
`http://www.topografix.com/GPX/1/1`. Nettoyer le nom du fichier (`/`, `:`). Accepter aussi une
heure au format ISO dans `time`.

## 1-G Faux « hors trace »
**Fichier** `navigation.ts`. **Test** `navigation.test.ts`.
**Cause** L'écart est mesuré jusqu'au point le plus proche, pas jusqu'au segment. Sur un itinéraire
aux points espacés, on est déclaré hors trace en étant dessus.
**Attendu** Projeter la position sur les segments voisins. `currentCumDist` est interpolé.

## 1-H Durée gonflée par les pauses
**Fichier** `MapView.tsx`, `handleStop`. **Test** `Index.test.tsx`.
**Attendu** `durationS` vient de `getMovingMs()`. L'heure de départ d'une sortie reprise est celle
de son premier point, pas celle de la reprise.

## Essai sur téléphone
Sortie de 15 min avec : écran verrouillé 3 min, une pause, mode avion au moment du Stop, appli
fermée puis rouverte. La sortie doit apparaître dans « Mes sorties » au retour du réseau. Le trou
du verrouillage reste une ligne droite : seul le lot 3 le supprime.
