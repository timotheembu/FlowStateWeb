# Cahier des Charges & Architecture — FlowState (Web / CrazyGames)

## 1. Vision du Projet
Jeu de stratégie et de gestion de trafic urbain **FlowState** pour le Web (**Vite + TypeScript + PixiJS + HTML/CSS**) à destination de **CrazyGames**.
Esthétique *flat design* pastel : ombres portées douces, rubans d'asphalte lisses avec anticrénelage WebGL, page d'accueil dédiée, carrousel de sélection de cartes et HUD minimaliste.
Développement en **vibecoding itératif strict** : une seule étape à la fois, testée et validée sur une branche Git dédiée avant fusion sur `main`.

## 2. Architecture MVC Stricte
```text
flowstate-web/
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
- [x] **Étape 4g :** Identité **FlowState** (suppression intégrale de toute mention à l'ancien nom dans le code, l'interface et la documentation) et création d'une **Page d'accueil** au lancement du jeu menant vers le carrousel de cartes.
- [x] **Étape 4h :** Application de la nouvelle identité visuelle **FlowState** : fond `#FAF8F5`, palette tropicale vibrante (`#FF1493`, `#00F0FF`, `#FF6B00`, `#7B2CBF`, `#39FF14`), routes et autoroutes aériennes gris ardoise `#2B2E36` avec pointillés blancs, bâtiments vectoriels à contours nets et logo circulaire sur l'écran d'accueil.
- [x] **Étape 4i :** Circulation circulaire autour des ronds-points, trajectoire d'accès propre vers les parkings d'usines, pose des ronds-points par glisser-déposer avec aperçu en direct, et fusion visuelle/spatiale stricte (zéro chevauchement entre ronds-points, maisons, usines et routes).
- [x] **Étape 4j :** Déblocage de la construction à droite des usines, tracé diagonal tolérant (rayon de détection centré et lissage automatique `A -> B -> C` vers `A -> C`) et Pause interactive (`Espace` et bouton `⏸` / `▶` dans l'horloge).
- [x] **Étape 4k :** Conservation des angles droits et diagonales par rayon de détection centré (`0.62`), suppression des lignes blanches centrales sur les routes et ronds-points, et remplacement intégral des émojis par des icônes SVG vectorielles FlowState.
- [x] **Étape 4l :** Contrôle de vitesse `x2`, ville concentrée plus longtemps avant expansion lointaine, stock de routes plus tendu (initial et hebdomadaire), apparition différée de la 2e usine sur les doubles emplacements et icônes SVG dans les offres du lundi.
- [x] **Étape 4m :** Pose en glisser-déposer avec aperçu pour les feux de circulation et les autoroutes, autoroutes semi-transparentes laissant voir le réseau en dessous et déplacement d'une autoroute existante.
- [x] **Étape 4n :** Feux de circulation automatiques à capteurs de trafic (passent au vert dès qu'une voiture approche sur un axe libre), annulation du glisser-déposer en revenant sur le dock d'outils (retour automatique au mode Route), et orientation des Maisons (et de leur allée) dans les 8 directions incluant les diagonales.
- [x] **Étape 4o :** Récompenses hebdomadaires espacées toutes les **2 semaines** (difficulté accrue), animation d'onde circulaire à l'apparition d'une Maison, carte plein écran sans fond apparent et hachures diagonales sur les zones hors-limites en Mode Édition.
- [x] **Étape 4p :** Bouton d'inspection de la carte pendant le choix de bonus du lundi (icône SVG d'œil, raccourcis `Tab` / `V`, édition verrouillée) et retour automatique à l'outil Route après utilisation d'un bonus.
- [x] **Étape 5a :** Véhicules dessinés au-dessus des autoroutes, suppression de la ligne centrale des autoroutes avec transparence renforcée, minuteur de modification limité pendant la Pause, et liaison prioritaire entre chaque nouvelle Usine et les Maisons de même couleur qui apparaissent après elle.
- [x] **Étape 5b :** Alerte visuelle de saturation imminente sur les Usines, animation de zoom caméra sur l'Usine saturée au **Game Over** avec bilan (jours tenus et trajets effectués), et alignement exact des véhicules sur la courbe de Bézier des autoroutes.
- [x] **Étape 5c :** Développement intelligent de la ville par quartiers résidentiels et évolution des usines, routes fantômes à remboursement différé lors de la suppression, et cycle aller-retour complet des véhicules avec circulation sur la voie de droite.
- [x] **Étape 5d :** Équilibrage strict des couleurs (quota maximal de maisons par usine active et introduction rapide des autres couleurs), regroupement très serré des quartiers (rayon de 1 à 2 cases), conservation unique de la carte **Orléans**, et refonte de la page d'accueil avec arrière-plan réseau vectoriel top-down complet.
- [x] **Étape 5e :** Remplacement d'Orléans par les 6 villes internationales (**Paris**, **Amsterdam**, **Zurich**, **New York**, **Tokyo**, **Stockholm**), évolution dynamique des Usines vers le niveau 2 (toit agrandi, capacité et cadence doublées), et refonte de l'animation de la page d'accueil (routes à double voie, trajectoires continues sans disparition et contournement circulaire des ronds-points).
- [x] **Étape 5f :** Refonte géographique réaliste des 6 cartes (**Paris**, **Amsterdam**, **Zurich**, **New York**, **Tokyo**, **Stockholm**) d'après leur vraie topographie, et refonte éditoriale en écran partagé (split-screen) de la page de sélection des villes (liste typographique à droite, aperçu topographique et fiche descriptive avec bouton Jouer à gauche).
- [x] **Étape 5g :** Placement croisé et entrelacé des Usines et Quartiers (proximité inter-couleurs, distance minimale de 7 cases pour une même couleur, création de seconds quartiers distants), économie de routes resserrée (15 routes initiales, lots de 8 à 10 routes) et friction réaliste aux carrefours non régulés (ralentissement à 45 % et cédez-le-passage bref, fluidité conservée sur feux verts et ronds-points).
- [x] **Étape 5h :** Autoroutes aériennes à double voie unie (sans ligne de séparation centrale et avec circulation à droite), physique de conduite fluide (accélération, freinage anticipé, virages adoucis), **respect strict du code de la route** (priorité à droite, cédez-le-passage aux ronds-points, arrêt au feu rouge et anti-blocage des carrefours), et nouvelle identité visuelle architecturale pour les Usines évoluées de niveau 2.
- [x] **Étape 5i :** Rythme Web & Ergonomie Desktop : mode **Blitz** (3–5 min) en plus du mode Classique, raccourcis complets (`1`/`2`/`3`), feedback audio Web Audio API et tutoriel visuel sans texte au 1er niveau.
- [x] **Étape 5j :** Progression & Rétention : suppression complète du code de la route et du suivi de file, déblocage progressif des villes par paliers de score, Mode Nuit / Mode Daltonien et système de classements.
- [x] **Étape 5k :** Suivi de file strict sur une même voie sans superposition (adaptation progressive de la vitesse derrière le véhicule précédent sans bloquer les voies opposées ou perpendiculaires), stationnement visible des 2 voitures à l'entrée des Maisons (arrière/avant dépassant légèrement du garage sans rouler sur le toit), et délai minimal obligatoire empêchant l'apparition simultanée de deux Maisons.
- [x] **Étape 5l :** Exclusion stricte de l'emprise complète des Usines (bâtiment + parking + case d'accès) vis-à-vis des routes existantes et de la construction, et trajectoires fluides de manœuvre et de stationnement dans les places de parking des Usines et les garages des Maisons.
- [ ] **Étape 5m :** Intégration complète du SDK CrazyGames (`@crazygames/sdk` : sauvegarde Cloud, *Rewarded Ads*, *Midgame Ads*, événements `gameplayStart`/`gameplayStop`/`happytime` et build de production).