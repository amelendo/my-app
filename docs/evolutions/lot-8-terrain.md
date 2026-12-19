# Lot 8 : sécurité et confort sur le terrain

**Dépend du** lot 2. 8-C dépend aussi de 4-B. Ordre conseillé : 8-A, 8-B, 8-C, 8-D.
Aucun de ces tickets ne doit arrêter, mettre en pause ou modifier l'enregistrement en cours.

## 8-A Retour au départ
**But** Revenir sur ses pas sans réseau, si l'on est perdu ou blessé.
**À faire** Fonction pure `buildReturnTrack(path)` dans `src/core/returnTrack.ts` : tracé parcouru à
l'envers, points espacés d'au moins 10 m (garder toujours le premier et le dernier), `cumDist`
recalculé depuis 0. En course, bouton « Retour au départ » sur la vue Carte, avec confirmation.
La navigation (distance restante, hors trace, « Voir tout ») utilise alors ce tracé, dessiné d'une
couleur différente. La recherche du point le plus proche repart de zéro.
Bouton « Reprendre ma trace » pour annuler (« Arrêter le retour » en sortie libre).
Le mode retour survit à la fermeture de l'appli : l'enregistrer avec la session.
**Tests** Ordre inversé ; distance totale proche de l'original ; moins de 2 points = bouton
désactivé ; l'enregistrement continue et sa distance augmente pendant le retour ; reprise après
fermeture ; fonctionne en sortie libre.
**Limite à afficher** Après un trou GPS, le retour est une ligne droite : signaler tout segment de
plus de 100 m par « tracé incertain » et le dessiner en pointillés.

## 8-B Bouton SOS
**But** Donner sa position exacte, même sans Internet.
**À faire** Bouton SOS sur les vues Données et Carte, appui maintenu 1,2 s (réutiliser `HoldButton`).
Il ouvre un écran avec, en gros caractères : latitude et longitude à 5 décimales, altitude si
connue, précision en mètres, heure de cette position. Puis trois actions :
1. « Appeler le 112 » : lien `tel:112`.
2. « SMS à mon contact » : lien `sms:` pré-rempli avec position, heure et lien de carte.
3. « Copier la position ».
Contact d'urgence (nom, numéro) saisi avant la course et gardé sur le téléphone seulement.
Sans contact, le SMS s'ouvre sans destinataire.
**Règles** Rien n'est envoyé ni appelé sans un geste de l'utilisateur. Ne jamais écrire « message
envoyé » : l'appli ne peut pas le savoir. Si la position date de plus de 2 minutes, afficher son âge
en rouge, dans l'écran et dans le SMS. Sans position, l'appel reste possible.
**Tests** Fonction pure `buildSosMessage` : position normale, ancienne, imprécise, sans altitude,
sans position ; accents et retours à la ligne bien encodés dans le lien.
**À vérifier par Angel** SMS pré-rempli sur Android et sur iPhone, dont le format de lien peut
différer. Ne pas appeler le 112 pour tester : vérifier seulement que le numéro s'affiche.

## 8-C Montée en cours
**But** Savoir ce qu'il reste à grimper.
**À faire** Fonction pure `findClimbs(track)` dans `src/core/climbs.ts`, calculée une fois au
chargement. Altitude d'abord lissée sur 100 m de distance. Une montée gagne au moins 50 m de D+,
avec une pente moyenne d'au moins 4 %. Une descente de moins de 20 m ne la coupe pas.
Valeurs en constantes nommées, pour pouvoir les régler.
Sur l'écran Données, pendant une montée : « Montée 3 sur 7 », distance et D+ jusqu'au sommet, pente
des 100 prochains mètres. Entre deux montées : distance avant la prochaine. Hors trace, en sortie
libre ou sans altitude : ne rien afficher. Colorer les montées sur `ElevationProfile`.
**Tests** Plat ; une montée ; deux montées séparées par 10 m de descente (une seule) puis par 40 m
(deux) ; bruit de plus ou moins 3 m sur du plat (aucune) ; trace sans altitude ; départ en pleine
montée.

## 8-D Rappels boire et manger
**But** Ne pas oublier de s'alimenter.
**À faire** Avant le départ, deux réglages séparés : boire (arrêt, 15, 20 ou 30 min) et manger
(arrêt, 30, 45 ou 60 min), gardés pour la fois suivante. Arrêt par défaut.
Compter sur le temps en mouvement (`getMovingMs`), donc rien pendant une pause.
Créer `src/core/announcer.ts` : vibration, voix française, texte. Chaque canal absent est ignoré sans
erreur (pas de vibration sur iPhone). Le ticket 4-A réutilisera ce module.
Deux rappels au même moment donnent une seule annonce : « Pensez à boire et à manger ».
Après un blocage du téléphone, n'annoncer qu'une fois, sans rattraper les rappels manqués.
**Tests** Fonction pure `dueReminders(previousMs, currentMs, settings)` : échéance simple, deux en
même temps, saut de 2 heures, réglage sur arrêt.
**Limite à afficher** Version web : rappels garantis seulement écran allumé. Écran éteint : lot 3.

## Essai sur le terrain
Sortie connue de 5 km, avec une montée : lancer le retour à mi-parcours et revenir au départ,
ouvrir l'écran SOS en mode avion, comparer la montée annoncée au terrain, vérifier un rappel
« boire » réglé à 15 min.
