import {
  CARTES_DISPONIBLES,
  CASE_EAU,
  CASE_MONTAGNE,
  CONFIG_APERCU_CARTE,
  CONFIG_CONTROLES,
  CONFIG_TEMPS_ET_RECOMPENSES,
  DefinitionCarte,
  IdentifiantCarte,
  IdentifiantTheme,
  ORDRE_CARTES_CARROUSEL,
  OffreHebdomadaire,
  OutilEdition,
  TAILLE_GRILLE,
  THEMES_VISUELS,
  TypeBonusHebdomadaire,
  VITESSE_SIMULATION_RAPIDE,
  VitesseSimulation,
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
  readonly surBasculeVitesseRapide: () => void;
  readonly surDebutGlisserRondPoint?: (
    clientX: number,
    clientY: number,
  ) => void;
  readonly surDebutGlisserFeu?: (clientX: number, clientY: number) => void;
  readonly surDebutGlisserAutoroute?: (
    clientX: number,
    clientY: number,
  ) => void;
  readonly surChangementVerrouillageEdition?: (verrouille: boolean) => void;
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
  private estSurMenuSelection: boolean;
  private modaleLundiOuverte: boolean;
  private inspectionCarteLundi: boolean;
  private readonly themesChoisisParCarte: Map<IdentifiantCarte, IdentifiantTheme>;

  private readonly ecranAccueil: HTMLElement;
  private readonly recordGlobalAccueil: HTMLElement;
  private readonly ecranMenu: HTMLElement;
  private readonly recordGlobalMenu: HTMLElement;
  private readonly apercuTopographiqueSvg: HTMLElement;
  private readonly ressourcesDepartVille: HTMLElement;
  private readonly pastillesThemesVille: HTMLElement;
  private readonly titreVilleSelectionnee: HTMLElement;
  private readonly meilleurScoreVille: HTMLElement;
  private readonly descriptionVilleSelectionnee: HTMLElement;
  private readonly btnLancerVille: HTMLElement;
  private readonly listeVillesEditoriale: HTMLElement;
  private readonly hudJeu: HTMLElement;
  private readonly valeurScore: HTMLElement;
  private readonly texteJour: HTMLElement;
  private readonly aiguilleHorloge: HTMLElement;
  private readonly btnPauseJeu: HTMLElement;
  private readonly badgeChronoPause: HTMLElement;
  private readonly anneauChronoPause: SVGCircleElement | null;
  private readonly texteChronoPause: HTMLElement;
  private readonly circonferenceAnneauPause: number;
  private readonly btnVitesseX2: HTMLElement;
  private readonly stockRoutes: HTMLElement;
  private readonly stockFeux: HTMLElement;
  private readonly stockRondsPoints: HTMLElement;
  private readonly stockAutoroutes: HTMLElement;
  private readonly stockPonts: HTMLElement;
  private readonly stockTunnels: HTMLElement;
  private readonly btnModeEdition: HTMLElement;
  private readonly dockOutils: HTMLElement | null;
  private readonly modaleLundi: HTMLElement;
  private readonly conteneurOffresLundi: HTMLElement;
  private readonly btnObserverCarteLundi: HTMLElement;
  private readonly btnReafficherOffresLundi: HTMLElement;
  private readonly modaleGameOver: HTMLElement;
  private readonly resumeTexteGameOver: HTMLElement;
  private readonly joursTenusGameOver: HTMLElement;
  private readonly scoreFinalGameOver: HTMLElement;
  private readonly meilleurScoreGameOver: HTMLElement;

  constructor(scoreManager: ScoreManager, callbacks: CallbacksUiManager) {
    this.scoreManager = scoreManager;
    this.callbacks = callbacks;
    this.indexCarteActive = 0;
    this.estSurPageAccueil = true;
    this.estSurMenuSelection = false;
    this.modaleLundiOuverte = false;
    this.inspectionCarteLundi = false;
    this.themesChoisisParCarte = new Map<IdentifiantCarte, IdentifiantTheme>();

    for (const id of ORDRE_CARTES_CARROUSEL) {
      this.themesChoisisParCarte.set(
        id,
        CARTES_DISPONIBLES[id].themeParDefaut,
      );
    }

    this.ecranAccueil = this.obtenirElement('ecran-accueil');
    this.recordGlobalAccueil = this.obtenirElement('record-global-accueil');
    this.ecranMenu = this.obtenirElement('ecran-menu');
    this.recordGlobalMenu = this.obtenirElement('record-global-menu');
    this.apercuTopographiqueSvg = this.obtenirElement('apercu-topographique-svg');
    this.ressourcesDepartVille = this.obtenirElement('ressources-depart-ville');
    this.pastillesThemesVille = this.obtenirElement('pastilles-themes-ville');
    this.titreVilleSelectionnee = this.obtenirElement('titre-ville-selectionnee');
    this.meilleurScoreVille = this.obtenirElement('meilleur-score-ville');
    this.descriptionVilleSelectionnee = this.obtenirElement(
      'description-ville-selectionnee',
    );
    this.btnLancerVille = this.obtenirElement('btn-lancer-ville');
    this.listeVillesEditoriale = this.obtenirElement('liste-villes-editoriale');
    this.hudJeu = this.obtenirElement('hud-jeu');
    this.valeurScore = this.obtenirElement('valeur-score');
    this.texteJour = this.obtenirElement('texte-jour');
    this.aiguilleHorloge = this.obtenirElement('aiguille-horloge');
    this.btnPauseJeu = this.obtenirElement('btn-pause-jeu');
    this.badgeChronoPause = this.obtenirElement('badge-chrono-pause');
    const anneau = document.getElementById('anneau-chrono-pause');
    if (anneau instanceof SVGCircleElement) {
      this.anneauChronoPause = anneau;
    } else {
      this.anneauChronoPause = null;
    }
    this.texteChronoPause = this.obtenirElement('texte-chrono-pause');
    this.circonferenceAnneauPause =
      Math.PI *
      2 *
      CONFIG_TEMPS_ET_RECOMPENSES.rayonAnneauChronoPausePx;
    if (this.anneauChronoPause !== null) {
      this.anneauChronoPause.style.strokeDasharray = String(
        this.circonferenceAnneauPause,
      );
      this.anneauChronoPause.style.strokeDashoffset = '0';
    }
    this.btnVitesseX2 = this.obtenirElement('btn-vitesse-x2');
    this.stockRoutes = this.obtenirElement('stock-routes');
    this.stockFeux = this.obtenirElement('stock-feux');
    this.stockRondsPoints = this.obtenirElement('stock-ronds-points');
    this.stockAutoroutes = this.obtenirElement('stock-autoroutes');
    this.stockPonts = this.obtenirElement('stock-ponts');
    this.stockTunnels = this.obtenirElement('stock-tunnels');
    this.btnModeEdition = this.obtenirElement('btn-mode-edition');
    const premierBoutonDock = this.hudJeu.querySelector<HTMLElement>('.btn-dock');
    let conteneurDock: HTMLElement | null = null;
    if (premierBoutonDock !== null) {
      conteneurDock =
        premierBoutonDock.closest<HTMLElement>('.dock-outils') ??
        premierBoutonDock.closest<HTMLElement>('nav') ??
        premierBoutonDock.parentElement;
    }
    this.dockOutils = conteneurDock;
    this.modaleLundi = this.obtenirElement('modale-lundi');
    this.conteneurOffresLundi = this.obtenirElement('conteneur-offres-lundi');
    this.btnObserverCarteLundi = this.obtenirElement('btn-observer-carte-lundi');
    this.btnReafficherOffresLundi = this.obtenirElement(
      'btn-reafficher-offres-lundi',
    );
    this.modaleGameOver = this.obtenirElement('modale-gameover');
    this.resumeTexteGameOver = this.obtenirElement('resume-texte-gameover');
    this.joursTenusGameOver = this.obtenirElement('jours-tenus-gameover');
    this.scoreFinalGameOver = this.obtenirElement('score-final-gameover');
    this.meilleurScoreGameOver = this.obtenirElement('meilleur-score-gameover');

    this.attacherEvenementsStatiques();
    this.mettreAJourStatistiquesAccueil();
    this.rendreSelectionVilles();
  }

  public afficherPageAccueil(): void {
    this.estSurPageAccueil = true;
    this.estSurMenuSelection = false;
    this.mettreAJourStatistiquesAccueil();
    this.ecranAccueil.classList.remove('masque');
    this.ecranMenu.classList.add('masque');
    this.hudJeu.classList.add('masque');
    this.reinitialiserEtatModaleLundi();
    this.modaleGameOver.classList.add('masque');
  }

  public afficherMenuPrincipal(): void {
    this.estSurPageAccueil = false;
    this.estSurMenuSelection = true;
    this.mettreAJourStatistiquesAccueil();
    this.ecranAccueil.classList.add('masque');
    this.ecranMenu.classList.remove('masque');
    this.hudJeu.classList.add('masque');
    this.reinitialiserEtatModaleLundi();
    this.modaleGameOver.classList.add('masque');
    this.rendreSelectionVilles();
  }

  public afficherHudJeu(): void {
    this.estSurPageAccueil = false;
    this.estSurMenuSelection = false;
    this.ecranAccueil.classList.add('masque');
    this.ecranMenu.classList.add('masque');
    this.hudJeu.classList.remove('masque');
    this.reinitialiserEtatModaleLundi();
    this.modaleGameOver.classList.add('masque');
  }

  private reinitialiserEtatModaleLundi(): void {
    this.modaleLundiOuverte = false;
    this.inspectionCarteLundi = false;
    this.modaleLundi.classList.add('masque');
    this.modaleLundi.classList.remove('mode-inspection-carte');
    this.btnReafficherOffresLundi.classList.add('masque');
    if (this.dockOutils !== null) {
      this.dockOutils.classList.remove('dock-masque-inspection');
    }
    if (this.callbacks.surChangementVerrouillageEdition !== undefined) {
      this.callbacks.surChangementVerrouillageEdition(false);
    }
  }

  public basculerInspectionCarteLundi(): void {
    if (!this.modaleLundiOuverte) {
      return;
    }
    this.inspectionCarteLundi = !this.inspectionCarteLundi;
    if (this.inspectionCarteLundi) {
      this.modaleLundi.classList.add('mode-inspection-carte');
      this.btnReafficherOffresLundi.classList.remove('masque');
      if (this.dockOutils !== null) {
        this.dockOutils.classList.add('dock-masque-inspection');
      }
    } else {
      this.modaleLundi.classList.remove('mode-inspection-carte');
      this.btnReafficherOffresLundi.classList.add('masque');
      if (this.dockOutils !== null) {
        this.dockOutils.classList.remove('dock-masque-inspection');
      }
    }
  }

  public mettreAJourSelectionOutilDock(outilActif: OutilEdition): void {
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
  }

  public estPointSurDockOutils(clientX: number, clientY: number): boolean {
    if (this.dockOutils === null || this.hudJeu.classList.contains('masque')) {
      return false;
    }
    const rect = this.dockOutils.getBoundingClientRect();
    const marge = CONFIG_CONTROLES.margeAnnulationDockPx;
    if (
      clientX >= rect.left - marge &&
      clientX <= rect.right + marge &&
      clientY >= rect.top - marge &&
      clientY <= rect.bottom + marge
    ) {
      return true;
    }
    return false;
  }

  private mettreAJourStatistiquesAccueil(): void {
    let recordGlobal = 0;
    for (const id of ORDRE_CARTES_CARROUSEL) {
      const meilleur = this.scoreManager.obtenirMeilleurScore(id);
      if (meilleur > recordGlobal) {
        recordGlobal = meilleur;
      }
    }
    this.recordGlobalAccueil.textContent = String(recordGlobal);
    this.recordGlobalMenu.textContent = String(recordGlobal);
  }

  public mettreAJourHud(
    grille: Grille,
    score: number,
    jourAbrege: string,
    progressionJour: number,
    outilActif: OutilEdition,
    modeEdition: boolean,
    enPause: boolean,
    vitesseSimulation: VitesseSimulation,
    tempsEditionPauseRestant: number,
    dureeMaxEditionPause: number,
  ): void {
    this.valeurScore.textContent = String(score);
    this.texteJour.textContent = jourAbrege;
    const angle = progressionJour * CONFIG_APERCU_CARTE.degresTourComplet;
    this.aiguilleHorloge.style.transform = `translateX(-50%) rotate(${angle}deg)`;

    if (enPause) {
      this.btnPauseJeu.classList.add('en-pause');
      this.badgeChronoPause.classList.remove('masque');
      const secondesRestantes = Math.ceil(tempsEditionPauseRestant);
      this.texteChronoPause.textContent = `${secondesRestantes}s`;

      let ratio = 0;
      if (dureeMaxEditionPause > 0) {
        ratio = Math.max(
          0,
          Math.min(1, tempsEditionPauseRestant / dureeMaxEditionPause),
        );
      }
      if (this.anneauChronoPause !== null) {
        this.anneauChronoPause.style.strokeDashoffset = String(
          this.circonferenceAnneauPause * (1 - ratio),
        );
      }

      this.badgeChronoPause.classList.remove('alerte', 'epuise');
      if (tempsEditionPauseRestant <= 0) {
        this.badgeChronoPause.classList.add('epuise');
      } else if (
        tempsEditionPauseRestant <=
        CONFIG_TEMPS_ET_RECOMPENSES.seuilAlerteEditionPauseSec
      ) {
        this.badgeChronoPause.classList.add('alerte');
      }
    } else {
      this.btnPauseJeu.classList.remove('en-pause');
      this.badgeChronoPause.classList.add('masque');
      this.badgeChronoPause.classList.remove('alerte', 'epuise');
    }

    if (vitesseSimulation === VITESSE_SIMULATION_RAPIDE) {
      this.btnVitesseX2.classList.add('actif-x2');
    } else {
      this.btnVitesseX2.classList.remove('actif-x2');
    }

    this.stockRoutes.textContent = String(grille.obtenirStockRoutes());
    this.stockFeux.textContent = String(grille.obtenirStockFeux());
    this.stockRondsPoints.textContent = String(grille.obtenirStockRondsPoints());
    this.stockAutoroutes.textContent = String(grille.obtenirStockAutoroutes());
    this.stockPonts.textContent = String(grille.obtenirStockPonts());
    this.stockTunnels.textContent = String(grille.obtenirStockTunnels());

    this.mettreAJourSelectionOutilDock(outilActif);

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
      bouton.title = offre.titre;
      bouton.setAttribute('aria-label', offre.titre);

      const ligne = document.createElement('div');
      ligne.className = 'ligne-recompenses-lundi';

      const itemBonus = this.creerItemRecompenseSvg(
        this.obtenirSvgRecompense(offre.typeBonus),
        `+${offre.quantiteBonus}`,
      );
      const itemRoutes = this.creerItemRecompenseSvg(
        this.obtenirSvgRecompense('ROUTE'),
        `+${offre.routesBonus}`,
      );

      ligne.appendChild(itemBonus);
      ligne.appendChild(itemRoutes);
      bouton.appendChild(ligne);

      bouton.addEventListener('click', () => {
        this.reinitialiserEtatModaleLundi();
        this.callbacks.surChoixOffreLundi(i);
      });

      this.conteneurOffresLundi.appendChild(bouton);
    }

    this.modaleLundiOuverte = true;
    this.inspectionCarteLundi = false;
    this.modaleLundi.classList.remove('mode-inspection-carte');
    this.btnReafficherOffresLundi.classList.add('masque');
    if (this.dockOutils !== null) {
      this.dockOutils.classList.remove('dock-masque-inspection');
    }
    this.modaleLundi.classList.remove('masque');
    if (this.callbacks.surChangementVerrouillageEdition !== undefined) {
      this.callbacks.surChangementVerrouillageEdition(true);
    }
  }

  private creerItemRecompenseSvg(
    svgMarkup: string,
    quantiteTexte: string,
  ): HTMLElement {
    const bloc = document.createElement('div');
    bloc.className = 'item-recompense-lundi';

    const boiteIcone = document.createElement('div');
    boiteIcone.className = 'boite-icone-lundi';
    boiteIcone.innerHTML = svgMarkup;

    const quantite = document.createElement('span');
    quantite.className = 'quantite-recompense-lundi';
    quantite.textContent = quantiteTexte;

    bloc.appendChild(boiteIcone);
    bloc.appendChild(quantite);
    return bloc;
  }

  private obtenirSvgRecompense(
    type: TypeBonusHebdomadaire | 'ROUTE',
  ): string {
    if (type === 'ROUTE') {
      return '<svg viewBox="0 0 32 32" class="icone-svg-lundi" aria-hidden="true"><rect x="3" y="9" width="26" height="14" rx="2.5" fill="#1e222b" /><rect x="4" y="10.5" width="24" height="11" rx="1.5" fill="#8d95a5" /><rect x="4" y="12" width="24" height="8" rx="1" fill="#2b2e36" /></svg>';
    }
    if (type === 'PONT') {
      return '<svg viewBox="0 0 28 24" class="icone-svg-lundi" aria-hidden="true"><rect x="2" y="13" width="24" height="8" rx="3" fill="#9fa8da" /><path d="M 2 15 Q 14 5 26 15 L 26 20 Q 14 11 2 20 Z" fill="#8d95a5" stroke="#1e222b" stroke-width="1.6" stroke-linejoin="round" /><path d="M 2 12 Q 14 4 26 12" fill="none" stroke="#2b2e36" stroke-width="4" stroke-linecap="round" /></svg>';
    }
    if (type === 'TUNNEL') {
      return '<svg viewBox="0 0 28 24" class="icone-svg-lundi" aria-hidden="true"><path d="M 4 21 L 4 11 A 10 10 0 0 1 24 11 L 24 21 Z" fill="#c5cbd8" stroke="#1e222b" stroke-width="1.8" stroke-linejoin="round" /><path d="M 8.5 21 L 8.5 13 A 5.5 5.5 0 0 1 19.5 13 L 19.5 21 Z" fill="#1e222b" /><path d="M 10.5 21 L 12 14 L 16 14 L 17.5 21 Z" fill="#2b2e36" /></svg>';
    }
    if (type === 'FEU_CIRCULATION') {
      return '<svg viewBox="0 0 32 32" class="icone-svg-lundi" aria-hidden="true"><rect x="10" y="3" width="12" height="26" rx="4" fill="#2b2e36" stroke="#1e222b" stroke-width="2" /><circle cx="16" cy="9.2" r="2.7" fill="#ff3b5c" /><circle cx="16" cy="16" r="2.7" fill="#ff6b00" /><circle cx="16" cy="22.8" r="2.7" fill="#39ff14" /></svg>';
    }
    if (type === 'ROND_POINT') {
      return '<svg viewBox="0 0 32 32" class="icone-svg-lundi" aria-hidden="true"><line x1="16" y1="2" x2="16" y2="30" stroke="#1e222b" stroke-width="7.5" stroke-linecap="round" /><line x1="2" y1="16" x2="30" y2="16" stroke="#1e222b" stroke-width="7.5" stroke-linecap="round" /><circle cx="16" cy="16" r="10.5" fill="#1e222b" /><line x1="16" y1="3" x2="16" y2="29" stroke="#2b2e36" stroke-width="4.5" stroke-linecap="round" /><line x1="3" y1="16" x2="29" y2="16" stroke="#2b2e36" stroke-width="4.5" stroke-linecap="round" /><circle cx="16" cy="16" r="8.8" fill="#2b2e36" /><circle cx="16" cy="16" r="4.2" fill="#faf8f5" stroke="#1e222b" stroke-width="1.8" /></svg>';
    }
    return '<svg viewBox="0 0 32 32" class="icone-svg-lundi" aria-hidden="true"><rect x="8" y="6" width="4" height="20" rx="1" fill="#8d95a5" stroke="#1e222b" stroke-width="1.6" /><rect x="20" y="6" width="4" height="20" rx="1" fill="#8d95a5" stroke="#1e222b" stroke-width="1.6" /><rect x="2" y="10" width="28" height="12" rx="2.5" fill="#1e222b" /><rect x="3" y="11.5" width="26" height="9" rx="1.5" fill="#8d95a5" /><rect x="3" y="13" width="26" height="6" rx="1" fill="#2b2e36" /></svg>';
  }

  public afficherModaleGameOver(
    joursTenus: number,
    trajetsEffectues: number,
    meilleurScore: number,
  ): void {
    let libelleJours = 'jours';
    if (joursTenus <= 1) {
      libelleJours = 'jour';
    }
    let libelleTrajets = 'trajets';
    if (trajetsEffectues <= 1) {
      libelleTrajets = 'trajet';
    }
    this.resumeTexteGameOver.textContent = `Votre réseau a tenu ${joursTenus} ${libelleJours} et assuré ${trajetsEffectues} ${libelleTrajets}.`;
    this.joursTenusGameOver.textContent = String(joursTenus);
    this.scoreFinalGameOver.textContent = String(trajetsEffectues);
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
      if (this.estSurPageAccueil) {
        if (
          evenement.code === CONFIG_CONTROLES.toucheValiderEntree ||
          evenement.code === CONFIG_CONTROLES.toucheValiderEspace
        ) {
          evenement.preventDefault();
          this.afficherMenuPrincipal();
        }
        return;
      }

      if (this.estSurMenuSelection) {
        if (evenement.code === CONFIG_CONTROLES.toucheNavigationHaut) {
          evenement.preventDefault();
          this.indexCarteActive =
            (this.indexCarteActive - 1 + ORDRE_CARTES_CARROUSEL.length) %
            ORDRE_CARTES_CARROUSEL.length;
          this.rendreSelectionVilles();
        } else if (evenement.code === CONFIG_CONTROLES.toucheNavigationBas) {
          evenement.preventDefault();
          this.indexCarteActive =
            (this.indexCarteActive + 1) % ORDRE_CARTES_CARROUSEL.length;
          this.rendreSelectionVilles();
        } else if (evenement.code === CONFIG_CONTROLES.toucheValiderEntree) {
          evenement.preventDefault();
          this.lancerVilleActive();
        } else if (evenement.code === CONFIG_CONTROLES.toucheRetourEchap) {
          evenement.preventDefault();
          this.afficherPageAccueil();
        }
      }
    });

    this.btnLancerVille.addEventListener('click', () => {
      this.lancerVilleActive();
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

    this.btnObserverCarteLundi.addEventListener('click', () => {
      this.basculerInspectionCarteLundi();
    });

    this.btnReafficherOffresLundi.addEventListener('click', () => {
      this.basculerInspectionCarteLundi();
    });

    const boutonsOutils = this.hudJeu.querySelectorAll<HTMLElement>(
      '.btn-dock[data-outil]',
    );
    for (const bouton of boutonsOutils) {
      const outilBouton = bouton.dataset.outil as OutilEdition | undefined;
      const estOutilGlissable =
        outilBouton === 'ROND_POINT' ||
        outilBouton === 'FEU_CIRCULATION' ||
        outilBouton === 'AUTOROUTE';

      bouton.addEventListener('click', (evenement: MouseEvent) => {
        if (estOutilGlissable && evenement.detail > 0) {
          return;
        }
        if (outilBouton !== undefined) {
          this.callbacks.surSelectionOutil(outilBouton);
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
      } else if (bouton.dataset.outil === 'FEU_CIRCULATION') {
        bouton.addEventListener('pointerdown', (evenement: PointerEvent) => {
          if (evenement.button !== CONFIG_CONTROLES.boutonSourisGauche) {
            return;
          }
          evenement.preventDefault();
          this.callbacks.surSelectionOutil('FEU_CIRCULATION');
          if (this.callbacks.surDebutGlisserFeu !== undefined) {
            this.callbacks.surDebutGlisserFeu(
              evenement.clientX,
              evenement.clientY,
            );
          }
        });
      } else if (bouton.dataset.outil === 'AUTOROUTE') {
        bouton.addEventListener('pointerdown', (evenement: PointerEvent) => {
          if (evenement.button !== CONFIG_CONTROLES.boutonSourisGauche) {
            return;
          }
          evenement.preventDefault();
          this.callbacks.surSelectionOutil('AUTOROUTE');
          if (this.callbacks.surDebutGlisserAutoroute !== undefined) {
            this.callbacks.surDebutGlisserAutoroute(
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

    this.btnVitesseX2.addEventListener('click', () => {
      this.callbacks.surBasculeVitesseRapide();
    });
  }

  private lancerVilleActive(): void {
    const carteId = ORDRE_CARTES_CARROUSEL[this.indexCarteActive];
    const definition = CARTES_DISPONIBLES[carteId];
    const themeChoisi =
      this.themesChoisisParCarte.get(carteId) ?? definition.themeParDefaut;
    this.callbacks.surLancerPartie(carteId, themeChoisi);
  }

  private rendreSelectionVilles(): void {
    this.listeVillesEditoriale.innerHTML = '';

    for (let i = 0; i < ORDRE_CARTES_CARROUSEL.length; i += 1) {
      const carteId = ORDRE_CARTES_CARROUSEL[i];
      const definition = CARTES_DISPONIBLES[carteId];

      const bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'item-ville-editorial';
      if (i === this.indexCarteActive) {
        bouton.classList.add('actif');
      }
      bouton.innerHTML = `<svg viewBox="0 0 24 24" class="fleche-ville-editorial" aria-hidden="true"><path d="M4 12H19M13 6L19 12L13 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" /></svg><span>${definition.nom}</span>`;

      bouton.addEventListener('mouseenter', () => {
        if (this.indexCarteActive !== i) {
          this.indexCarteActive = i;
          this.mettreAJourEtatActifListeVilles();
          this.mettreAJourPanneauVilleActive();
        }
      });

      bouton.addEventListener('click', () => {
        if (this.indexCarteActive === i) {
          this.lancerVilleActive();
        } else {
          this.indexCarteActive = i;
          this.mettreAJourEtatActifListeVilles();
          this.mettreAJourPanneauVilleActive();
        }
      });

      this.listeVillesEditoriale.appendChild(bouton);
    }

    this.mettreAJourPanneauVilleActive();
  }

  private mettreAJourEtatActifListeVilles(): void {
    const boutons = this.listeVillesEditoriale.querySelectorAll<HTMLElement>(
      '.item-ville-editorial',
    );
    for (let i = 0; i < boutons.length; i += 1) {
      if (i === this.indexCarteActive) {
        boutons[i].classList.add('actif');
      } else {
        boutons[i].classList.remove('actif');
      }
    }
  }

  private mettreAJourPanneauVilleActive(): void {
    const carteId = ORDRE_CARTES_CARROUSEL[this.indexCarteActive];
    const definition = CARTES_DISPONIBLES[carteId];
    const themeActif =
      this.themesChoisisParCarte.get(carteId) ?? definition.themeParDefaut;

    this.apercuTopographiqueSvg.innerHTML = this.creerSvgTopographique(
      carteId,
      themeActif,
    );
    this.rendreRessourcesDepartVille(definition);
    this.rendrePastillesThemesVille(definition, themeActif);

    this.titreVilleSelectionnee.textContent = definition.nom;
    const meilleur = this.scoreManager.obtenirMeilleurScore(carteId);
    this.meilleurScoreVille.textContent = `Record : ${meilleur}`;
    this.descriptionVilleSelectionnee.textContent = definition.description;
  }

  private rendreRessourcesDepartVille(definition: DefinitionCarte): void {
    this.ressourcesDepartVille.innerHTML = '';

    const nbPonts = definition.parametresDepart?.stockPontsInitial ?? 0;
    const nbTunnels = definition.parametresDepart?.stockTunnelsInitial ?? 0;

    if (nbPonts > 0) {
      let libellePont = 'Pont';
      if (nbPonts > 1) {
        libellePont = 'Ponts';
      }
      const badge = document.createElement('span');
      badge.className = 'badge-ressource-depart';
      badge.innerHTML = `<svg viewBox="0 0 28 24" class="icone-svg-ressource-depart" aria-hidden="true"><rect x="2" y="13" width="24" height="8" rx="3" fill="#9fa8da" /><path d="M 2 15 Q 14 5 26 15 L 26 20 Q 14 11 2 20 Z" fill="#8d95a5" stroke="#1e222b" stroke-width="1.6" stroke-linejoin="round" /><path d="M 2 12 Q 14 4 26 12" fill="none" stroke="#2b2e36" stroke-width="4" stroke-linecap="round" /></svg><span>${nbPonts} ${libellePont}</span>`;
      this.ressourcesDepartVille.appendChild(badge);
    }

    if (nbTunnels > 0) {
      let libelleTunnel = 'Tunnel';
      if (nbTunnels > 1) {
        libelleTunnel = 'Tunnels';
      }
      const badge = document.createElement('span');
      badge.className = 'badge-ressource-depart';
      badge.innerHTML = `<svg viewBox="0 0 28 24" class="icone-svg-ressource-depart" aria-hidden="true"><path d="M 4 21 L 4 11 A 10 10 0 0 1 24 11 L 24 21 Z" fill="#c5cbd8" stroke="#1e222b" stroke-width="1.8" stroke-linejoin="round" /><path d="M 8.5 21 L 8.5 13 A 5.5 5.5 0 0 1 19.5 13 L 19.5 21 Z" fill="#1e222b" /><path d="M 10.5 21 L 12 14 L 16 14 L 17.5 21 Z" fill="#2b2e36" /></svg><span>${nbTunnels} ${libelleTunnel}</span>`;
      this.ressourcesDepartVille.appendChild(badge);
    }

    if (nbPonts === 0 && nbTunnels === 0) {
      const badge = document.createElement('span');
      badge.className = 'badge-ressource-depart badge-ressource-depart-neutre';
      badge.textContent = 'Départ routier standard';
      this.ressourcesDepartVille.appendChild(badge);
    }
  }

  private rendrePastillesThemesVille(
    definition: DefinitionCarte,
    themeActif: IdentifiantTheme,
  ): void {
    this.pastillesThemesVille.innerHTML = '';

    for (const idTheme of definition.variantesThemes) {
      const pastille = document.createElement('button');
      pastille.type = 'button';
      pastille.className = 'pastille-theme';
      if (idTheme === themeActif) {
        pastille.classList.add('selectionnee');
      }
      const infosTheme = THEMES_VISUELS[idTheme];
      pastille.title = infosTheme.nom;
      pastille.setAttribute('aria-label', infosTheme.nom);
      pastille.style.backgroundColor = nombreVersHexCss(infosTheme.eau);

      pastille.addEventListener('click', () => {
        this.themesChoisisParCarte.set(definition.id, idTheme);
        this.mettreAJourPanneauVilleActive();
      });

      this.pastillesThemesVille.appendChild(pastille);
    }
  }

  private creerSvgTopographique(
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
  ): string {
    const taille = CONFIG_APERCU_CARTE.tailleSvgApercuPx;
    const pasGrille = CONFIG_APERCU_CARTE.pasGrilleSvgApercuCases;
    const theme = THEMES_VISUELS[themeId];
    const grilleApercu = new Grille(carteId);
    const tailleCase = taille / TAILLE_GRILLE;

    const fondCss = nombreVersHexCss(theme.fondTerrain);
    const grilleCss = nombreVersHexCss(theme.ligneGrille);
    const eauCss = nombreVersHexCss(theme.eau);
    const eauProfondeCss = nombreVersHexCss(theme.eauProfonde);
    const montagneCss = nombreVersHexCss(theme.montagne);
    const sommetCss = nombreVersHexCss(theme.montagneSommet);

    const lignesGrille: string[] = [];
    for (let i = pasGrille; i < TAILLE_GRILLE; i += pasGrille) {
      const pos = (i * tailleCase).toFixed(1);
      lignesGrille.push(
        `<line x1="${pos}" y1="0" x2="${pos}" y2="${taille}" />`,
      );
      lignesGrille.push(
        `<line x1="0" y1="${pos}" x2="${taille}" y2="${pos}" />`,
      );
    }

    const rivesEau: string[] = [];
    const surfacesEau: string[] = [];
    const basesMontagne: string[] = [];
    const sommetsMontagne: string[] = [];

    const rayonEau = (tailleCase * CONFIG_APERCU_CARTE.facteurRayonEauSvg).toFixed(
      2,
    );
    const rayonRive = (
      tailleCase * CONFIG_APERCU_CARTE.facteurRayonEauSvg +
      CONFIG_APERCU_CARTE.rayonBordureEauSvgPx
    ).toFixed(2);
    const rayonMontagne = (
      tailleCase * CONFIG_APERCU_CARTE.facteurRayonMontagneSvg
    ).toFixed(2);
    const tailleSommet = (
      tailleCase * CONFIG_APERCU_CARTE.facteurRayonEauSvg
    ).toFixed(2);

    for (let y = 0; y < TAILLE_GRILLE; y += 1) {
      for (let x = 0; x < TAILLE_GRILLE; x += 1) {
        const typeCase = grilleApercu.obtenirCase(x, y);
        const cx = ((x + 0.5) * tailleCase).toFixed(1);
        const cy = ((y + 0.5) * tailleCase).toFixed(1);
        if (typeCase === CASE_EAU) {
          rivesEau.push(`<circle cx="${cx}" cy="${cy}" r="${rayonRive}" />`);
          surfacesEau.push(`<circle cx="${cx}" cy="${cy}" r="${rayonEau}" />`);
        } else if (typeCase === CASE_MONTAGNE) {
          basesMontagne.push(
            `<circle cx="${cx}" cy="${cy}" r="${rayonMontagne}" />`,
          );
          sommetsMontagne.push(
            `<circle cx="${cx}" cy="${cy}" r="${tailleSommet}" />`,
          );
        }
      }
    }

    return `<svg viewBox="0 0 ${taille} ${taille}" preserveAspectRatio="xMidYMid slice" class="svg-apercu-topographique" aria-hidden="true">
      <rect x="0" y="0" width="${taille}" height="${taille}" fill="${fondCss}" />
      <g stroke="${grilleCss}" stroke-width="1" opacity="${theme.alphaLigneGrille}">${lignesGrille.join('')}</g>
      <g fill="${eauProfondeCss}">${rivesEau.join('')}</g>
      <g fill="${eauCss}">${surfacesEau.join('')}</g>
      <g fill="${montagneCss}">${basesMontagne.join('')}</g>
      <g fill="${sommetCss}">${sommetsMontagne.join('')}</g>
    </svg>`;
  }

  private obtenirElement(id: string): HTMLElement {
    const el = document.getElementById(id);
    if (el === null) {
      throw new Error(`Élément DOM #${id} introuvable.`);
    }
    return el;
  }
}
