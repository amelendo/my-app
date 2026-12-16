# Lot 6 : cartes réellement hors ligne

**Dépend du** lot 2.
**Problème** Une carte cachée visite chaque tuile pour remplir le cache du navigateur. C'est lent
(0,45 s par tuile selon l'estimation du code), purgé si le stockage sature, limité à 6 000 entrées
et 30 jours. Rien ne garantit que la zone est là au départ.

## 6-A Étude avant code (aucune modification)
Comparer pour 20 km sur 20 km : Mapbox actuel ; MapLibre GL avec Plan IGN ; MapLibre GL avec un
fichier PMTiles issu d'OpenStreetMap. Critères : conditions d'usage hors ligne, poids, lisibilité
des sentiers et courbes de niveau, coût, quotas. Citer les sources. Écrire le résultat dans
`docs/evolutions/lot-6-decision.md`. **Angel décide avant 6-B.**
Piste à étudier en premier : MapLibre et PMTiles, un fichier unique par zone, donc vérifiable.

## 6-B Isoler la carte
Interface `MapAdapter` : créer, tracer, recentrer, placer un repère. MapView n'importe plus Mapbox.

## 6-C Nouveau fond de carte
Derrière l'interface, activable par configuration. Mentions légales visibles.

## 6-D Zones hors ligne
Page « Mes zones » : nom, poids, date, suppression. Vérification après téléchargement. Pastille
« prête hors ligne » sur la trace avant le départ.

## 6-E Retirer l'ancien système
Seulement après deux sorties réelles réussies en mode avion.
