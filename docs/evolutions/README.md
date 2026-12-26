# Feuille de route Trail Navigator

Base analysée : commit `1c29195` du 13/09/2026.

| Lot | Objet | Pourquoi | Taille |
|---|---|---|---|
| 0 | Socle propre | **Fait** | - |
| 1 | Fiabilité de l'enregistrement | **Fait** (pull request n° 1) | - |
| 2 | Découpage du code | **Fait** | - |
| 3 | Application Android | Enregistrer écran éteint | Grand |
| 4 | Assistance en course | Alertes, D+ restant, points de passage, heure d'arrivée | Moyen |
| 5 | Sorties et bibliothèque de traces | Analyser et retrouver ses parcours | Moyen |
| 6 | Cartes réellement hors ligne | Remplace un cache de tuiles non garanti | Grand |
| 7 | Suivi en direct par les proches | Partage de position, zones blanches comprises | Grand |
| 8 | Terrain | Retour au départ, SOS, montée en cours, rappels boire et manger | Moyen |
| 9 | Atelier : tracer d'un geste | Boucles et tracés sur mesure en un geste, aimantés sur les sentiers | Moyen |

Les lots 0, 1 et 2 sont faits. Continuer par 8-A et 8-B (courts, utiles tout de suite), puis le lot 3.
 Chaque lot indique ses dépendances.

## Mode d'emploi
1. `git switch main && git pull && git switch -c lot-8`
2. Nouvelle session OpenCode. Demander : « Réalise le ticket 8-A de
   docs/evolutions/lot-8-terrain.md en suivant AGENTS.md. »
3. Autre session : « Relis le diff en cours sans rien modifier. Cherche d'abord une perte possible
   de sortie, une régression GPS, un test affaibli, un changement hors ticket. »
4. Relire le diff soi-même, puis `git commit`
5. En fin de lot : `npm run check`, essai sur téléphone, fusion

Tous les tests doivent passer avant et après chaque
ticket.
