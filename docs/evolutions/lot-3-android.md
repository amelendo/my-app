# Lot 3 : application Android

**Dépend de** 2-B. **But** enregistrer écran éteint, téléphone dans le sac.

## 3-A Ajouter Capacitor
`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`. Choisir la version d'après la
compatibilité du greffon de 3-B. Identifiant d'application à demander à Angel : définitif une fois
publié. Le site Vercel continue sans changement. Pas de service worker dans l'appli Android.

## 3-B GPS en arrière-plan
Greffon `@capacitor-community/background-geolocation`, derrière `locationSource`.
- `android.useLegacyBridge: true` : sans cela, les positions s'arrêtent après environ 5 minutes en
  arrière-plan.
- `backgroundMessage` renseigné : c'est ce qui active l'arrière-plan et la notification.
- `distanceFilter: 3`, `stale: false`.
- Android 13 et plus : demander l'autorisation de notification.
- Écrire les points dans IndexedDB au fil de l'eau. Pas d'envoi réseau pendant la course : Android
  bride les requêtes de la WebView en arrière-plan.

## 3-C Autorisations expliquées
Écran avant la première course : position précise, notification, optimisation de batterie. Chaque
refus a un message clair et un bouton vers les réglages.

## 3-D Connexion Google
Le retour de connexion doit revenir dans l'appli par lien profond, pas dans le navigateur.

## 3-E Fichiers
Ouvrir un GPX depuis un mail ou un gestionnaire de fichiers. Exporter par la feuille de partage
Android plutôt que par un lien de téléchargement.

## Essai décisif
Deux heures de sortie, écran éteint. Comparer avec une montre : écart de distance inférieur à 3 %,
aucun trou de plus de 30 s, batterie consommée notée.
