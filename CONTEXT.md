# Cahier des Charges & Architecture — Mini Motorways (Web / CrazyGames)

## 1. Vision du Projet
Portage moderne du clone de **Mini Motorways** vers le Web (**Vite + TypeScript + PixiJS + HTML/CSS**) à destination de **CrazyGames**.
Esthétique *flat design* pastel inspirée de l'original : ombres portées douces, rubans d'asphalte lisses avec anticrénelage WebGL, carrousel de sélection de cartes et HUD minimaliste.
Développement en **vibecoding itératif strict** : une seule étape à la fois, testée et validée sur une branche Git dédiée avant fusion sur `main`.

## 2. Architecture MVC Stricte
```text
mini-motorways-web/
├── index.html                  # Structure du Canvas WebGL et des overlays HUD / Menus
├── package.json
├── tsconfig.json
├── src/
│   ├── main.ts                 # Point d'entrée et boucle de jeu
│   ├── config.ts               # Centralisation de toutes les constantes et thèmes RGB/Hex
│   ├── models/                 # Logique métier pure (AUCUN import de pixi.js ni de DOM)
│   │   ├── Grid.ts             # Grille 30x30, terrains, graphe de connexions explicites, stocks
│   │   ├── Entity.ts           # Maison, Usine (demandes), Voiture (aller-retour, double sens)
│   │   ├── Pathfinding.ts      # Algorithme A* 8 directions avec coût diagonal et autoroutes
│   │   └── ScoreManager.ts     # Sauvegarde des meilleurs scores (localStorage)
│   ├── views/                  # Rendu graphique WebGL & Interface
│   │   ├── PixiRenderer.ts     # Rendu WebGL (reliefs organiques, asphalte lisse, ombres, caméra)
│   │   └── UiManager.ts        # Gestion des menus HTML/CSS (Carrousel, HUD, Choix du Lundi)
│   └── controllers/            # Orchestration et entrées utilisateur
│       ├── GameEngine.ts       # Boucle temporelle, horloge, spawn progressif, Game Over
│       └── InputHandler.ts     # Souris (zoom, tracé diagonal/angles, réorientation sorties)
└── styles/
    └── main.css                # Styles flat design pastel, cartes du carrousel et dock d'outils


Roadmap Itérative

- [x] Étape 1 : Initialisation Vite + TypeScript + PixiJS, arborescence MVC, config.ts (thèmes pastel Orléans, Zurich, Manila, Rio de Janeiro), Grid.ts (terrains eau/montagne) et rendu WebGL d'une carte avec caméra zoomable et ombres portées douces.
- [x] Étape 2 : Portage complet du modèle de jeu (Entity.ts, Pathfinding.ts A* 8 directions, connexions explicites, sorties orientables des Maisons et Usines) et rendu WebGL haute qualité (rubans d'asphalte lisses, parkings d'usines, voitures à double sens).
- [x] Étape 3 : Interactions complètes (InputHandler.ts : tracé angles droits/diagonales, nettoyage demi-tours, réorientation des sorties, Mode Édition [E], infrastructures spéciales : Ponts, Tunnels, Feux, Ronds-points, Autoroutes en courbe de Bézier).
- [x] Étape 4 : Boucle complète (GameEngine.ts : spawn progressif, horloge, choix hebdomadaire du lundi, Game Over) et interface HTML/CSS complète (Menu carrousel des 4 villes avec aperçu et variantes de couleur, dock d'outils circulaire, localStorage des meilleurs scores).
- [x] **Étape 4b :** Grandes usines multi-cases (emprise de 6 cases avec grand parking), doubles usines partageant un parking commun (apparition rare), repos des voitures à la maison, seuil de défaite à 10 retards par usine et tracé libre angles droits / diagonales.
- [x] **Étape 4c :** Équilibrage du début de partie : apparition très lente et progressive, stocks initiaux d'infrastructures spéciales à zéro (ponts, tunnels, autoroutes), contrainte d'accessibilité terrestre sans pont ni tunnel en début de partie, et dézoom caméra retardé.
- [x] **Étape 4d :** Caméra ultra-rapprochée au démarrage (expansion très progressive jusqu'à la fin de partie) et offres hebdomadaires intelligentes du lundi (proposition ciblée de Pont, Tunnel ou Autoroute selon les prochains spawns prévus).
- [x] **Étape 4e :** Franchissement complet des Ponts et Tunnels (consommés uniquement au retour sur la terre ferme), tracé continu sans relâcher la souris après réorientation de la sortie d'une Maison, et verrouillage du dézoom manuel au-delà du zoom courant de la partie.
- [x] **Étape 4f :** Récompenses hebdomadaires du lundi adaptées au terrain et à l'avancement (pas d'autoroutes en début de partie, priorité aux ronds-points et feux, zéro pont/tunnel si la carte ne contient pas d'eau ou de montagne).
- [ ] **Étape 4g :** Identité **FlowState** (suppression intégrale de toute mention à *Mini Motorways* dans le code, l'interface et la documentation) et création d'une **Page d'accueil** au lancement du jeu menant vers le carrousel de cartes.
- [ ] **Étape 5 :** Intégration du SDK CrazyGames (`@crazygames/sdk` : événements `gameplayStart`, `gameplayStop`, `happytime` et build de production optimisé).