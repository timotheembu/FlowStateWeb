import {
  CARTES_DISPONIBLES,
  CASE_EAU,
  CASE_MONTAGNE,
  CONFIG_APERCU_CARTE,
  CONFIG_CONTROLES,
  DefinitionCarte,
  IdentifiantCarte,
  IdentifiantTheme,
  ORDRE_CARTES_CARROUSEL,
  OffreHebdomadaire,
  OutilEdition,
  TAILLE_GRILLE,
  THEMES_VISUELS,
} from '../config';
import { Grille } from '../models/Grid';
import { ScoreManager } from '../models/ScoreManager';

export interface CallbacksUiManager {
  readonly surLancerPartie: (
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
  ) => void;
  readonly surRetourMenu: () => void;
  readonly surRejouer: () => void;
  readonly surChoixOffreLundi: (indexOffre: number) => void;
  readonly surSelectionOutil: (outil: OutilEdition) => void;
  readonly surBasculeModeEdition: () => void;
  readonly surBasculePause: () => void;
  readonly surDebutGlisserRondPoint?: (
    clientX: number,
    clientY: number,
  ) => void;
}

function nombreVersHexCss(couleur: number): string {
  return `#${couleur
    .toString(CONFIG_APERCU_CARTE.baseHexadecimale)
    .padStart(CONFIG_APERCU_CARTE.hexPrefixeLongueur, '0')}`;
}

/**
 * Gestionnaire de l'interface HTML/CSS :
 * Carrousel des 4 villes avec aperçu miniature et variantes de couleur,
 * HUD en jeu (score, horloge, dock d'outils circulaire) et modales Lundi / Game Over.
 */
export class UiManager {
  private readonly scoreManager: ScoreManager;
  private readonly callbacks: CallbacksUiManager;
  private indexCarteActive: number;
  private estSurPageAccueil: boolean;
  private readonly themesChoisisParCarte: Map<IdentifiantCarte, IdentifiantTheme>;

  private readonly ecranAccueil: HTMLElement;
  private readonly recordGlobalAccueil: HTMLElement;
  private readonly scoreCumuleAccueil: HTMLElement;
  private readonly ecranMenu: HTMLElement;
  private readonly pisteCarrousel: HTMLElement;
  private readonly hudJeu: HTMLElement;
  private readonly valeurScore: HTMLElement;
  private readonly texteJour: HTMLElement;
  private readonly aiguilleHorloge: HTMLElement;
  private readonly btnPauseJeu: HTMLElement;
  private readonly stockRoutes: HTMLElement;
  private readonly stockFeux: HTMLElement;
  private readonly stockRondsPoints: HTMLElement;
  private readonly stockAutoroutes: HTMLElement;
  private readonly stockPonts: HTMLElement;
  private readonly stockTunnels: HTMLElement;
  private readonly btnModeEdition: HTMLElement;
  private readonly modaleLundi: HTMLElement;
  private readonly conteneurOffresLundi: HTMLElement;
  private readonly modaleGameOver: HTMLElement;
  private readonly scoreFinalGameOver: HTMLElement;
  private readonly meilleurScoreGameOver: HTMLElement;

  constructor(scoreManager: ScoreManager, callbacks: CallbacksUiManager) {
    this.scoreManager = scoreManager;
    this.callbacks = callbacks;
    this.indexCarteActive = 0;
    this.estSurPageAccueil = true;
    this.themesChoisisParCarte = new Map<IdentifiantCarte, IdentifiantTheme>();

    for (const id of ORDRE_CARTES_CARROUSEL) {
      this.themesChoisisParCarte.set(
        id,
        CARTES_DISPONIBLES[id].themeParDefaut,
      );
    }

    this.ecranAccueil = this.obtenirElement('ecran-accueil');
    this.recordGlobalAccueil = this.obtenirElement('record-global-accueil');
    this.scoreCumuleAccueil = this.obtenirElement('score-cumule-accueil');
    this.ecranMenu = this.obtenirElement('ecran-menu');
    this.pisteCarrousel = this.obtenirElement('piste-carrousel');
    this.hudJeu = this.obtenirElement('hud-jeu');
    this.valeurScore = this.obtenirElement('valeur-score');
    this.texteJour = this.obtenirElement('texte-jour');
    this.aiguilleHorloge = this.obtenirElement('aiguille-horloge');
    this.btnPauseJeu = this.obtenirElement('btn-pause-jeu');
    this.stockRoutes = this.obtenirElement('stock-routes');
    this.stockFeux = this.obtenirElement('stock-feux');
    this.stockRondsPoints = this.obtenirElement('stock-ronds-points');
    this.stockAutoroutes = this.obtenirElement('stock-autoroutes');
    this.stockPonts = this.obtenirElement('stock-ponts');
    this.stockTunnels = this.obtenirElement('stock-tunnels');
    this.btnModeEdition = this.obtenirElement('btn-mode-edition');
    this.modaleLundi = this.obtenirElement('modale-lundi');
    this.conteneurOffresLundi = this.obtenirElement('conteneur-offres-lundi');
    this.modaleGameOver = this.obtenirElement('modale-gameover');
    this.scoreFinalGameOver = this.obtenirElement('score-final-gameover');
    this.meilleurScoreGameOver = this.obtenirElement('meilleur-score-gameover');

    this.attacherEvenementsStatiques();
    this.mettreAJourStatistiquesAccueil();
    this.rendreCarrousel();
  }

  public afficherPageAccueil(): void {
    this.estSurPageAccueil = true;
    this.mettreAJourStatistiquesAccueil();
    this.ecranAccueil.classList.remove('masque');
    this.ecranMenu.classList.add('masque');
    this.hudJeu.classList.add('masque');
    this.modaleLundi.classList.add('masque');
    this.modaleGameOver.classList.add('masque');
  }

  public afficherMenuPrincipal(): void {
    this.estSurPageAccueil = false;
    this.ecranAccueil.classList.add('masque');
    this.ecranMenu.classList.remove('masque');
    this.hudJeu.classList.add('masque');
    this.modaleLundi.classList.add('masque');
    this.modaleGameOver.classList.add('masque');
    this.rendreCarrousel();
  }

  public afficherHudJeu(): void {
    this.estSurPageAccueil = false;
    this.ecranAccueil.classList.add('masque');
    this.ecranMenu.classList.add('masque');
    this.hudJeu.classList.remove('masque');
    this.modaleLundi.classList.add('masque');
    this.modaleGameOver.classList.add('masque');
  }

  private mettreAJourStatistiquesAccueil(): void {
    let recordGlobal = 0;
    let totalCumule = 0;
    for (const id of ORDRE_CARTES_CARROUSEL) {
      const meilleur = this.scoreManager.obtenirMeilleurScore(id);
      totalCumule += meilleur;
      if (meilleur > recordGlobal) {
        recordGlobal = meilleur;
      }
    }
    this.recordGlobalAccueil.textContent = String(recordGlobal);
    this.scoreCumuleAccueil.textContent = String(totalCumule);
  }

  public mettreAJourHud(
    grille: Grille,
    score: number,
    jourAbrege: string,
    progressionJour: number,
    outilActif: OutilEdition,
    modeEdition: boolean,
    enPause: boolean,
  ): void {
    this.valeurScore.textContent = String(score);
    this.texteJour.textContent = jourAbrege;
    const angle = progressionJour * CONFIG_APERCU_CARTE.degresTourComplet;
    this.aiguilleHorloge.style.transform = `translateX(-50%) rotate(${angle}deg)`;

    if (enPause) {
      this.btnPauseJeu.textContent = '▶';
      this.btnPauseJeu.classList.add('en-pause');
    } else {
      this.btnPauseJeu.textContent = '⏸';
      this.btnPauseJeu.classList.remove('en-pause');
    }

    this.stockRoutes.textContent = String(grille.obtenirStockRoutes());
    this.stockFeux.textContent = String(grille.obtenirStockFeux());
    this.stockRondsPoints.textContent = String(grille.obtenirStockRondsPoints());
    this.stockAutoroutes.textContent = String(grille.obtenirStockAutoroutes());
    this.stockPonts.textContent = String(grille.obtenirStockPonts());
    this.stockTunnels.textContent = String(grille.obtenirStockTunnels());

    const boutonsOutils = this.hudJeu.querySelectorAll<HTMLElement>(
      '.btn-dock[data-outil]',
    );
    for (const bouton of boutonsOutils) {
      if (bouton.dataset.outil === outilActif) {
        bouton.classList.add('actif');
      } else {
        bouton.classList.remove('actif');
      }
    }

    if (modeEdition) {
      this.btnModeEdition.classList.add('edition-active');
    } else {
      this.btnModeEdition.classList.remove('edition-active');
    }
  }

  public afficherModaleLundi(offres: readonly OffreHebdomadaire[]): void {
    this.conteneurOffresLundi.innerHTML = '';

    for (let i = 0; i < offres.length; i += 1) {
      const offre = offres[i];
      const bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'carte-offre-lundi';

      const titre = document.createElement('span');
      titre.className = 'titre-offre-lundi';
      titre.textContent = offre.titre;

      const desc = document.createElement('span');
      desc.className = 'desc-offre-lundi';
      desc.textContent = offre.description;

      bouton.appendChild(titre);
      bouton.appendChild(desc);

      bouton.addEventListener('click', () => {
        this.modaleLundi.classList.add('masque');
        this.callbacks.surChoixOffreLundi(i);
      });

      this.conteneurOffresLundi.appendChild(bouton);
    }

    this.modaleLundi.classList.remove('masque');
  }

  public afficherModaleGameOver(scoreFinal: number, meilleurScore: number): void {
    this.scoreFinalGameOver.textContent = String(scoreFinal);
    this.meilleurScoreGameOver.textContent = String(meilleurScore);
    this.modaleGameOver.classList.remove('masque');
  }

  private attacherEvenementsStatiques(): void {
    const btnAccueilJouer = this.obtenirElement('btn-accueil-jouer');
    btnAccueilJouer.addEventListener('click', () => {
      this.afficherMenuPrincipal();
    });

    const btnRetourAccueil = this.obtenirElement('btn-retour-accueil');
    btnRetourAccueil.addEventListener('click', () => {
      this.afficherPageAccueil();
    });

    window.addEventListener('keydown', (evenement: KeyboardEvent) => {
      if (!this.estSurPageAccueil) {
        return;
      }
      if (
        evenement.code === CONFIG_CONTROLES.toucheValiderEntree ||
        evenement.code === CONFIG_CONTROLES.toucheValiderEspace
      ) {
        evenement.preventDefault();
        this.afficherMenuPrincipal();
      }
    });

    const btnPrec = this.obtenirElement('btn-carrousel-prec');
    const btnSuiv = this.obtenirElement('btn-carrousel-suiv');

    btnPrec.addEventListener('click', () => {
      this.indexCarteActive =
        (this.indexCarteActive - 1 + ORDRE_CARTES_CARROUSEL.length) %
        ORDRE_CARTES_CARROUSEL.length;
      this.rendreCarrousel();
    });

    btnSuiv.addEventListener('click', () => {
      this.indexCarteActive =
        (this.indexCarteActive + 1) % ORDRE_CARTES_CARROUSEL.length;
      this.rendreCarrousel();
    });

    const btnRetourMenu = this.obtenirElement('btn-retour-menu');
    btnRetourMenu.addEventListener('click', () => {
      this.callbacks.surRetourMenu();
    });

    const btnRejouer = this.obtenirElement('btn-rejouer');
    btnRejouer.addEventListener('click', () => {
      this.modaleGameOver.classList.add('masque');
      this.callbacks.surRejouer();
    });

    const btnGameOverMenu = this.obtenirElement('btn-gameover-menu');
    btnGameOverMenu.addEventListener('click', () => {
      this.modaleGameOver.classList.add('masque');
      this.callbacks.surRetourMenu();
    });

    const boutonsOutils = this.hudJeu.querySelectorAll<HTMLElement>(
      '.btn-dock[data-outil]',
    );
    for (const bouton of boutonsOutils) {
      bouton.addEventListener('click', () => {
        const outil = bouton.dataset.outil as OutilEdition | undefined;
        if (outil !== undefined) {
          this.callbacks.surSelectionOutil(outil);
        }
      });

      if (bouton.dataset.outil === 'ROND_POINT') {
        bouton.addEventListener('pointerdown', (evenement: PointerEvent) => {
          if (evenement.button !== CONFIG_CONTROLES.boutonSourisGauche) {
            return;
          }
          evenement.preventDefault();
          this.callbacks.surSelectionOutil('ROND_POINT');
          if (this.callbacks.surDebutGlisserRondPoint !== undefined) {
            this.callbacks.surDebutGlisserRondPoint(
              evenement.clientX,
              evenement.clientY,
            );
          }
        });
      }
    }

    this.btnModeEdition.addEventListener('click', () => {
      this.callbacks.surBasculeModeEdition();
    });

    this.btnPauseJeu.addEventListener('click', () => {
      this.callbacks.surBasculePause();
    });
  }

  private rendreCarrousel(): void {
    this.pisteCarrousel.innerHTML = '';

    for (let i = 0; i < ORDRE_CARTES_CARROUSEL.length; i += 1) {
      const carteId = ORDRE_CARTES_CARROUSEL[i];
      const definition = CARTES_DISPONIBLES[carteId];
      const estActive = i === this.indexCarteActive;

      const elementCarte = this.creerCarteCarrousel(definition, i, estActive);
      this.pisteCarrousel.appendChild(elementCarte);
    }
  }

  private creerCarteCarrousel(
    definition: DefinitionCarte,
    index: number,
    estActive: boolean,
  ): HTMLElement {
    const article = document.createElement('article');
    article.className = 'carte-ville';
    if (estActive) {
      article.classList.add('active');
    } else {
      article.addEventListener('click', () => {
        this.indexCarteActive = index;
        this.rendreCarrousel();
      });
    }

    const entete = document.createElement('div');
    entete.className = 'entete-carte-ville';
    entete.style.backgroundColor = definition.couleurEnteteCss;

    const titre = document.createElement('h2');
    titre.className = 'nom-carte-ville';
    titre.textContent = definition.nom;

    const badgeBest = document.createElement('span');
    badgeBest.className = 'best-carte-ville';
    const meilleur = this.scoreManager.obtenirMeilleurScore(definition.id);
    badgeBest.textContent = `Best: ${meilleur}`;

    entete.appendChild(titre);
    entete.appendChild(badgeBest);
    article.appendChild(entete);

    const corps = document.createElement('div');
    corps.className = 'corps-carte-ville';

    const themeActif =
      this.themesChoisisParCarte.get(definition.id) ?? definition.themeParDefaut;

    const canvasApercu = this.creerApercuMiniature(definition.id, themeActif);
    corps.appendChild(canvasApercu);

    const conteneurPastilles = document.createElement('div');
    conteneurPastilles.className = 'pastilles-themes';

    for (const idTheme of definition.variantesThemes) {
      const pastille = document.createElement('button');
      pastille.type = 'button';
      pastille.className = 'pastille-theme';
      if (idTheme === themeActif) {
        pastille.classList.add('selectionnee');
      }
      const infosTheme = THEMES_VISUELS[idTheme];
      pastille.title = infosTheme.nom;
      pastille.style.backgroundColor = nombreVersHexCss(infosTheme.eau);

      pastille.addEventListener('click', (evenement: MouseEvent) => {
        evenement.stopPropagation();
        this.themesChoisisParCarte.set(definition.id, idTheme);
        this.rendreCarrousel();
      });

      conteneurPastilles.appendChild(pastille);
    }
    corps.appendChild(conteneurPastilles);

    const description = document.createElement('p');
    description.className = 'description-carte-ville';
    description.textContent = definition.description;
    corps.appendChild(description);

    const btnJouer = document.createElement('button');
    btnJouer.type = 'button';
    btnJouer.className = 'btn-jouer-carte';
    btnJouer.textContent = 'Jouer';
    btnJouer.addEventListener('click', (evenement: MouseEvent) => {
      evenement.stopPropagation();
      const themeChoisi =
        this.themesChoisisParCarte.get(definition.id) ??
        definition.themeParDefaut;
      this.callbacks.surLancerPartie(definition.id, themeChoisi);
    });
    corps.appendChild(btnJouer);

    article.appendChild(corps);
    return article;
  }

  private creerApercuMiniature(
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
  ): HTMLCanvasElement {
    const taille = CONFIG_APERCU_CARTE.tailleCanvasApercuPx;
    const canvas = document.createElement('canvas');
    canvas.width = taille;
    canvas.height = taille;
    canvas.className = 'apercu-rond-ville';

    const ctx = canvas.getContext('2d');
    if (ctx === null) {
      return canvas;
    }

    const theme = THEMES_VISUELS[themeId];
    const grilleApercu = new Grille(carteId);
    const tailleCellule = taille / TAILLE_GRILLE;

    ctx.fillStyle = nombreVersHexCss(theme.fondTerrain);
    ctx.fillRect(0, 0, taille, taille);

    for (let y = 0; y < TAILLE_GRILLE; y += 1) {
      for (let x = 0; x < TAILLE_GRILLE; x += 1) {
        const typeCase = grilleApercu.obtenirCase(x, y);
        if (typeCase === CASE_EAU) {
          ctx.fillStyle = nombreVersHexCss(theme.eau);
          ctx.fillRect(
            x * tailleCellule,
            y * tailleCellule,
            tailleCellule + 1,
            tailleCellule + 1,
          );
        } else if (typeCase === CASE_MONTAGNE) {
          ctx.fillStyle = nombreVersHexCss(theme.montagne);
          ctx.fillRect(
            x * tailleCellule,
            y * tailleCellule,
            tailleCellule + 1,
            tailleCellule + 1,
          );
        }
      }
    }

    return canvas;
  }

  private obtenirElement(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (el === null) {
      throw new Error(`Élément DOM #${id} introuvable.`);
    }
    return el;
  }
}
