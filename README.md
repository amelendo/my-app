# Trail Navigator

Application web de suivi GPS et de navigation sur trace GPX pour le trail.

- Import d'une trace GPX, distance restante, alerte hors trace, profil d'élévation
- Sortie libre, pause, reprise d'une sortie interrompue
- Utilisable hors ligne, cartes téléchargeables avant le départ
- Compte facultatif : les sorties sont gardées sur le téléphone, puis envoyées

## Installation

```bash
npm ci
cp .env.example .env   # renseigner le jeton Mapbox
npm run dev            # http://localhost:8080
```

## Commandes

| Commande | Effet |
|---|---|
| `npm run dev` | Serveur local |
| `npm test` | Tests |
| `npm run check` | Types, lint, tests et build |

Déploiement : [DEPLOY.md](DEPLOY.md). Évolutions prévues :
[docs/evolutions](docs/evolutions/README.md). Consignes pour les agents : [AGENTS.md](AGENTS.md).
