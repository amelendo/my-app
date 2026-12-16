# Lot 7 : suivi en direct par les proches

**Dépend de** 1-C et du lot 3. Faire 7-A seul d'abord : il définit la sécurité.

## 7-A Conception et sécurité (SQL seulement)
Tables `live_sessions` et `live_points`. Le lien contient un jeton aléatoire d'au moins 128 bits,
stocké haché. Aucune lecture publique des tables : la page passe par une fonction SQL qui vérifie
jeton et expiration. Expiration 24 h après le départ, puis suppression des points. Tests : mauvais
jeton, jeton expiré, accès à la session d'un autre.

## 7-B Envoi depuis le téléphone
Un paquet de points toutes les 60 s, file d'attente IndexedDB en zone blanche, reprise dans l'ordre,
sans doublon. Requête native (`CapacitorHttp`) : Android bride celles de la WebView en arrière-plan.
Un échec d'envoi ne doit jamais gêner l'enregistrement.

## 7-C Page de suivi
Route publique `/live/:token` : position, tracé, distance, D+, heure du dernier point. En zone
blanche, afficher « dernière position il y a 12 min », jamais une position présentée comme actuelle.

## 7-D Vie privée
Partage désactivé par défaut, lancé à chaque sortie. Arrêt immédiat. Option pour masquer les 300
premiers mètres. Écrire dans l'interface que ce n'est pas un dispositif de secours.
