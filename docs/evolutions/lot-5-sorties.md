# Lot 5 : sorties et bibliothèque de traces

**Dépend de** 1-C.

## 5-A Page d'une sortie
Route `/runs/:id` : carte, profil, temps au kilomètre, D+, allure, export GPX, renommer, notes.

## 5-B Liste utilisable hors ligne
Afficher ensemble les sorties en ligne et celles en attente d'envoi, avec leur état. Garder sur le
téléphone la liste et les 10 dernières sorties complètes. Utiliser TanStack Query, installé mais
jamais utilisé.

## 5-C Totaux
Semaine, mois, année : distance, D+, temps. Un graphique par semaine sur 12 semaines.

## 5-D Bibliothèque de traces
Garder plusieurs GPX au lieu d'un seul (`reference/current`). Migrer la trace existante.
« Refaire ce parcours » à partir d'une sortie.

## 5-E Base de données (avant 5-A)
Nouveau fichier `supabase/schema_2.sql` : table `routes`, champ `notes` sur `runs`, index
`(user_id, started_at desc)`, RLS partout. Fixer `search_path` sur `handle_new_user`, qui est en
`security definer`.

## 5-F Suppression du compte
Bouton qui supprime le compte et toutes ses sorties, après proposition d'export.
