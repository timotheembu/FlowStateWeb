# FlowState

**FlowState** est un jeu de simulation et de gestion de trafic routier en vue de dessus (*top-down*), conçu pour le web avec une esthétique vectorielle néo-minimaliste aux couleurs vibrantes. Tracez et optimisez un réseau routier évolutif pour relier les zones résidentielles aux usines avant que le trafic ne sature la ville.

---

## Aperçu du gameplay

* **Construction organique :** Tracez des routes en lignes droites, en angles droits ou en diagonales en un seul glissement de souris, et réorientez les sorties des bâtiments selon vos besoins.
* **Infrastructures stratégiques :** Débloquez et déployez des **ponts**, des **tunnels**, des **feux de circulation** intelligents à capteurs, des **ronds-points** fluides et des **autoroutes aériennes** déplaçables.
* **Progression dynamique :** La ville s'étend progressivement autour de vous. Gérez vos ressources limitées et choisissez judicieusement vos améliorations toutes les deux semaines.
* **Cartes variées :** Jouez sur plusieurs environnements aux contraintes géographiques distinctes (*Orléans*, *Zurich*, *Manila*, *Rio de Janeiro*) avec plusieurs thèmes visuels.

---

## Contrôles et raccourcis clavier

### Souris
| Action | Commande |
| :--- | :--- |
| **Tracer une route / Réorienter une sortie** | Clic gauche maintenu + glisser |
| **Poser un Rond-point, Feu ou Autoroute** | Glisser-déposer depuis la barre d'outils (relâcher sur la barre pour annuler) |
| **Déplacer une Autoroute existante** | Clic gauche maintenu sur une extrémité ou le badge central + glisser |
| **Gommer une route ou une infrastructure** | Clic droit |
| **Déplacer la caméra** | Clic molette maintenu (ou glisser en mode observation) |
| **Zoomer / Dézoomer** | Molette de la souris |

### Clavier
| Touche | Action |
| :--- | :--- |
| `Espace` | Mettre le jeu en **Pause** / Reprendre (avec temps d'édition limité en pause) |
| `1` | Vitesse normale (**1x**) |
| `2` | Vitesse accélérée (**2x**) |
| `E` | Activer / Désactiver le **Mode Édition** (affichage de la grille et des zones hors-limites) |
| `Tab` ou `V` | Masquer temporairement les cartes de choix de bonus pour inspecter la carte |
| `Entrée` / `Espace` | Lancer la partie depuis l'écran d'accueil |

---

## Pile technique et architecture

* **Langage :** TypeScript (mode strict)
* **Moteur de rendu :** PixiJS v8 (WebGL vectoriel 2D haute performance)
* **Outil de build :** Vite
* **Architecture :** Modèle-Vue-Contrôleur (MVC) strictement découplé

```text
flowstate/
├── index.html                  # Point d'entrée HTML et conteneurs UI
├── package.json                # Dépendances et scripts npm
├── tsconfig.json               # Configuration TypeScript stricte
├── styles/
│   └── main.css                # Feuilles de style de l'interface (Flat Design)
└── src/
    ├── config.ts               # Constantes globales, palette, équilibrage et cartes
    ├── main.ts                 # Point d'entrée et boucle principale d'animation
    ├── models/                 # Logique métier pure (zéro dépendance DOM ou PixiJS)
    │   ├── Entity.ts           # Maisons, Usines, Parkings, Véhicules, Autoroutes, Feux
    │   ├── Grid.ts             # Grille 30x30, connectivité, ponts, tunnels, zones actives
    │   ├── Pathfinding.ts      # Algorithme A* pondéré (routes, ronds-points, autoroutes)
    │   └── ScoreManager.ts     # Persistance locale des meilleurs scores
    ├── controllers/            # Orchestration et interactions utilisateur
    │   ├── GameEngine.ts       # Boucle temporelle, spawns procéduraux, demandes, Game Over
    │   └── InputHandler.ts     # Gestion souris, glisser-déposer, raccourcis et caméra
    └── views/                  # Rendu graphique et interface utilisateur
        ├── PixiRenderer.ts     # Rendu WebGL multi-passes des routes, véhicules et effets
        └── UiManager.ts        # Écran d'accueil, carrousel de cartes, HUD et modales
```

---

## Installation et lancement en local

### 1. Prérequis
Assurez-vous d'avoir installé sur votre machine :
* **Node.js** (version `18.0` ou supérieure recommandée — [Télécharger Node.js](https://nodejs.org/))
* **npm** (inclus automatiquement avec Node.js)
* **Git** (optionnel, pour cloner le dépôt)

Pour vérifier que Node.js et npm sont bien installés, ouvrez un terminal (PowerShell, Invite de commandes ou Terminal macOS/Linux) et exécutez :
```bash
node -v
npm -v
```

### 2. Récupération du projet
Clonez le dépôt Git ou placez-vous dans le dossier du projet :
```bash
git clone <url-de-votre-depot> flowstate
cd flowstate
```

### 3. Installation des dépendances
Installez **PixiJS**, **Vite**, **TypeScript** et les outils associés via `npm` :
```bash
npm install
```

*(Note pour les utilisateurs Windows : si PowerShell bloque l'exécution de `npm`, exécutez une seule fois la commande `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` dans votre terminal).*

### 4. Lancer le serveur de développement
Démarrez le jeu en mode développement avec rechargement automatique à chaud (*Hot Module Replacement*) :
```bash
npm run dev
```
Ouvrez ensuite votre navigateur à l'adresse locale affichée dans le terminal (par défaut : **`http://localhost:5173`**).

---

## Scripts disponibles

| Commande | Description |
| :--- | :--- |
| `npm run dev` | Lance le serveur de développement local sur `http://localhost:5173`. |
| `npx tsc --noEmit` | Vérifie la validité stricte du typage TypeScript sans générer de fichiers. |
| `npm run build` | Compile et optimise l'application pour la production dans le dossier `dist/`. |
| `npm run preview` | Prévisualise localement la version compilée de production (`dist/`). |

---

## Déploiement (Build de production)

Pour générer une version prête à être hébergée sur une plateforme web (comme CrazyGames, itch.io ou un serveur statique) :

```bash
npx tsc --noEmit
npm run build
```

L'ensemble des fichiers optimisés (HTML, JavaScript minifié et CSS) sera généré dans le dossier **`dist/`**, prêt à être compressé au format `.zip` ou déployé directement.