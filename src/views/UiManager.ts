import {
  CARTES_DISPONIBLES,
  CASE_EAU,
  CASE_MONTAGNE,
  CONFIG_APERCU_CARTE,
  CONFIG_CONTROLES,
  CONFIG_MODE_BLITZ,
  CONFIG_SAUVEGARDE,
  CONFIG_TEMPS_ET_RECOMPENSES,
  CONFIG_TUTORIEL,
  DefinitionCarte,
  IdentifiantCarte,
  IdentifiantTheme,
  ModeJeu,
  ORDRE_CARTES_CARROUSEL,
  OffreHebdomadaire,
  OutilEdition,
  PALETTE_NUIT,
  TAILLE_GRILLE,
  THEMES_VISUELS,
  TypeBonusHebdomadaire,
  VITESSE_SIMULATION_NORMALE,
  VITESSE_SIMULATION_RAPIDE,
  VITESSE_SIMULATION_X3,
  VitesseSimulation,
} from '../config';
import { Grille } from '../models/Grid';
import { ScoreManager } from '../models/ScoreManager';

export interface CallbacksUiManager {
  readonly surLancerPartie: (
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
    modeJeu: ModeJeu,
  ) => void;
  readonly surRetourMenu: () => void;
  readonly surRejouer: () => void;
  readonly surChoixOffreLundi: (indexOffre: number) => void;
  readonly surSelectionOutil: (outil: OutilEdition) => void;
  readonly surBasculeModeEdition: () => void;
  readonly surBasculePause: () => void;
  readonly surDefinirVitesse: (vitesse: VitesseSimulation) => void;
  readonly surBasculeAudioMuet?: () => void;
  readonly surBasculeModeNuit?: () => void;
  readonly surBasculeModeDaltonien?: () => void;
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
  private modeSelectionne: ModeJeu;
  private estSurPageAccueil: boolean;
  private estSurMenuSelection: boolean;
  private modaleLundiOuverte: boolean;
  private inspectionCarteLundi: boolean;
  private tutorielPhase: 'INACTIF' | 'LIAISON' | 'GOMME' | 'TERMINE';
  private chronoTutorielSec: number;
  private chronoGommeTutorielSec: number;
  private modeNuitActif: boolean;
  private readonly themesChoisisParCarte: Map<IdentifiantCarte, IdentifiantTheme>;

  private readonly ecranAccueil: HTMLElement;
  private readonly recordGlobalAccueil: HTMLElement;
  private readonly ecranMenu: HTMLElement;
  private readonly recordGlobalMenu: HTMLElement;
  private readonly btnModeDaltonienMenu: HTMLElement;
  private readonly btnModeNuitMenu: HTMLElement;
  private readonly btnAudioMenu: HTMLElement;
  private readonly totalTrajetsCumulesMenu: HTMLElement;
  private readonly corpsTableauRecords: HTMLElement;
  private readonly apercuTopographiqueSvg: HTMLElement;
  private readonly ressourcesDepartVille: HTMLElement;
  private readonly pastillesThemesVille: HTMLElement;
  private readonly titreVilleSelectionnee: HTMLElement;
  private readonly meilleurScoreVille: HTMLElement;
  private readonly descriptionVilleSelectionnee: HTMLElement;
  private readonly selecteurModeJeu: HTMLElement;
  private readonly btnLancerVille: HTMLElement;
  private readonly listeVillesEditoriale: HTMLElement;
  private readonly hudJeu: HTMLElement;
  private readonly badgeModeJeu: HTMLElement;
  private readonly texteBadgeModeJeu: HTMLElement;
  private readonly valeurScore: HTMLElement;
  private readonly texteJour: HTMLElement;
  private readonly aiguilleHorloge: HTMLElement;
  private readonly btnPauseJeu: HTMLElement;
  private readonly badgeChronoPause: HTMLElement;
  private readonly anneauChronoPause: SVGCircleElement | null;
  private readonly texteChronoPause: HTMLElement;
  private readonly circonferenceAnneauPause: number;
  private readonly btnVitesseX1: HTMLElement;
  private readonly btnVitesseX2: HTMLElement;
  private readonly btnVitesseX3: HTMLElement;
  private readonly btnModeDaltonienHud: HTMLElement;
  private readonly btnModeNuitHud: HTMLElement;
  private readonly btnAudioHud: HTMLElement;
  private readonly overlayTutorielVisuel: HTMLElement;
  private readonly svgTutorielVisuel: HTMLElement;
  private readonly tutoPhaseLiaison: HTMLElement;
  private readonly tutoPhaseGomme: HTMLElement;
  private readonly tutoLigneGuide: HTMLElement;
  private readonly tutoAnneauMaison: HTMLElement;
  private readonly tutoAnneauUsine: HTMLElement;
  private readonly tutoCurseurGlissement: HTMLElement;
  private readonly tutoCurseurGomme: HTMLElement;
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
  private readonly banniereDeblocageGameOver: HTMLElement;
  private readonly texteDeblocageGameOver: HTMLElement;

  constructor(scoreManager: ScoreManager, callbacks: CallbacksUiManager) {
    this.scoreManager = scoreManager;
    this.callbacks = callbacks;
    this.indexCarteActive = 0;
    this.modeSelectionne = CONFIG_MODE_BLITZ.modeParDefaut;
    this.estSurPageAccueil = true;
    this.estSurMenuSelection = false;
    this.modaleLundiOuverte = false;
    this.inspectionCarteLundi = false;
    this.tutorielPhase = 'INACTIF';
    this.chronoTutorielSec = 0;
    this.chronoGommeTutorielSec = 0;
    this.modeNuitActif = false;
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
    this.btnModeDaltonienMenu = this.obtenirElement('btn-mode-daltonien-menu');
    this.btnModeNuitMenu = this.obtenirElement('btn-mode-nuit-menu');
    this.btnAudioMenu = this.obtenirElement('btn-audio-menu');
    this.totalTrajetsCumulesMenu = this.obtenirElement(
      'total-trajets-cumules-menu',
    );
    this.corpsTableauRecords = this.obtenirElement('corps-tableau-records');
    this.apercuTopographiqueSvg = this.obtenirElement('apercu-topographique-svg');
    this.ressourcesDepartVille = this.obtenirElement('ressources-depart-ville');
    this.pastillesThemesVille = this.obtenirElement('pastilles-themes-ville');
    this.titreVilleSelectionnee = this.obtenirElement('titre-ville-selectionnee');
    this.meilleurScoreVille = this.obtenirElement('meilleur-score-ville');
    this.descriptionVilleSelectionnee = this.obtenirElement(
      'description-ville-selectionnee',
    );
    this.selecteurModeJeu = this.obtenirElement('selecteur-mode-jeu');
    this.btnLancerVille = this.obtenirElement('btn-lancer-ville');
    this.listeVillesEditoriale = this.obtenirElement('liste-villes-editoriale');
    this.hudJeu = this.obtenirElement('hud-jeu');
    this.badgeModeJeu = this.obtenirElement('badge-mode-jeu');
    this.texteBadgeModeJeu = this.obtenirElement('texte-badge-mode-jeu');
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
    this.btnVitesseX1 = this.obtenirElement('btn-vitesse-x1');
    this.btnVitesseX2 = this.obtenirElement('btn-vitesse-x2');
    this.btnVitesseX3 = this.obtenirElement('btn-vitesse-x3');
    this.btnModeDaltonienHud = this.obtenirElement('btn-mode-daltonien-hud');
    this.btnModeNuitHud = this.obtenirElement('btn-mode-nuit-hud');
    this.btnAudioHud = this.obtenirElement('btn-audio-hud');
    this.overlayTutorielVisuel = this.obtenirElement('overlay-tutoriel-visuel');
    this.svgTutorielVisuel = this.obtenirElement('svg-tutoriel-visuel');
    this.tutoPhaseLiaison = this.obtenirElement('tuto-phase-liaison');
    this.tutoPhaseGomme = this.obtenirElement('tuto-phase-gomme');
    this.tutoLigneGuide = this.obtenirElement('tuto-ligne-guide');
    this.tutoAnneauMaison = this.obtenirElement('tuto-anneau-maison');
    this.tutoAnneauUsine = this.obtenirElement('tuto-anneau-usine');
    this.tutoCurseurGlissement = this.obtenirElement('tuto-curseur-glissement');
    this.tutoCurseurGomme = this.obtenirElement('tuto-curseur-gomme');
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
    this.banniereDeblocageGameOver = this.obtenirElement(
      'banniere-deblocage-gameover',
    );
    this.texteDeblocageGameOver = this.obtenirElement(
      'texte-deblocage-gameover',
    );

    this.attacherEvenementsStatiques();
    this.mettreAJourStatistiquesAccueil();
    this.rendreSelectionVilles();
  }

  public afficherPageAccueil(): void {
    this.estSurPageAccueil = true;
    this.estSurMenuSelection = false;
    this.masquerTutorielVisuel();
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
    this.masquerTutorielVisuel();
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

  public mettreAJourEtatAudio(estMuet: boolean): void {
    const boutons = [this.btnAudioMenu, this.btnAudioHud];
    for (const bouton of boutons) {
      if (estMuet) {
        bouton.classList.add('est-muet');
      } else {
        bouton.classList.remove('est-muet');
      }
    }
  }

  public mettreAJourEtatModeNuit(actif: boolean): void {
    this.modeNuitActif = actif;
    document.body.classList.toggle('mode-nuit', actif);
    const boutons = [this.btnModeNuitMenu, this.btnModeNuitHud];
    for (const bouton of boutons) {
      if (actif) {
        bouton.classList.add('actif');
      } else {
        bouton.classList.remove('actif');
      }
    }
    this.mettreAJourPanneauVilleActive();
  }

  public mettreAJourEtatModeDaltonien(actif: boolean): void {
    const boutons = [this.btnModeDaltonienMenu, this.btnModeDaltonienHud];
    for (const bouton of boutons) {
      if (actif) {
        bouton.classList.add('actif');
      } else {
        bouton.classList.remove('actif');
      }
    }
  }

  public demarrerTutorielSiPremierePartie(): void {
    if (this.aDejaVuTutoriel()) {
      this.tutorielPhase = 'TERMINE';
      this.masquerTutorielVisuel();
      return;
    }
    this.tutorielPhase = 'LIAISON';
    this.chronoTutorielSec = 0;
    this.chronoGommeTutorielSec = 0;
    this.tutoPhaseLiaison.classList.remove('masque');
    this.tutoPhaseGomme.classList.add('masque');
  }

  public notifierActionGommeTutoriel(): void {
    if (this.tutorielPhase === 'GOMME') {
      this.marquerTutorielTermine();
    }
  }

  public masquerTutorielVisuel(): void {
    this.overlayTutorielVisuel.classList.add('masque');
  }

  public mettreAJourTutorielVisuel(
    dtSecondes: number,
    posMaisonEcran: { readonly x: number; readonly y: number } | null,
    posUsineEcran: { readonly x: number; readonly y: number } | null,
    aPosePremiereRoute: boolean,
    estPremierBatimentRelie: boolean,
  ): void {
    if (
      this.tutorielPhase === 'INACTIF' ||
      this.tutorielPhase === 'TERMINE' ||
      posMaisonEcran === null ||
      posUsineEcran === null
    ) {
      this.overlayTutorielVisuel.classList.add('masque');
      return;
    }

    this.overlayTutorielVisuel.classList.remove('masque');
    this.svgTutorielVisuel.setAttribute(
      'viewBox',
      `0 0 ${window.innerWidth} ${window.innerHeight}`,
    );

    if (this.tutorielPhase === 'LIAISON') {
      if (aPosePremiereRoute || estPremierBatimentRelie) {
        this.tutorielPhase = 'GOMME';
        this.chronoGommeTutorielSec = 0;
        this.tutoPhaseLiaison.classList.add('masque');
        this.tutoPhaseGomme.classList.remove('masque');
      } else {
        this.chronoTutorielSec += dtSecondes;
        const dureeCycle = CONFIG_TUTORIEL.dureeCycleGlissementSec;
        const phaseCycle = (this.chronoTutorielSec % dureeCycle) / dureeCycle;
        const pDebut = CONFIG_TUTORIEL.fractionPauseDebutGlissement;
        const pFin = CONFIG_TUTORIEL.fractionPauseFinGlissement;
        let t = 0;
        if (phaseCycle <= pDebut) {
          t = 0;
        } else if (phaseCycle >= pFin) {
          t = 1;
        } else {
          t = (phaseCycle - pDebut) / (pFin - pDebut);
        }

        const cx = posMaisonEcran.x + (posUsineEcran.x - posMaisonEcran.x) * t;
        const cy = posMaisonEcran.y + (posUsineEcran.y - posMaisonEcran.y) * t;

        this.tutoLigneGuide.setAttribute('x1', posMaisonEcran.x.toFixed(1));
        this.tutoLigneGuide.setAttribute('y1', posMaisonEcran.y.toFixed(1));
        this.tutoLigneGuide.setAttribute('x2', posUsineEcran.x.toFixed(1));
        this.tutoLigneGuide.setAttribute('y2', posUsineEcran.y.toFixed(1));
        this.tutoAnneauMaison.setAttribute('cx', posMaisonEcran.x.toFixed(1));
        this.tutoAnneauMaison.setAttribute('cy', posMaisonEcran.y.toFixed(1));
        this.tutoAnneauUsine.setAttribute('cx', posUsineEcran.x.toFixed(1));
        this.tutoAnneauUsine.setAttribute('cy', posUsineEcran.y.toFixed(1));
        this.tutoCurseurGlissement.setAttribute(
          'transform',
          `translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`,
        );
      }
    }

    if (this.tutorielPhase === 'GOMME') {
      this.chronoGommeTutorielSec += dtSecondes;
      const gx =
        (posMaisonEcran.x + posUsineEcran.x) *
        CONFIG_TUTORIEL.facteurMilieuSegment;
      const gy =
        (posMaisonEcran.y + posUsineEcran.y) *
          CONFIG_TUTORIEL.facteurMilieuSegment +
        CONFIG_TUTORIEL.decalageCurseurGommePx;
      this.tutoCurseurGomme.setAttribute(
        'transform',
        `translate(${gx.toFixed(1)}, ${gy.toFixed(1)})`,
      );

      if (
        estPremierBatimentRelie &&
        this.chronoGommeTutorielSec >= CONFIG_TUTORIEL.dureeAnimationGommeSec
      ) {
        this.marquerTutorielTermine();
      }
    }
  }

  private aDejaVuTutoriel(): boolean {
    try {
      if (typeof localStorage === 'undefined') {
        return false;
      }
      return localStorage.getItem(CONFIG_SAUVEGARDE.cleTutorielTermine) === '1';
    } catch {
      return false;
    }
  }

  private marquerTutorielTermine(): void {
    this.tutorielPhase = 'TERMINE';
    this.masquerTutorielVisuel();
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }
      localStorage.setItem(CONFIG_SAUVEGARDE.cleTutorielTermine, '1');
    } catch {
      // Ignorer si le stockage local est indisponible.
    }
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
      const meilleur = this.scoreManager.obtenirMeilleurScore(
        id,
        this.modeSelectionne,
      );
      if (meilleur > recordGlobal) {
        recordGlobal = meilleur;
      }
    }
    this.recordGlobalAccueil.textContent = String(recordGlobal);
    this.recordGlobalMenu.textContent = String(recordGlobal);
  }

  private mettreAJourBoutonVitesse(
    bouton: HTMLElement,
    estActif: boolean,
  ): void {
    if (estActif) {
      bouton.classList.add('actif');
    } else {
      bouton.classList.remove('actif');
    }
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
    modeJeu: ModeJeu,
  ): void {
    if (modeJeu === 'blitz') {
      this.badgeModeJeu.classList.add('mode-blitz');
      this.texteBadgeModeJeu.textContent = 'Blitz';
    } else {
      this.badgeModeJeu.classList.remove('mode-blitz');
      this.texteBadgeModeJeu.textContent = 'Classique';
    }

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

    this.mettreAJourBoutonVitesse(
      this.btnVitesseX1,
      !enPause && vitesseSimulation === VITESSE_SIMULATION_NORMALE,
    );
    this.mettreAJourBoutonVitesse(
      this.btnVitesseX2,
      !enPause && vitesseSimulation === VITESSE_SIMULATION_RAPIDE,
    );
    this.mettreAJourBoutonVitesse(
      this.btnVitesseX3,
      !enPause && vitesseSimulation === VITESSE_SIMULATION_X3,
    );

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
    villesDebloquees: readonly IdentifiantCarte[] = [],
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

    if (villesDebloquees.length > 0) {
      const nomsVilles = villesDebloquees.map(
        (id) => CARTES_DISPONIBLES[id].nom,
      );
      let prefixe = 'Nouvelle ville débloquée :';
      if (nomsVilles.length > 1) {
        prefixe = 'Nouvelles villes débloquées :';
      }
      this.texteDeblocageGameOver.textContent = `${prefixe} ${nomsVilles.join(', ')}`;
      this.banniereDeblocageGameOver.classList.remove('masque');
    } else {
      this.banniereDeblocageGameOver.classList.add('masque');
    }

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
      if (evenement.code === CONFIG_CONTROLES.toucheMuetAudio) {
        evenement.preventDefault();
        if (this.callbacks.surBasculeAudioMuet !== undefined) {
          this.callbacks.surBasculeAudioMuet();
        }
        return;
      }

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

    this.btnVitesseX1.addEventListener('click', () => {
      this.callbacks.surDefinirVitesse(VITESSE_SIMULATION_NORMALE);
    });

    this.btnVitesseX2.addEventListener('click', () => {
      this.callbacks.surDefinirVitesse(VITESSE_SIMULATION_RAPIDE);
    });

    this.btnVitesseX3.addEventListener('click', () => {
      this.callbacks.surDefinirVitesse(VITESSE_SIMULATION_X3);
    });

    const boutonsAudio = [this.btnAudioMenu, this.btnAudioHud];
    for (const btnAudio of boutonsAudio) {
      btnAudio.addEventListener('click', () => {
        if (this.callbacks.surBasculeAudioMuet !== undefined) {
          this.callbacks.surBasculeAudioMuet();
        }
      });
    }

    const boutonsModeNuit = [this.btnModeNuitMenu, this.btnModeNuitHud];
    for (const btnNuit of boutonsModeNuit) {
      btnNuit.addEventListener('click', () => {
        if (this.callbacks.surBasculeModeNuit !== undefined) {
          this.callbacks.surBasculeModeNuit();
        }
      });
    }

    const boutonsModeDaltonien = [
      this.btnModeDaltonienMenu,
      this.btnModeDaltonienHud,
    ];
    for (const btnDaltonien of boutonsModeDaltonien) {
      btnDaltonien.addEventListener('click', () => {
        if (this.callbacks.surBasculeModeDaltonien !== undefined) {
          this.callbacks.surBasculeModeDaltonien();
        }
      });
    }

    const boutonsModes =
      this.selecteurModeJeu.querySelectorAll<HTMLElement>('.btn-mode-jeu');
    for (const btnMode of boutonsModes) {
      btnMode.addEventListener('click', () => {
        const modeBrut = btnMode.dataset.mode;
        if (modeBrut === 'classique' || modeBrut === 'blitz') {
          this.definirModeSelectionne(modeBrut);
        }
      });
    }
  }

  private definirModeSelectionne(mode: ModeJeu): void {
    this.modeSelectionne = mode;
    const boutonsModes =
      this.selecteurModeJeu.querySelectorAll<HTMLElement>('.btn-mode-jeu');
    for (const btn of boutonsModes) {
      if (btn.dataset.mode === mode) {
        btn.classList.add('actif');
      } else {
        btn.classList.remove('actif');
      }
    }
    this.mettreAJourStatistiquesAccueil();
    this.mettreAJourPanneauVilleActive();
  }

  private lancerVilleActive(): void {
    const carteId = ORDRE_CARTES_CARROUSEL[this.indexCarteActive];
    if (!this.scoreManager.estCarteDebloquee(carteId)) {
      return;
    }
    const definition = CARTES_DISPONIBLES[carteId];
    const themeChoisi =
      this.themesChoisisParCarte.get(carteId) ?? definition.themeParDefaut;
    this.callbacks.surLancerPartie(carteId, themeChoisi, this.modeSelectionne);
  }

  private obtenirSvgCadenas(): string {
    return '<svg viewBox="0 0 24 24" class="icone-svg-cadenas" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" fill="none" stroke="currentColor" stroke-width="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" fill="none" stroke="currentColor" stroke-width="2" /></svg>';
  }

  private rendreSelectionVilles(): void {
    this.listeVillesEditoriale.innerHTML = '';

    for (let i = 0; i < ORDRE_CARTES_CARROUSEL.length; i += 1) {
      const carteId = ORDRE_CARTES_CARROUSEL[i];
      const definition = CARTES_DISPONIBLES[carteId];
      const estDebloquee = this.scoreManager.estCarteDebloquee(carteId);

      const bouton = document.createElement('button');
      bouton.type = 'button';
      bouton.className = 'item-ville-editorial';
      if (i === this.indexCarteActive) {
        bouton.classList.add('actif');
      }
      if (!estDebloquee) {
        bouton.classList.add('verrouillee');
      }

      let badgeVerrouHtml = '';
      if (!estDebloquee) {
        badgeVerrouHtml = `<span class="badge-verrou-ville">${this.obtenirSvgCadenas()}<span>${definition.scoreDeblocage}</span></span>`;
      }

      bouton.innerHTML = `<svg viewBox="0 0 24 24" class="fleche-ville-editorial" aria-hidden="true"><path d="M4 12H19M13 6L19 12L13 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" /></svg><span>${definition.nom}</span>${badgeVerrouHtml}`;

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

    this.rendreTableauRecordsVilles();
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
    const estDebloquee = this.scoreManager.estCarteDebloquee(carteId);
    const themeActif =
      this.themesChoisisParCarte.get(carteId) ?? definition.themeParDefaut;

    this.apercuTopographiqueSvg.innerHTML = this.creerSvgTopographique(
      carteId,
      themeActif,
    );
    this.rendreRessourcesDepartVille(definition);
    this.rendrePastillesThemesVille(definition, themeActif);

    this.titreVilleSelectionnee.textContent = definition.nom;
    const record = this.scoreManager.obtenirRecordDetaille(
      carteId,
      this.modeSelectionne,
    );
    let libelleTrajets = 'trajets';
    if (record.trajets <= 1) {
      libelleTrajets = 'trajet';
    }
    let libelleJours = 'jours';
    if (record.jours <= 1) {
      libelleJours = 'jour';
    }
    if (record.trajets > 0 || record.jours > 0) {
      this.meilleurScoreVille.textContent = `Record : ${record.trajets} ${libelleTrajets} (${record.jours} ${libelleJours})`;
    } else {
      this.meilleurScoreVille.textContent = 'Record : 0 trajet';
    }
    this.descriptionVilleSelectionnee.textContent = definition.description;

    if (this.btnLancerVille instanceof HTMLButtonElement) {
      this.btnLancerVille.disabled = !estDebloquee;
    }
    if (estDebloquee) {
      this.btnLancerVille.classList.remove('verrouille');
      this.btnLancerVille.innerHTML =
        '<span>Jouer</span><svg viewBox="0 0 20 20" class="icone-svg-lecture-bouton" aria-hidden="true"><path d="M6 4.2L15.8 10L6 15.8Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" /></svg>';
    } else {
      const progression = this.scoreManager.obtenirProgressionDeblocage();
      const seuil = definition.scoreDeblocage;
      this.btnLancerVille.classList.add('verrouille');
      this.btnLancerVille.innerHTML = `${this.obtenirSvgCadenas()}<span>${progression} / ${seuil} trajets</span>`;
    }
  }

  private rendreTableauRecordsVilles(): void {
    const totalCumule = this.scoreManager.obtenirTotalTrajetsCumules();
    let libelleTotal = 'trajets cumulés';
    if (totalCumule <= 1) {
      libelleTotal = 'trajet cumulé';
    }
    this.totalTrajetsCumulesMenu.textContent = `${totalCumule} ${libelleTotal}`;
    this.corpsTableauRecords.innerHTML = '';

    for (const carteId of ORDRE_CARTES_CARROUSEL) {
      const definition = CARTES_DISPONIBLES[carteId];
      const estDebloquee = this.scoreManager.estCarteDebloquee(carteId);
      const recordClassique = this.scoreManager.obtenirRecordDetaille(
        carteId,
        'classique',
      );
      const recordBlitz = this.scoreManager.obtenirRecordDetaille(
        carteId,
        'blitz',
      );

      const ligne = document.createElement('div');
      ligne.className = 'ligne-record-ville';

      const nom = document.createElement('span');
      nom.className = 'nom-record-ville';
      if (estDebloquee) {
        nom.textContent = definition.nom;
      } else {
        nom.classList.add('verrouille');
        nom.innerHTML = `${this.obtenirSvgCadenas()}<span>${definition.nom}</span>`;
      }

      const valeurs = document.createElement('span');
      valeurs.className = 'valeurs-record-ville';

      const pastilleClassique = document.createElement('span');
      pastilleClassique.className = 'pastille-record-mode';
      if (recordClassique.trajets > 0) {
        pastilleClassique.textContent = `C ${recordClassique.trajets} (${recordClassique.jours}j)`;
      } else {
        pastilleClassique.textContent = 'C 0';
      }
      pastilleClassique.title = `Classique : ${recordClassique.trajets} trajets, ${recordClassique.jours} jours`;

      const pastilleBlitz = document.createElement('span');
      pastilleBlitz.className = 'pastille-record-mode blitz';
      if (recordBlitz.trajets > 0) {
        pastilleBlitz.textContent = `B ${recordBlitz.trajets} (${recordBlitz.jours}j)`;
      } else {
        pastilleBlitz.textContent = 'B 0';
      }
      pastilleBlitz.title = `Blitz : ${recordBlitz.trajets} trajets, ${recordBlitz.jours} jours`;

      valeurs.appendChild(pastilleClassique);
      valeurs.appendChild(pastilleBlitz);

      ligne.appendChild(nom);
      ligne.appendChild(valeurs);
      this.corpsTableauRecords.appendChild(ligne);
    }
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

    if (this.modeSelectionne === 'blitz') {
      const badgeRp = document.createElement('span');
      badgeRp.className = 'badge-ressource-depart';
      badgeRp.innerHTML = `${this.obtenirSvgRecompense('ROND_POINT').replace('icone-svg-lundi', 'icone-svg-ressource-depart')}<span>${CONFIG_MODE_BLITZ.stockInitialRondsPoints} Rond-point</span>`;
      this.ressourcesDepartVille.appendChild(badgeRp);

      const badgeFeu = document.createElement('span');
      badgeFeu.className = 'badge-ressource-depart';
      badgeFeu.innerHTML = `${this.obtenirSvgRecompense('FEU_CIRCULATION').replace('icone-svg-lundi', 'icone-svg-ressource-depart')}<span>${CONFIG_MODE_BLITZ.stockInitialFeux} Feu</span>`;
      this.ressourcesDepartVille.appendChild(badgeFeu);
    }

    if (nbPonts === 0 && nbTunnels === 0 && this.modeSelectionne !== 'blitz') {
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

    let fondTerrainCouleur = theme.fondTerrain;
    let ligneGrilleCouleur = theme.ligneGrille;
    let alphaLigneGrille = theme.alphaLigneGrille;
    let eauCouleur = theme.eau;
    let eauProfondeCouleur = theme.eauProfonde;
    let montagneCouleur = theme.montagne;
    let sommetCouleur = theme.montagneSommet;

    if (this.modeNuitActif) {
      fondTerrainCouleur = PALETTE_NUIT.fondTerrain;
      ligneGrilleCouleur = PALETTE_NUIT.ligneGrille;
      alphaLigneGrille = PALETTE_NUIT.alphaLigneGrille;
      eauCouleur = PALETTE_NUIT.eau;
      eauProfondeCouleur = PALETTE_NUIT.eauProfonde;
      montagneCouleur = PALETTE_NUIT.montagne;
      sommetCouleur = PALETTE_NUIT.montagneSommet;
    }

    const fondCss = nombreVersHexCss(fondTerrainCouleur);
    const grilleCss = nombreVersHexCss(ligneGrilleCouleur);
    const eauCss = nombreVersHexCss(eauCouleur);
    const eauProfondeCss = nombreVersHexCss(eauProfondeCouleur);
    const montagneCss = nombreVersHexCss(montagneCouleur);
    const sommetCss = nombreVersHexCss(sommetCouleur);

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
      <g stroke="${grilleCss}" stroke-width="1" opacity="${alphaLigneGrille}">${lignesGrille.join('')}</g>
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
