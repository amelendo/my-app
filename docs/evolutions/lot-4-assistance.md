# Lot 4 : assistance en course

**Dépend des** lots 1 et 2. Utile surtout avec le lot 3.

## 4-A Alerte hors trace
Vibration et voix française (`speechSynthesis`), en plus du texte. Déclencher après 3 positions
consécutives hors trace, redire au plus une fois par minute, annoncer le retour sur la trace.
Utiliser `src/core/announcer.ts` s'il existe déjà (ticket 8-D), sinon le créer.
Le texte s'affiche déjà sur les vues Données et Carte.

## 4-B D+ restant et profil en course
Cumuler D+ et D- pour chaque point de la trace, avec le seuil de 3 m du parseur. Afficher le D+
restant et les 2 prochains kilomètres de profil sur l'écran de course.

## 4-C Points de passage
Lire les `wpt` du GPX en plus de la trace (ignorés si une trace existe). Les placer sur la carte et
le profil. Afficher le prochain : nom, distance, D+.

## 4-D Heure d'arrivée et barrières horaires
Estimer avec la distance-effort : `km + D+ / 100`. Allure d'effort = moyenne des 30 dernières
minutes. Saisie d'une heure limite par point de passage ; marge en vert, orange (moins de 15 min),
rouge. Ne rien afficher avant 10 minutes de course.

## 4-E Boucles et aller-retour
Quand deux portions se touchent, `computeNavInfo` peut sauter sur la mauvaise. À distance proche,
préférer la portion la plus proche de l'avancement actuel. Tests : boucle, départ = arrivée,
aller-retour.

## 4-F Temps au kilomètre
Tour automatique à chaque kilomètre, annonce vocale désactivable.
