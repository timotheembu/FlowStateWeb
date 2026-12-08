import {
  CARTES_DISPONIBLES,
  CASE_MAISON,
  CASE_USINE,
  CASE_VIDE,
  CONFIG_MODE_BLITZ,
  CONFIG_ONDE_APPARITION,
  CONFIG_PROGRESSION,
  CONFIG_RENDU,
  CONFIG_TEMPS_ET_RECOMPENSES,
  CouleurReseau,
  HAUTEUR_DOUBLE_USINE_CASES,
  HAUTEUR_USINE_CASES,
  IdentifiantCarte,
  IdentifiantTheme,
  LARGEUR_DOUBLE_USINE_CASES,
  LARGEUR_USINE_CASES,
  ModeJeu,
  NIVEAU_USINE_INITIAL,
  ORDRE_COULEURS_RESEAU,
  OffreHebdomadaire,
  TAILLE_GRILLE,
  TypeBonusHebdomadaire,
  VITESSE_SIMULATION_NORMALE,
  VITESSE_SIMULATION_PAUSE,
  VITESSE_SIMULATION_RAPIDE,
  VITESSE_SIMULATION_X3,
  VitesseSimulation,
} from '../config';
import { Maison, Usine, Voiture } from '../models/Entity';
import { CoordonneesGrille, Grille } from '../models/Grid';
import { trouverCheminAvecCout } from '../models/Pathfinding';
import { ScoreManager } from '../models/ScoreManager';

export interface DetailsGameOver {
  readonly usineSatureeDefaite: Usine;
  readonly joursTenus: number;
  readonly trajetsEffectues: number;
  readonly meilleurScore: number;
  readonly nouveauRecord: boolean;
  readonly villesDebloquees: readonly IdentifiantCarte[];
}

export interface CallbacksGameEngine {
  readonly surMiseAJourReseau: () => void;
  readonly surChoixHebdomadaire: (offres: readonly OffreHebdomadaire[]) => void;
  readonly surGameOver: (details: DetailsGameOver) => void;
  readonly surChangementFacteurZoomExpansion: (
    facteurZoom: number,
    centreQuartier?: CoordonneesGrille,
    progressionExpansion?: number,
  ) => void;
  readonly surLivraisonUsine?: () => void;
  readonly surNouvelleSemaine?: () => void;
  readonly surAlerteSaturationUsine?: () => void;
}

export interface OndeApparition {
  readonly x: number;
  readonly y: number;
  readonly couleur: CouleurReseau;
  tempsEcouleSec: number;
}

interface ExtensionDoubleReservee {
  readonly usinePrincipale: Usine;
  readonly origineExtX: number;
  readonly origineExtY: number;
  readonly largeurExt: number;
  readonly hauteurExt: number;
  readonly jourCreation: number;
}

/**
 * Contrôleur principal de la boucle temporelle, de l'apparition procédurale
 * (proximité stricte au départ, usines 3x2 et doubles usines 4x2),
 * des offres intelligentes du lundi et du Game Over.
 */
export class GameEngine {
  private readonly scoreManager: ScoreManager;
  private readonly callbacks: CallbacksGameEngine;
  private grille: Grille;
  private carteId: IdentifiantCarte;
  private themeId: IdentifiantTheme;
  private modeJeu: ModeJeu;
  private maisons: Maison[];
  private usines: Usine[];
  private voitures: Voiture[];
  private ondesApparition: OndeApparition[];
  private extensionsDoublesEnAttente: ExtensionDoubleReservee[];
  private scoreActuel: number;
  private jourIndex: number;
  private joursTotauxEcoules: number;
  private chronoJourSec: number;
  private numeroSemaine: number;
  private enCoursDePartie: boolean;
  private enPause: boolean;
  private tempsEditionPauseRestant: number;
  private vitesseSimulation: VitesseSimulation;
  private vitesseAvantPause:
    | typeof VITESSE_SIMULATION_NORMALE
    | typeof VITESSE_SIMULATION_RAPIDE
    | typeof VITESSE_SIMULATION_X3;
  private choixHebdomadaireActif: boolean;
  private estGameOver: boolean;
  private usineSatureeDefaite: Usine | null;
  private joursTenusDefaite: number;
  private trajetsEffectuesDefaite: number;
  private offresCourantes: OffreHebdomadaire[];
  private centreQuartier: CoordonneesGrille;
  private rayonExpansionActuel: number;
  private zoneVisibleActuelleCases: number;
  private chronoSpawnSec: number;
  private intervalleSpawnActuelSec: number;
  private tempsSimulationEcouleSec: number;
  private tempsDerniereMaison: number;
  private fileMaisonsEnAttente: CouleurReseau[];
  private indiceCouleurSuivante: number;
  private compteurEntites: number;
  private compteurOrdreUsines: number;
  private usinePrioritaireParCouleur: Map<CouleurReseau, Usine>;
  private zoneTerrestrePrincipale: Set<string>;

  constructor(
    scoreManager: ScoreManager,
    carteInitiale: IdentifiantCarte,
    themeInitial: IdentifiantTheme,
    callbacks: CallbacksGameEngine,
  ) {
    this.scoreManager = scoreManager;
    this.callbacks = callbacks;
    this.carteId = carteInitiale;
    this.themeId = themeInitial;
    this.modeJeu = CONFIG_MODE_BLITZ.modeParDefaut;
    this.grille = new Grille(carteInitiale);
    this.maisons = [];
    this.usines = [];
    this.voitures = [];
    this.ondesApparition = [];
    this.extensionsDoublesEnAttente = [];
    this.scoreActuel = 0;
    this.jourIndex = 0;
    this.joursTotauxEcoules = 0;
    this.chronoJourSec = 0;
    this.numeroSemaine = 1;
    this.enCoursDePartie = false;
    this.enPause = false;
    this.tempsEditionPauseRestant =
      CONFIG_TEMPS_ET_RECOMPENSES.dureeEditionPauseSec;
    this.vitesseSimulation = VITESSE_SIMULATION_NORMALE;
    this.vitesseAvantPause = VITESSE_SIMULATION_NORMALE;
    this.choixHebdomadaireActif = false;
    this.estGameOver = false;
    this.usineSatureeDefaite = null;
    this.joursTenusDefaite = 0;
    this.trajetsEffectuesDefaite = 0;
    this.offresCourantes = [];
    const milieu = Math.floor(TAILLE_GRILLE / CONFIG_RENDU.diviseurDemiCase);
    this.centreQuartier = { x: milieu, y: milieu };
    this.rayonExpansionActuel = CONFIG_PROGRESSION.rayonSpawnInitialCases;
    this.zoneVisibleActuelleCases =
      CONFIG_PROGRESSION.zoneVisibleInitialeCases;
    this.chronoSpawnSec = 0;
    this.intervalleSpawnActuelSec =
      CONFIG_PROGRESSION.intervalleSpawnInitialSec *
      this.obtenirFacteurIntervalleSpawnCarte();
    this.tempsSimulationEcouleSec = 0;
    this.tempsDerniereMaison = -CONFIG_PROGRESSION.delaiMinEntreDeuxMaisonsSec;
    this.fileMaisonsEnAttente = [];
    this.indiceCouleurSuivante = 0;
    this.compteurEntites = 0;
    this.compteurOrdreUsines = 0;
    this.usinePrioritaireParCouleur = new Map<CouleurReseau, Usine>();
    this.zoneTerrestrePrincipale = new Set<string>();
  }

  public obtenirGrille(): Grille {
    return this.grille;
  }

  public obtenirCarteId(): IdentifiantCarte {
    return this.carteId;
  }

  public obtenirThemeId(): IdentifiantTheme {
    return this.themeId;
  }

  public obtenirModeJeu(): ModeJeu {
    return this.modeJeu;
  }

  public estPremierBatimentRelie(): boolean {
    if (this.maisons.length === 0 || this.usines.length === 0) {
      return false;
    }
    const premiereMaison = this.maisons[0];
    for (const usine of this.usines) {
      if (usine.couleur !== premiereMaison.couleur) {
        continue;
      }
      const chemin = trouverCheminAvecCout(
        this.grille,
        { x: premiereMaison.x, y: premiereMaison.y },
        {
          x: usine.caseAncrageSortie.x,
          y: usine.caseAncrageSortie.y,
        },
      );
      if (chemin !== null) {
        return true;
      }
    }
    return false;
  }

  private obtenirDureeJourActuelleSec(): number {
    if (this.modeJeu === 'blitz') {
      return CONFIG_MODE_BLITZ.dureeJourneeSec;
    }
    return CONFIG_TEMPS_ET_RECOMPENSES.dureeJourneeSec;
  }

  private obtenirFrequenceBonusActuelleSemaines(): number {
    if (this.modeJeu === 'blitz') {
      return CONFIG_MODE_BLITZ.frequenceBonusSemaines;
    }
    return CONFIG_TEMPS_ET_RECOMPENSES.frequenceBonusSemaines;
  }

  private obtenirFacteurCadenceActuel(): number {
    if (this.modeJeu === 'blitz') {
      return CONFIG_MODE_BLITZ.facteurCadence;
    }
    return 1;
  }

  public obtenirMaisons(): readonly Maison[] {
    return this.maisons;
  }

  public obtenirUsines(): readonly Usine[] {
    return this.usines;
  }

  public obtenirVoitures(): readonly Voiture[] {
    return this.voitures;
  }

  public obtenirOndesApparition(): readonly OndeApparition[] {
    return this.ondesApparition;
  }

  public obtenirScoreActuel(): number {
    return this.scoreActuel;
  }

  public obtenirJourAbrege(): string {
    return CONFIG_TEMPS_ET_RECOMPENSES.joursSemaine[this.jourIndex];
  }

  public obtenirProgressionJour(): number {
    return this.chronoJourSec / this.obtenirDureeJourActuelleSec();
  }

  public estEnCoursDePartie(): boolean {
    return this.enCoursDePartie;
  }

  public estEnPause(): boolean {
    return this.enPause;
  }

  public obtenirTempsEditionPauseRestant(): number {
    return this.tempsEditionPauseRestant;
  }

  public obtenirDureeMaxEditionPause(): number {
    return CONFIG_TEMPS_ET_RECOMPENSES.dureeEditionPauseSec;
  }

  public estEditionPauseVerrouillee(): boolean {
    return this.enPause && this.tempsEditionPauseRestant <= 0;
  }

  public obtenirVitesseSimulation(): VitesseSimulation {
    return this.vitesseSimulation;
  }

  public definirVitesseSimulation(vitesse: VitesseSimulation): void {
    if (!this.enCoursDePartie || this.estGameOver) {
      this.enPause = false;
      this.vitesseSimulation = VITESSE_SIMULATION_NORMALE;
      return;
    }
    if (this.choixHebdomadaireActif) {
      return;
    }
    if (vitesse === VITESSE_SIMULATION_PAUSE) {
      if (this.vitesseSimulation !== VITESSE_SIMULATION_PAUSE) {
        this.vitesseAvantPause = this.vitesseSimulation;
      }
      this.enPause = true;
      this.vitesseSimulation = VITESSE_SIMULATION_PAUSE;
    } else {
      this.enPause = false;
      this.vitesseSimulation = vitesse;
      this.vitesseAvantPause = vitesse;
    }
  }

  public definirPause(actif: boolean): void {
    if (actif) {
      this.definirVitesseSimulation(VITESSE_SIMULATION_PAUSE);
    } else {
      this.definirVitesseSimulation(this.vitesseAvantPause);
    }
  }

  public basculerPause(): void {
    if (
      !this.enCoursDePartie ||
      this.choixHebdomadaireActif ||
      this.estGameOver
    ) {
      return;
    }
    if (this.enPause) {
      this.definirVitesseSimulation(this.vitesseAvantPause);
    } else {
      this.definirVitesseSimulation(VITESSE_SIMULATION_PAUSE);
    }
  }

  public basculerVitesseRapide(): void {
    if (
      !this.enCoursDePartie ||
      this.choixHebdomadaireActif ||
      this.estGameOver
    ) {
      return;
    }
    if (this.vitesseSimulation === VITESSE_SIMULATION_RAPIDE) {
      this.definirVitesseSimulation(VITESSE_SIMULATION_NORMALE);
    } else {
      this.definirVitesseSimulation(VITESSE_SIMULATION_RAPIDE);
    }
  }

  public estChoixHebdomadaireActif(): boolean {
    return this.choixHebdomadaireActif;
  }

  public estEnGameOver(): boolean {
    return this.estGameOver;
  }

  public obtenirUsineSatureeDefaite(): Usine | null {
    return this.usineSatureeDefaite;
  }

  public obtenirJoursTenusDefaite(): number {
    return this.joursTenusDefaite;
  }

  public obtenirTrajetsEffectuesDefaite(): number {
    return this.trajetsEffectuesDefaite;
  }

  public arreterPartie(): void {
    this.enCoursDePartie = false;
    this.enPause = false;
    this.vitesseSimulation = VITESSE_SIMULATION_NORMALE;
    this.vitesseAvantPause = VITESSE_SIMULATION_NORMALE;
    this.choixHebdomadaireActif = false;
    this.usineSatureeDefaite = null;
  }

  public demarrerNouvellePartie(
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
    modeJeu: ModeJeu = CONFIG_MODE_BLITZ.modeParDefaut,
  ): void {
    this.carteId = carteId;
    this.themeId = themeId;
    this.modeJeu = modeJeu;
    this.grille = new Grille(carteId);
    if (this.modeJeu === 'blitz') {
      this.grille.crediterBonus(
        'ROND_POINT',
        CONFIG_MODE_BLITZ.stockInitialRondsPoints,
      );
      this.grille.crediterBonus(
        'FEU_CIRCULATION',
        CONFIG_MODE_BLITZ.stockInitialFeux,
      );
    }
    this.maisons = [];
    this.usines = [];
    this.voitures = [];
    this.ondesApparition = [];
    this.extensionsDoublesEnAttente = [];
    this.scoreActuel = 0;
    this.jourIndex = 0;
    this.joursTotauxEcoules = 0;
    this.chronoJourSec = 0;
    this.numeroSemaine = 1;
    this.enCoursDePartie = true;
    this.enPause = false;
    this.tempsEditionPauseRestant =
      CONFIG_TEMPS_ET_RECOMPENSES.dureeEditionPauseSec;
    this.vitesseSimulation = VITESSE_SIMULATION_NORMALE;
    this.vitesseAvantPause = VITESSE_SIMULATION_NORMALE;
    this.choixHebdomadaireActif = false;
    this.estGameOver = false;
    this.usineSatureeDefaite = null;
    this.joursTenusDefaite = 0;
    this.trajetsEffectuesDefaite = 0;
    this.offresCourantes = [];
    this.rayonExpansionActuel = CONFIG_PROGRESSION.rayonSpawnInitialCases;
    this.zoneVisibleActuelleCases =
      CONFIG_PROGRESSION.zoneVisibleInitialeCases;
    this.chronoSpawnSec = 0;
    this.intervalleSpawnActuelSec =
      (CONFIG_PROGRESSION.intervalleSpawnInitialSec *
        this.obtenirFacteurIntervalleSpawnCarte()) /
      this.obtenirFacteurCadenceActuel();
    this.tempsSimulationEcouleSec = 0;
    this.tempsDerniereMaison = -CONFIG_PROGRESSION.delaiMinEntreDeuxMaisonsSec;
    this.fileMaisonsEnAttente = [];
    this.indiceCouleurSuivante = 0;
    this.compteurEntites = 0;
    this.compteurOrdreUsines = 0;
    this.usinePrioritaireParCouleur.clear();

    this.zoneTerrestrePrincipale = this.grille.obtenirZoneTerrestrePrincipale(
      CONFIG_PROGRESSION.rayonRechercheDepartQuartier,
    );
    this.centreQuartier = this.grille.trouverCentreQuartierInitial(
      this.zoneTerrestrePrincipale,
      CONFIG_PROGRESSION.rayonSpawnInitialCases,
    );
    this.mettreAJourZoneJouable(true);

    const premiereCouleur = this.obtenirProchaineCouleurReseau();
    this.faireApparaitreUsineEtMaisonAssociee(
      premiereCouleur,
      CONFIG_PROGRESSION.nbMaisonsInitialesNouvelleCouleur,
    );

    this.notifierCadrageCamera();
    this.callbacks.surMiseAJourReseau();
  }

  public appliquerChoixHebdomadaire(indexOffre: number): void {
    if (!this.choixHebdomadaireActif) {
      return;
    }
    const offre = this.offresCourantes[indexOffre];
    if (offre !== undefined) {
      this.grille.crediterRoutes(offre.routesBonus);
      this.grille.crediterBonus(offre.typeBonus, offre.quantiteBonus);
    }
    this.choixHebdomadaireActif = false;
    this.offresCourantes = [];
  }

  public mettreAJour(dtSecondes: number): void {
    if (
      !this.enCoursDePartie ||
      this.choixHebdomadaireActif ||
      this.estGameOver
    ) {
      return;
    }

    if (this.enPause || this.vitesseSimulation === VITESSE_SIMULATION_PAUSE) {
      if (this.tempsEditionPauseRestant > 0) {
        this.tempsEditionPauseRestant = Math.max(
          0,
          this.tempsEditionPauseRestant - dtSecondes,
        );
      }
      return;
    }

    if (
      this.tempsEditionPauseRestant <
      CONFIG_TEMPS_ET_RECOMPENSES.dureeEditionPauseSec
    ) {
      this.tempsEditionPauseRestant = Math.min(
        CONFIG_TEMPS_ET_RECOMPENSES.dureeEditionPauseSec,
        this.tempsEditionPauseRestant +
          dtSecondes * CONFIG_TEMPS_ET_RECOMPENSES.vitesseRechargeEditionPause,
      );
    }

    const dtEffectif = dtSecondes * this.vitesseSimulation;
    this.tempsSimulationEcouleSec += dtEffectif;
    const dureeJour = this.obtenirDureeJourActuelleSec();
    const frequenceBonus = this.obtenirFrequenceBonusActuelleSemaines();
    const facteurCadence = this.obtenirFacteurCadenceActuel();

    this.chronoJourSec += dtEffectif;
    if (this.chronoJourSec >= dureeJour) {
      this.chronoJourSec -= dureeJour;
      this.joursTotauxEcoules += 1;
      this.jourIndex =
        (this.jourIndex + 1) % CONFIG_TEMPS_ET_RECOMPENSES.joursSemaine.length;

      if (this.jourIndex === 0) {
        this.numeroSemaine += 1;
        this.elargirRayonHebdomadaire();
        if (this.callbacks.surNouvelleSemaine !== undefined) {
          this.callbacks.surNouvelleSemaine();
        }
        const couleurForcee = this.obtenirProchaineCouleurAIntroduireForcee();
        if (couleurForcee !== null) {
          if (
            this.faireApparaitreUsineEtMaisonAssociee(
              couleurForcee,
              CONFIG_PROGRESSION.nbMaisonsInitialesNouvelleCouleur,
            )
          ) {
            this.callbacks.surMiseAJourReseau();
          }
        }
        if (this.numeroSemaine % frequenceBonus === 0) {
          this.declencherChoixHebdomadaire();
          return;
        }
      }
    }

    this.traiterFileMaisonsEnAttente();

    this.chronoSpawnSec += dtEffectif;
    if (this.chronoSpawnSec >= this.intervalleSpawnActuelSec) {
      this.chronoSpawnSec = 0;
      let facteurAcceleration: number =
        CONFIG_PROGRESSION.facteurAccelerationSpawn;
      if (this.numeroSemaine <= CONFIG_PROGRESSION.seuilSemainesSansObstacle) {
        facteurAcceleration = CONFIG_PROGRESSION.facteurAccelerationSpawnDebut;
      }
      const intervalleMin =
        (CONFIG_PROGRESSION.intervalleSpawnMinSec *
          this.obtenirFacteurIntervalleSpawnCarte()) /
        facteurCadence;
      this.intervalleSpawnActuelSec = Math.max(
        intervalleMin,
        this.intervalleSpawnActuelSec * facteurAcceleration,
      );

      this.declencherApparitionProcedurale();

      if (this.peutDemarrerDezoomCamera()) {
        const plafondRayon = this.obtenirPlafondRayonActuel();
        this.rayonExpansionActuel = Math.min(
          plafondRayon,
          this.rayonExpansionActuel +
            CONFIG_PROGRESSION.pasExpansionRayonCases *
              this.obtenirFacteurVitesseExpansionCarte(),
        );
        this.zoneVisibleActuelleCases = Math.min(
          CONFIG_PROGRESSION.zoneVisibleMaxCases,
          this.zoneVisibleActuelleCases +
            CONFIG_PROGRESSION.pasDezoomParBatiment,
        );
        this.mettreAJourZoneJouable(false);
        this.notifierCadrageCamera();
        this.callbacks.surMiseAJourReseau();
      }
    }

    for (let i = this.ondesApparition.length - 1; i >= 0; i -= 1) {
      this.ondesApparition[i].tempsEcouleSec += dtSecondes;
      if (
        this.ondesApparition[i].tempsEcouleSec >=
        CONFIG_ONDE_APPARITION.dureeSec
      ) {
        this.ondesApparition.splice(i, 1);
      }
    }

    const capteursFeux = this.voitures.map((v) => v.obtenirEtatCapteurFeu());
    this.grille.mettreAJourFeux(dtEffectif, capteursFeux);

    let totalLivrees = 0;
    let usineSaturee: Usine | null = null;
    let alerteSaturationActive = false;
    for (const usine of this.usines) {
      usine.mettreAJour(dtEffectif * facteurCadence);
      totalLivrees += usine.obtenirTotalDemandesLivrees();
      const demandesAttente = usine.obtenirDemandesEnAttente();
      if (demandesAttente >= usine.obtenirSeuilAlerteSaturation()) {
        alerteSaturationActive = true;
      }
      if (
        usineSaturee === null &&
        demandesAttente >= usine.obtenirSeuilDefaite()
      ) {
        usineSaturee = usine;
      }
    }
    if (
      totalLivrees > this.scoreActuel &&
      this.callbacks.surLivraisonUsine !== undefined
    ) {
      this.callbacks.surLivraisonUsine();
    }
    this.scoreActuel = totalLivrees;
    if (usineSaturee !== null) {
      this.declencherGameOver(usineSaturee);
      return;
    }
    if (
      alerteSaturationActive &&
      this.callbacks.surAlerteSaturationUsine !== undefined
    ) {
      this.callbacks.surAlerteSaturationUsine();
    }

    this.assignerTrajetsDisponibles();

    for (const voiture of this.voitures) {
      voiture.mettreAJour(dtEffectif, this.grille, this.voitures);
    }

    const casesOccupees = new Set<string>();
    for (const voiture of this.voitures) {
      for (const coord of voiture.obtenirCasesOccupeesOuVisees()) {
        casesOccupees.add(`${coord.x},${coord.y}`);
      }
    }
    if (this.grille.finaliserSuppressionsLiberees(casesOccupees)) {
      this.callbacks.surMiseAJourReseau();
    }
  }

  private obtenirPlafondRayonActuel(): number {
    const nbBatiments = this.maisons.length + this.usines.length;
    if (
      this.numeroSemaine <= CONFIG_PROGRESSION.seuilSemainesVilleConcentree &&
      nbBatiments < CONFIG_PROGRESSION.seuilBatimentsVilleConcentree
    ) {
      return CONFIG_PROGRESSION.rayonSpawnConcentreCases;
    }
    return CONFIG_PROGRESSION.rayonSpawnMaxCases;
  }

  private obtenirFacteurIntervalleSpawnCarte(): number {
    return (
      CARTES_DISPONIBLES[this.carteId].parametresDepart
        ?.facteurIntervalleSpawn ?? 1
    );
  }

  private obtenirFacteurVitesseExpansionCarte(): number {
    return (
      CARTES_DISPONIBLES[this.carteId].parametresDepart
        ?.facteurVitesseExpansion ?? 1
    );
  }

  private obtenirProbabiliteNouvelleUsineCarte(): number {
    return (
      CARTES_DISPONIBLES[this.carteId].parametresDepart
        ?.probabiliteNouvelleUsine ??
      CONFIG_PROGRESSION.probabiliteNouvelleUsine
    );
  }

  private obtenirSeuilSemaineAutorouteCarte(): number {
    return (
      CARTES_DISPONIBLES[this.carteId].parametresDepart
        ?.seuilSemaineAutoroute ?? CONFIG_PROGRESSION.seuilSemaineAutoroute
    );
  }

  private elargirRayonHebdomadaire(): void {
    const plafondRayon = this.obtenirPlafondRayonActuel();
    this.rayonExpansionActuel = Math.min(
      plafondRayon,
      this.rayonExpansionActuel +
        CONFIG_PROGRESSION.pasExpansionRayonParSemaine *
          this.obtenirFacteurVitesseExpansionCarte(),
    );

    const diametreMinimumVisible =
      this.rayonExpansionActuel * CONFIG_RENDU.diviseurDemiCase +
      CONFIG_PROGRESSION.margeVisibleAutourSpawnCases;

    if (diametreMinimumVisible > this.zoneVisibleActuelleCases) {
      this.zoneVisibleActuelleCases = Math.min(
        CONFIG_PROGRESSION.zoneVisibleMaxCases,
        diametreMinimumVisible,
      );
    }

    this.mettreAJourZoneJouable(false);
    this.notifierCadrageCamera();
    this.callbacks.surMiseAJourReseau();
  }

  private mettreAJourZoneJouable(initialisation: boolean): void {
    const demiRayonSpawn = Math.max(
      CONFIG_PROGRESSION.rayonZoneJouableInitialCases,
      Math.ceil(this.rayonExpansionActuel) +
        CONFIG_PROGRESSION.margeZoneJouableAutourSpawnCases,
    );
    const demiVisible = Math.ceil(
      this.zoneVisibleActuelleCases / CONFIG_RENDU.diviseurDemiCase,
    );
    const demiZone = Math.max(demiRayonSpawn, demiVisible);

    let nouveauMinX = this.centreQuartier.x - demiZone;
    let nouveauMaxX = this.centreQuartier.x + demiZone;
    let nouveauMinY = this.centreQuartier.y - demiZone;
    let nouveauMaxY = this.centreQuartier.y + demiZone;

    if (this.rayonExpansionActuel >= CONFIG_PROGRESSION.rayonSpawnMaxCases) {
      nouveauMinX = 0;
      nouveauMaxX = TAILLE_GRILLE - 1;
      nouveauMinY = 0;
      nouveauMaxY = TAILLE_GRILLE - 1;
    }

    if (!initialisation) {
      const actuelle = this.grille.obtenirZoneJouable();
      nouveauMinX = Math.min(actuelle.minX, nouveauMinX);
      nouveauMaxX = Math.max(actuelle.maxX, nouveauMaxX);
      nouveauMinY = Math.min(actuelle.minY, nouveauMinY);
      nouveauMaxY = Math.max(actuelle.maxY, nouveauMaxY);
    }

    this.grille.definirZoneJouable(
      nouveauMinX,
      nouveauMaxX,
      nouveauMinY,
      nouveauMaxY,
    );
  }

  private ajouterOndeApparition(
    x: number,
    y: number,
    couleur: CouleurReseau,
  ): void {
    this.ondesApparition.push({
      x,
      y,
      couleur,
      tempsEcouleSec: 0,
    });
  }

  private notifierCadrageCamera(): void {
    const facteurZoom = TAILLE_GRILLE / this.zoneVisibleActuelleCases;
    const plageVisible =
      CONFIG_PROGRESSION.zoneVisibleMaxCases -
      CONFIG_PROGRESSION.zoneVisibleInitialeCases;
    let progression = 0;
    if (plageVisible > 0) {
      progression =
        (this.zoneVisibleActuelleCases -
          CONFIG_PROGRESSION.zoneVisibleInitialeCases) /
        plageVisible;
    }

    this.callbacks.surChangementFacteurZoomExpansion(
      facteurZoom,
      this.centreQuartier,
      progression,
    );
  }

  private peutDemarrerDezoomCamera(): boolean {
    const nbBatiments = this.maisons.length + this.usines.length;
    if (
      nbBatiments >= CONFIG_PROGRESSION.seuilDebutDezoomBatiments &&
      this.joursTotauxEcoules >= CONFIG_PROGRESSION.seuilDebutDezoomJours
    ) {
      return true;
    }
    return false;
  }

  private doitImposerConnectiviteTerrestre(): boolean {
    const possedePont =
      this.grille.obtenirStockPonts() > 0 ||
      this.grille.obtenirTousLesPonts().length > 0;
    const possedeTunnel =
      this.grille.obtenirStockTunnels() > 0 ||
      this.grille.obtenirTousLesTunnels().length > 0;

    if (possedePont || possedeTunnel) {
      return false;
    }
    return true;
  }

  private estSortieConnecteeAuReseauTerrestre(
    sortieCandidat: CoordonneesGrille,
    couleurCible: CouleurReseau | null,
    cellulesExclues: readonly CoordonneesGrille[],
  ): boolean {
    if (!this.doitImposerConnectiviteTerrestre()) {
      return true;
    }

    if (this.usines.length === 0) {
      const cle = `${sortieCandidat.x},${sortieCandidat.y}`;
      if (this.zoneTerrestrePrincipale.size > 0) {
        return this.zoneTerrestrePrincipale.has(cle);
      }
      return true;
    }

    let referenceSortie: CoordonneesGrille = this.usines[0].caseSortie;
    if (couleurCible !== null) {
      const prioritaire = this.usinePrioritaireParCouleur.get(couleurCible);
      if (prioritaire !== undefined) {
        referenceSortie = prioritaire.caseSortie;
      } else {
        for (const usine of this.usines) {
          if (usine.couleur === couleurCible) {
            referenceSortie = usine.caseSortie;
            break;
          }
        }
      }
    }

    return this.grille.estAccessibleParRouteSimple(
      referenceSortie,
      sortieCandidat,
      cellulesExclues,
    );
  }

  private compterUsinesParCouleur(couleur: CouleurReseau): number {
    let compteur = 0;
    for (const usine of this.usines) {
      if (usine.couleur === couleur) {
        compteur += 1;
      }
    }
    return compteur;
  }

  private compterMaisonsParCouleur(couleur: CouleurReseau): number {
    let compteur = 0;
    for (const maison of this.maisons) {
      if (maison.couleur === couleur) {
        compteur += 1;
      }
    }
    return compteur;
  }

  private obtenirCouleursActives(): Set<CouleurReseau> {
    const actives = new Set<CouleurReseau>();
    for (const usine of this.usines) {
      actives.add(usine.couleur);
    }
    return actives;
  }

  private calculerQuotaMaisonsPourCouleur(couleur: CouleurReseau): number {
    let quotaTotal = 0;
    for (const usine of this.usines) {
      if (usine.couleur === couleur) {
        quotaTotal += usine.obtenirQuotaMaisons();
      }
    }
    return quotaTotal;
  }

  private peutAjouterMaisonPourCouleur(couleur: CouleurReseau): boolean {
    const quotaMax = this.calculerQuotaMaisonsPourCouleur(couleur);
    if (quotaMax <= 0) {
      return false;
    }
    const nbMaisons = this.compterMaisonsParCouleur(couleur);
    return nbMaisons < quotaMax;
  }

  private obtenirProchaineCouleurAIntroduireForcee(): CouleurReseau | null {
    if (this.usines.length >= CONFIG_PROGRESSION.nbMaxUsines) {
      return null;
    }

    let nbCouleursAttendues = 0;
    for (const semaineSeuil of CONFIG_PROGRESSION.semainesIntroductionCouleurs) {
      if (semaineSeuil <= this.numeroSemaine) {
        nbCouleursAttendues += 1;
      }
    }

    if (
      this.maisons.length >= CONFIG_PROGRESSION.nbMaisonsSeuilCouleur2 &&
      nbCouleursAttendues < CONFIG_PROGRESSION.nbMaisonsInitialesNouvelleCouleur
    ) {
      nbCouleursAttendues =
        CONFIG_PROGRESSION.nbMaisonsInitialesNouvelleCouleur;
    }

    const actives = this.obtenirCouleursActives();
    if (actives.size >= nbCouleursAttendues) {
      return null;
    }

    for (const couleur of ORDRE_COULEURS_RESEAU) {
      if (!actives.has(couleur)) {
        return couleur;
      }
    }
    return null;
  }

  private choisirCouleurMaisonEquilibree(): CouleurReseau | null {
    const actives = this.obtenirCouleursActives();
    let meilleurRatio = Number.POSITIVE_INFINITY;
    const meilleuresCouleurs: CouleurReseau[] = [];

    for (const couleur of actives) {
      if (!this.peutAjouterMaisonPourCouleur(couleur)) {
        continue;
      }
      const quotaMax = this.calculerQuotaMaisonsPourCouleur(couleur);
      const nbMaisons = this.compterMaisonsParCouleur(couleur);
      const ratio = nbMaisons / quotaMax;
      if (ratio < meilleurRatio) {
        meilleurRatio = ratio;
        meilleuresCouleurs.length = 0;
        meilleuresCouleurs.push(couleur);
      } else if (ratio === meilleurRatio) {
        meilleuresCouleurs.push(couleur);
      }
    }

    if (meilleuresCouleurs.length === 0) {
      return null;
    }
    const idx = Math.floor(Math.random() * meilleuresCouleurs.length);
    return meilleuresCouleurs[idx];
  }

  private declencherApparitionProcedurale(): void {
    const couleurForcee = this.obtenirProchaineCouleurAIntroduireForcee();
    if (couleurForcee !== null) {
      if (
        this.faireApparaitreUsineEtMaisonAssociee(
          couleurForcee,
          CONFIG_PROGRESSION.nbMaisonsInitialesNouvelleCouleur,
        )
      ) {
        this.callbacks.surMiseAJourReseau();
        return;
      }
    }

    const doitTraiterBrancheUsine =
      Math.random() < this.obtenirProbabiliteNouvelleUsineCarte();

    if (doitTraiterBrancheUsine) {
      if (this.tenterEvolutionUsineExistante()) {
        this.callbacks.surMiseAJourReseau();
        return;
      }

      if (this.usines.length < CONFIG_PROGRESSION.nbMaxUsines) {
        if (this.tenterActivationDoubleUsineDifferee()) {
          this.callbacks.surMiseAJourReseau();
          return;
        }

        const couleur = this.obtenirProchaineCouleurReseau();
        let nbMaisonsInitiales: number =
          CONFIG_PROGRESSION.nbMaisonsInitialesUsineExistante;
        if (!this.obtenirCouleursActives().has(couleur)) {
          nbMaisonsInitiales =
            CONFIG_PROGRESSION.nbMaisonsInitialesNouvelleCouleur;
        }
        if (
          this.faireApparaitreUsineEtMaisonAssociee(couleur, nbMaisonsInitiales)
        ) {
          this.callbacks.surMiseAJourReseau();
        }
        return;
      }
    }

    if (
      this.fileMaisonsEnAttente.length === 0 &&
      this.maisons.length < CONFIG_PROGRESSION.nbMaxMaisons &&
      this.usines.length > 0
    ) {
      const couleurMaison = this.choisirCouleurMaisonEquilibree();
      if (
        couleurMaison !== null &&
        this.planifierOuFaireApparaitreMaison(couleurMaison)
      ) {
        this.callbacks.surMiseAJourReseau();
        return;
      }
    }

    if (this.usines.length < CONFIG_PROGRESSION.nbMaxUsines) {
      if (this.tenterActivationDoubleUsineDifferee()) {
        this.callbacks.surMiseAJourReseau();
        return;
      }
      const couleurSecours = this.obtenirProchaineCouleurReseau();
      let nbMaisonsSecours: number =
        CONFIG_PROGRESSION.nbMaisonsInitialesUsineExistante;
      if (!this.obtenirCouleursActives().has(couleurSecours)) {
        nbMaisonsSecours =
          CONFIG_PROGRESSION.nbMaisonsInitialesNouvelleCouleur;
      }
      if (
        this.faireApparaitreUsineEtMaisonAssociee(
          couleurSecours,
          nbMaisonsSecours,
        )
      ) {
        this.callbacks.surMiseAJourReseau();
        return;
      }
    }

    if (this.tenterEvolutionUsineExistante()) {
      this.callbacks.surMiseAJourReseau();
    }
  }

  private tenterEvolutionUsineExistante(): boolean {
    if (this.numeroSemaine < CONFIG_PROGRESSION.seuilSemaineEvolutionUsine) {
      return false;
    }

    const candidates = this.usines.filter(
      (usine) => usine.niveau === NIVEAU_USINE_INITIAL,
    );
    if (candidates.length === 0) {
      return false;
    }

    if (Math.random() >= CONFIG_PROGRESSION.probabiliteEvolutionUsine) {
      return false;
    }

    const cible = candidates[Math.floor(Math.random() * candidates.length)];
    if (!cible.evoluerEnNiveau2()) {
      return false;
    }

    this.ajouterOndeApparition(
      cible.x + (LARGEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
      cible.y + (HAUTEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
      cible.couleur,
    );
    return true;
  }

  private tenterActivationDoubleUsineDifferee(): boolean {
    for (let i = this.extensionsDoublesEnAttente.length - 1; i >= 0; i -= 1) {
      const ext = this.extensionsDoublesEnAttente[i];
      if (
        !this.grille.zoneEstVide(
          ext.origineExtX,
          ext.origineExtY,
          ext.largeurExt,
          ext.hauteurExt,
        )
      ) {
        this.extensionsDoublesEnAttente.splice(i, 1);
      }
    }

    if (this.extensionsDoublesEnAttente.length === 0) {
      return false;
    }

    if (Math.random() >= CONFIG_PROGRESSION.probabiliteActivationDoubleUsine) {
      return false;
    }

    for (let i = 0; i < this.extensionsDoublesEnAttente.length; i += 1) {
      const ext = this.extensionsDoublesEnAttente[i];
      const ageEnJours = this.joursTotauxEcoules - ext.jourCreation;
      if (ageEnJours < CONFIG_PROGRESSION.delaiMinDoubleUsineJours) {
        continue;
      }

      this.extensionsDoublesEnAttente.splice(i, 1);
      if (this.completerDoubleUsine(ext)) {
        return true;
      }
    }

    return false;
  }

  private completerDoubleUsine(extension: ExtensionDoubleReservee): boolean {
    if (
      !this.grille.zoneEstVide(
        extension.origineExtX,
        extension.origineExtY,
        extension.largeurExt,
        extension.hauteurExt,
      )
    ) {
      return false;
    }

    let couleur = this.obtenirProchaineCouleurReseau();
    if (couleur === extension.usinePrincipale.couleur) {
      couleur = this.obtenirProchaineCouleurReseau();
    }

    if (
      !this.grille.activerExtensionDoubleUsine(
        extension.usinePrincipale.id,
        extension.origineExtX,
        extension.origineExtY,
        extension.largeurExt,
        extension.hauteurExt,
      )
    ) {
      return false;
    }

    this.compteurEntites += 1;
    this.compteurOrdreUsines += 1;
    const secondeUsine = new Usine(
      `usine_${this.compteurEntites}`,
      extension.origineExtX,
      extension.origineExtY,
      couleur,
      extension.usinePrincipale.caseSortie,
      extension.usinePrincipale.caseAncrageSortie,
      this.compteurOrdreUsines,
    );

    extension.usinePrincipale.fusionnerEnDoubleUsine(secondeUsine);
    this.usines.push(secondeUsine);
    this.usinePrioritaireParCouleur.set(couleur, secondeUsine);
    this.ajouterOndeApparition(
      extension.origineExtX +
        (extension.largeurExt - 1) / CONFIG_RENDU.diviseurDemiCase,
      extension.origineExtY +
        (extension.hauteurExt - 1) / CONFIG_RENDU.diviseurDemiCase,
      couleur,
    );
    this.planifierOuFaireApparaitreMaison(couleur);
    return true;
  }

  private faireApparaitreUsineEtMaisonAssociee(
    couleur: CouleurReseau,
    nbMaisonsAssociees: number = CONFIG_PROGRESSION.nbMaisonsInitialesUsineExistante,
  ): boolean {
    const tenterDouble =
      Math.random() < CONFIG_PROGRESSION.probabiliteDoubleUsine;

    let largeurRecherche = LARGEUR_USINE_CASES;
    let hauteurRecherche = HAUTEUR_USINE_CASES;
    if (tenterDouble) {
      largeurRecherche = LARGEUR_DOUBLE_USINE_CASES;
      hauteurRecherche = HAUTEUR_DOUBLE_USINE_CASES;
    }

    let posUsine = this.trouverEmplacementUsineMultiCases(
      largeurRecherche,
      hauteurRecherche,
      couleur,
    );
    let estDoubleReservee = tenterDouble && posUsine !== null;

    if (posUsine === null && tenterDouble) {
      posUsine = this.trouverEmplacementUsineMultiCases(
        LARGEUR_USINE_CASES,
        HAUTEUR_USINE_CASES,
        couleur,
      );
      estDoubleReservee = false;
    }

    if (posUsine === null) {
      return false;
    }

    const acces = this.grille.trouverSortiePerimetreRectangle(
      posUsine.x,
      posUsine.y,
      LARGEUR_USINE_CASES,
      HAUTEUR_USINE_CASES,
    );
    if (acces === null) {
      return false;
    }

    this.compteurEntites += 1;
    const idUsine = `usine_${this.compteurEntites}`;

    if (
      !this.grille.enregistrerBatimentMultiCases(
        idUsine,
        posUsine.x,
        posUsine.y,
        LARGEUR_USINE_CASES,
        HAUTEUR_USINE_CASES,
        CASE_USINE,
        acces.ancrage,
        acces.sortie,
      )
    ) {
      return false;
    }

    this.compteurOrdreUsines += 1;
    const usine = new Usine(
      idUsine,
      posUsine.x,
      posUsine.y,
      couleur,
      acces.sortie,
      acces.ancrage,
      this.compteurOrdreUsines,
    );
    this.usines.push(usine);
    this.usinePrioritaireParCouleur.set(couleur, usine);
    this.ajouterOndeApparition(
      posUsine.x + (LARGEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
      posUsine.y + (HAUTEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
      couleur,
    );

    if (estDoubleReservee) {
      const origineExtX = posUsine.x + LARGEUR_USINE_CASES;
      const origineExtY = posUsine.y;
      const largeurExt = LARGEUR_DOUBLE_USINE_CASES - LARGEUR_USINE_CASES;
      const hauteurExt = HAUTEUR_DOUBLE_USINE_CASES;

      this.extensionsDoublesEnAttente.push({
        usinePrincipale: usine,
        origineExtX,
        origineExtY,
        largeurExt,
        hauteurExt,
        jourCreation: this.joursTotauxEcoules,
      });
    }

    for (let i = 0; i < nbMaisonsAssociees; i += 1) {
      this.planifierOuFaireApparaitreMaison(couleur);
    }
    return true;
  }

  private peutFaireApparaitreMaisonMaintenant(): boolean {
    return (
      this.tempsSimulationEcouleSec - this.tempsDerniereMaison >=
      CONFIG_PROGRESSION.delaiMinEntreDeuxMaisonsSec
    );
  }

  private compterMaisonsEnAttenteParCouleur(couleur: CouleurReseau): number {
    let total = 0;
    for (const c of this.fileMaisonsEnAttente) {
      if (c === couleur) {
        total += 1;
      }
    }
    return total;
  }

  private peutPlanifierMaisonPourCouleur(couleur: CouleurReseau): boolean {
    if (
      this.maisons.length + this.fileMaisonsEnAttente.length >=
      CONFIG_PROGRESSION.nbMaxMaisons
    ) {
      return false;
    }
    const quotaMax = this.calculerQuotaMaisonsPourCouleur(couleur);
    const totalPrevus =
      this.compterMaisonsParCouleur(couleur) +
      this.compterMaisonsEnAttenteParCouleur(couleur);
    return totalPrevus < quotaMax;
  }

  private planifierOuFaireApparaitreMaison(couleur: CouleurReseau): boolean {
    if (
      this.fileMaisonsEnAttente.length === 0 &&
      this.peutFaireApparaitreMaisonMaintenant()
    ) {
      return this.faireApparaitreMaisonPourCouleur(couleur);
    }
    if (!this.peutPlanifierMaisonPourCouleur(couleur)) {
      return false;
    }
    this.fileMaisonsEnAttente.push(couleur);
    return true;
  }

  private traiterFileMaisonsEnAttente(): void {
    while (
      this.fileMaisonsEnAttente.length > 0 &&
      this.peutFaireApparaitreMaisonMaintenant()
    ) {
      const couleur = this.fileMaisonsEnAttente.shift();
      if (couleur === undefined) {
        break;
      }
      if (this.faireApparaitreMaisonPourCouleur(couleur)) {
        this.mettreAJourZoneJouable(false);
        this.notifierCadrageCamera();
        this.callbacks.surMiseAJourReseau();
        return;
      }
    }
  }

  private faireApparaitreMaisonPourCouleur(couleur: CouleurReseau): boolean {
    if (!this.peutFaireApparaitreMaisonMaintenant()) {
      return false;
    }
    if (!this.peutAjouterMaisonPourCouleur(couleur)) {
      return false;
    }
    const posMaison = this.trouverEmplacementMaisonValide(couleur);
    if (posMaison === null) {
      return false;
    }
    const sortieMaison = this.grille.trouverSortieLibreAdjacente(
      posMaison.x,
      posMaison.y,
    );
    if (sortieMaison === null) {
      return false;
    }

    this.compteurEntites += 1;
    const idMaison = `maison_${this.compteurEntites}`;

    if (
      !this.grille.enregistrerBatiment(
        posMaison.x,
        posMaison.y,
        CASE_MAISON,
        sortieMaison.x,
        sortieMaison.y,
        idMaison,
      )
    ) {
      return false;
    }

    const usinePrioritaire = this.usinePrioritaireParCouleur.get(couleur);
    let idUsineLiee: number | null = null;
    if (usinePrioritaire !== undefined) {
      idUsineLiee = usinePrioritaire.ordreApparition;
    }

    const maison = new Maison(
      idMaison,
      posMaison.x,
      posMaison.y,
      couleur,
      sortieMaison,
      idUsineLiee,
    );
    this.maisons.push(maison);
    this.voitures.push(...maison.voitures);
    this.tempsDerniereMaison = this.tempsSimulationEcouleSec;
    this.ajouterOndeApparition(posMaison.x, posMaison.y, couleur);
    return true;
  }

  private trouverReferenceObstaclePourCouleur(
    couleurCible: CouleurReseau,
  ): CoordonneesGrille | null {
    for (const maison of this.maisons) {
      if (maison.couleur === couleurCible) {
        return maison.caseSortie;
      }
    }
    if (this.usines.length > 0) {
      return this.usines[0].caseSortie;
    }
    return null;
  }

  private trouverEmplacementUsineMultiCases(
    largeurCases: number,
    hauteurCases: number,
    couleurCible?: CouleurReseau,
  ): CoordonneesGrille | null {
    let referenceObstacle: CoordonneesGrille | null = null;
    if (couleurCible !== undefined) {
      referenceObstacle = this.trouverReferenceObstaclePourCouleur(couleurCible);
    }

    if (
      couleurCible !== undefined &&
      !this.doitImposerConnectiviteTerrestre() &&
      referenceObstacle !== null &&
      Math.random() < CONFIG_PROGRESSION.probabiliteUsineOutreObstacle
    ) {
      const outreObstacle = this.chercherEmplacementUsine(
        largeurCases,
        hauteurCases,
        couleurCible,
        referenceObstacle,
        true,
        true,
      );
      if (outreObstacle !== null) {
        return outreObstacle;
      }
    }

    const distantQuartier = this.chercherEmplacementUsine(
      largeurCases,
      hauteurCases,
      couleurCible,
      referenceObstacle,
      false,
      true,
    );
    if (distantQuartier !== null) {
      return distantQuartier;
    }

    return this.chercherEmplacementUsine(
      largeurCases,
      hauteurCases,
      couleurCible,
      referenceObstacle,
      false,
      false,
    );
  }

  private chercherEmplacementUsine(
    largeurCases: number,
    hauteurCases: number,
    couleurCible: CouleurReseau | undefined,
    referenceObstacle: CoordonneesGrille | null,
    exigerSeparationObstacle: boolean,
    exigerDistanceQuartier: boolean,
  ): CoordonneesGrille | null {
    const marge = CONFIG_PROGRESSION.margeBordGrilleSpawn;
    let rayon = Math.round(this.rayonExpansionActuel);

    while (rayon <= CONFIG_PROGRESSION.rayonSpawnMaxCases) {
      const minX = Math.max(marge, this.centreQuartier.x - rayon);
      const maxX = Math.min(
        TAILLE_GRILLE - largeurCases - marge,
        this.centreQuartier.x + rayon,
      );
      const minY = Math.max(marge, this.centreQuartier.y - rayon);
      const maxY = Math.min(
        TAILLE_GRILLE - hauteurCases - marge,
        this.centreQuartier.y + rayon,
      );

      if (maxX >= minX && maxY >= minY) {
        const candidatsVus = new Set<string>();
        let meilleurCandidat: CoordonneesGrille | null = null;
        let meilleurScore = Number.NEGATIVE_INFINITY;

        for (
          let tentative = 0;
          tentative < CONFIG_PROGRESSION.nbMaxTentativesPlacement;
          tentative += 1
        ) {
          if (
            candidatsVus.size >= CONFIG_PROGRESSION.nbCandidatsUsineAEvaluer
          ) {
            break;
          }

          const x = minX + Math.floor(Math.random() * (maxX - minX + 1));
          const y = minY + Math.floor(Math.random() * (maxY - minY + 1));
          const cle = `${x},${y}`;
          if (candidatsVus.has(cle)) {
            continue;
          }

          if (!this.grille.zoneEstVide(x, y, largeurCases, hauteurCases)) {
            continue;
          }

          const acces = this.grille.trouverSortiePerimetreRectangle(
            x,
            y,
            LARGEUR_USINE_CASES,
            HAUTEUR_USINE_CASES,
          );
          if (acces === null) {
            continue;
          }

          if (!this.respecteDistanceEntreUsines(x, y)) {
            continue;
          }

          if (
            exigerDistanceQuartier &&
            couleurCible !== undefined &&
            !this.respecteDistanceUsineQuartierCouleur(x, y, couleurCible)
          ) {
            continue;
          }

          const cellulesEmprise: CoordonneesGrille[] = [];
          for (let dy = 0; dy < hauteurCases; dy += 1) {
            for (let dx = 0; dx < largeurCases; dx += 1) {
              cellulesEmprise.push({ x: x + dx, y: y + dy });
            }
          }

          if (
            !this.estSortieConnecteeAuReseauTerrestre(
              acces.sortie,
              null,
              cellulesEmprise,
            )
          ) {
            continue;
          }

          if (exigerSeparationObstacle && referenceObstacle !== null) {
            if (
              this.grille.estAccessibleParRouteSimple(
                referenceObstacle,
                acces.sortie,
                cellulesEmprise,
              )
            ) {
              continue;
            }
          }

          candidatsVus.add(cle);
          const score = this.calculerScorePlacementUsine(
            x,
            y,
            acces.sortie,
            couleurCible,
            referenceObstacle,
            cellulesEmprise,
          );
          if (meilleurCandidat === null || score > meilleurScore) {
            meilleurScore = score;
            meilleurCandidat = { x, y };
          }
        }

        if (meilleurCandidat !== null) {
          return meilleurCandidat;
        }
      }

      rayon += 1;
    }
    return null;
  }

  private calculerScorePlacementUsine(
    x: number,
    y: number,
    sortie: CoordonneesGrille,
    couleurCible: CouleurReseau | undefined,
    referenceObstacle: CoordonneesGrille | null,
    cellulesEmprise: readonly CoordonneesGrille[],
  ): number {
    const centreUsine: CoordonneesGrille = {
      x: x + (LARGEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
      y: y + (HAUTEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
    };

    let score = Math.random() * CONFIG_PROGRESSION.amplitudeAleaScorePlacement;

    const pointsAutresCouleurs: CoordonneesGrille[] = [];
    let aProximiteMaisonAutreCouleur = false;

    if (couleurCible !== undefined) {
      for (const maison of this.maisons) {
        if (maison.couleur === couleurCible) {
          continue;
        }
        pointsAutresCouleurs.push({ x: maison.x, y: maison.y });
        const dist = Math.hypot(
          maison.x - centreUsine.x,
          maison.y - centreUsine.y,
        );
        if (
          dist >= CONFIG_PROGRESSION.rayonMinProximiteAutreCouleur &&
          dist <= CONFIG_PROGRESSION.rayonMaxProximiteAutreCouleur
        ) {
          aProximiteMaisonAutreCouleur = true;
        }
      }

      for (const usine of this.usines) {
        if (usine.couleur === couleurCible) {
          continue;
        }
        pointsAutresCouleurs.push({
          x:
            usine.x +
            (LARGEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
          y:
            usine.y +
            (HAUTEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
        });
      }
    }

    if (aProximiteMaisonAutreCouleur) {
      score += CONFIG_PROGRESSION.bonusProximiteMaisonAutreCouleur;
    }

    if (
      pointsAutresCouleurs.length > 0 &&
      this.grille.contientRouteDansCouronne(
        centreUsine.x,
        centreUsine.y,
        CONFIG_PROGRESSION.rayonMinProximiteAutreCouleur,
        CONFIG_PROGRESSION.rayonMaxProximiteAutreCouleur,
      )
    ) {
      score += CONFIG_PROGRESSION.bonusProximiteRouteAutreCouleur;
    }

    if (
      !this.doitImposerConnectiviteTerrestre() &&
      referenceObstacle !== null &&
      !this.grille.estAccessibleParRouteSimple(
        referenceObstacle,
        sortie,
        cellulesEmprise,
      )
    ) {
      score += CONFIG_PROGRESSION.bonusSeparationObstacleUsine;
    }

    if (couleurCible !== undefined) {
      const maisonsMemeCouleur = this.maisons.filter(
        (maison) => maison.couleur === couleurCible,
      );
      if (maisonsMemeCouleur.length > 0) {
        let sommeX = 0;
        let sommeY = 0;
        let distMinMemeCouleur = Number.POSITIVE_INFINITY;
        for (const maison of maisonsMemeCouleur) {
          sommeX += maison.x;
          sommeY += maison.y;
          const dist = Math.hypot(
            maison.x - centreUsine.x,
            maison.y - centreUsine.y,
          );
          if (dist < distMinMemeCouleur) {
            distMinMemeCouleur = dist;
          }
        }

        const distanceBornee = Math.min(
          distMinMemeCouleur,
          CONFIG_PROGRESSION.plafondDistanceScoreUsine,
        );
        score +=
          distanceBornee * CONFIG_PROGRESSION.poidsEloignementMemeCouleur;

        const barycentre: CoordonneesGrille = {
          x: sommeX / maisonsMemeCouleur.length,
          y: sommeY / maisonsMemeCouleur.length,
        };
        for (const pointAutre of pointsAutresCouleurs) {
          if (
            this.grille.segmentPassePresPoint(
              barycentre,
              centreUsine,
              pointAutre,
              CONFIG_PROGRESSION.rayonMaxProximiteAutreCouleur,
            )
          ) {
            score += CONFIG_PROGRESSION.bonusTraverseeTerritoireAutreCouleur;
            break;
          }
        }
      }
    }

    return score;
  }

  private respecteDistanceUsineQuartierCouleur(
    x: number,
    y: number,
    couleurCible: CouleurReseau,
  ): boolean {
    const centreUsineX =
      x + (LARGEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase;
    const centreUsineY =
      y + (HAUTEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase;

    for (const maison of this.maisons) {
      if (maison.couleur !== couleurCible) {
        continue;
      }
      const dist = Math.hypot(
        maison.x - centreUsineX,
        maison.y - centreUsineY,
      );
      if (dist < CONFIG_PROGRESSION.distanceMinUsineMemeCouleur) {
        return false;
      }
    }
    return true;
  }

  private estEmplacementMaisonValide(
    x: number,
    y: number,
    couleurCible: CouleurReseau,
  ): boolean {
    const marge = CONFIG_PROGRESSION.margeBordGrilleSpawn;
    if (
      x < marge ||
      x > TAILLE_GRILLE - 1 - marge ||
      y < marge ||
      y > TAILLE_GRILLE - 1 - marge
    ) {
      return false;
    }
    if (
      !this.grille.estDansZoneJouable(x, y) ||
      this.grille.obtenirCase(x, y) !== CASE_VIDE
    ) {
      return false;
    }
    const sortie = this.grille.trouverSortieLibreAdjacente(x, y);
    if (sortie === null) {
      return false;
    }
    if (!this.respecteDistanceMaisonUsines(x, y)) {
      return false;
    }
    return this.estSortieConnecteeAuReseauTerrestre(sortie, couleurCible, [
      { x, y },
    ]);
  }

  private trouverEmplacementMaisonEnQuartier(
    maisonsMemeCouleur: readonly Maison[],
    couleurCible: CouleurReseau,
  ): CoordonneesGrille | null {
    const references: CoordonneesGrille[] = maisonsMemeCouleur.map((maison) => ({
      x: maison.x,
      y: maison.y,
    }));
    const candidats = this.grille.listerCandidatsQuartierCompacts(
      references,
      CONFIG_PROGRESSION.rayonMinQuartierMaison,
      CONFIG_PROGRESSION.rayonMaxQuartierMaison,
      CONFIG_PROGRESSION.margeBordGrilleSpawn,
    );

    for (const candidat of candidats) {
      if (this.estEmplacementMaisonValide(candidat.x, candidat.y, couleurCible)) {
        return candidat;
      }
    }
    return null;
  }

  private regrouperMaisonsEnQuartiers(
    maisonsCouleur: readonly Maison[],
  ): Maison[][] {
    const quartiers: Maison[][] = [];
    const visites = new Set<number>();

    for (let i = 0; i < maisonsCouleur.length; i += 1) {
      if (visites.has(i)) {
        continue;
      }
      const groupe: Maison[] = [];
      const file: number[] = [i];
      visites.add(i);

      while (file.length > 0) {
        const courantIdx = file.shift();
        if (courantIdx === undefined) {
          continue;
        }
        const courante = maisonsCouleur[courantIdx];
        groupe.push(courante);

        for (let j = 0; j < maisonsCouleur.length; j += 1) {
          if (visites.has(j)) {
            continue;
          }
          const autre = maisonsCouleur[j];
          const dist = Math.hypot(courante.x - autre.x, courante.y - autre.y);
          if (dist <= CONFIG_PROGRESSION.rayonDetectionIlotQuartier) {
            visites.add(j);
            file.push(j);
          }
        }
      }

      quartiers.push(groupe);
    }

    return quartiers;
  }

  private calculerScoreQuartierDistant(
    candidat: CoordonneesGrille,
    maisonsMemeCouleur: readonly Maison[],
    couleurCible: CouleurReseau,
  ): number {
    let score = Math.random() * CONFIG_PROGRESSION.amplitudeAleaScorePlacement;

    let sommeX = 0;
    let sommeY = 0;
    for (const maison of maisonsMemeCouleur) {
      sommeX += maison.x;
      sommeY += maison.y;
    }
    const barycentreX = sommeX / maisonsMemeCouleur.length;
    const barycentreY = sommeY / maisonsMemeCouleur.length;

    const vecPremierQuartierX = barycentreX - this.centreQuartier.x;
    const vecPremierQuartierY = barycentreY - this.centreQuartier.y;
    const vecCandidatX = candidat.x - this.centreQuartier.x;
    const vecCandidatY = candidat.y - this.centreQuartier.y;
    if (
      vecPremierQuartierX * vecCandidatX + vecPremierQuartierY * vecCandidatY <
      0
    ) {
      score += CONFIG_PROGRESSION.bonusQuartierDistantSecteurOppose;
    }

    let usineCible = this.usinePrioritaireParCouleur.get(couleurCible);
    if (usineCible === undefined) {
      for (const usine of this.usines) {
        if (usine.couleur === couleurCible) {
          usineCible = usine;
          break;
        }
      }
    }

    if (usineCible !== undefined) {
      const centreUsineCible: CoordonneesGrille = {
        x:
          usineCible.x +
          (LARGEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
        y:
          usineCible.y +
          (HAUTEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
      };
      let traverseAutreTerritoire = false;
      for (const usine of this.usines) {
        if (usine.couleur === couleurCible) {
          continue;
        }
        const centreAutreUsine: CoordonneesGrille = {
          x:
            usine.x + (LARGEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
          y:
            usine.y +
            (HAUTEUR_USINE_CASES - 1) / CONFIG_RENDU.diviseurDemiCase,
        };
        if (
          this.grille.segmentPassePresPoint(
            candidat,
            centreUsineCible,
            centreAutreUsine,
            CONFIG_PROGRESSION.rayonMaxProximiteAutreCouleur,
          )
        ) {
          traverseAutreTerritoire = true;
          break;
        }
      }
      if (!traverseAutreTerritoire) {
        for (const maison of this.maisons) {
          if (maison.couleur === couleurCible) {
            continue;
          }
          if (
            this.grille.segmentPassePresPoint(
              candidat,
              centreUsineCible,
              { x: maison.x, y: maison.y },
              CONFIG_PROGRESSION.rayonMaxProximiteAutreCouleur,
            )
          ) {
            traverseAutreTerritoire = true;
            break;
          }
        }
      }
      if (traverseAutreTerritoire) {
        score += CONFIG_PROGRESSION.bonusQuartierDistantDerriereAutreUsine;
      }
    }

    if (!this.doitImposerConnectiviteTerrestre()) {
      let reference = maisonsMemeCouleur[0].caseSortie;
      if (usineCible !== undefined) {
        reference = usineCible.caseSortie;
      }
      const sortieCandidat = this.grille.trouverSortieLibreAdjacente(
        candidat.x,
        candidat.y,
      );
      if (
        sortieCandidat !== null &&
        !this.grille.estAccessibleParRouteSimple(reference, sortieCandidat, [
          candidat,
        ])
      ) {
        score += CONFIG_PROGRESSION.bonusQuartierDistantOutreObstacle;
      }
    }

    return score;
  }

  private trouverEmplacementNouveauQuartierDistant(
    maisonsMemeCouleur: readonly Maison[],
    couleurCible: CouleurReseau,
  ): CoordonneesGrille | null {
    const marge = CONFIG_PROGRESSION.margeBordGrilleSpawn;
    let rayon = Math.round(this.rayonExpansionActuel);

    while (rayon <= CONFIG_PROGRESSION.rayonSpawnMaxCases) {
      const minX = Math.max(marge, this.centreQuartier.x - rayon);
      const maxX = Math.min(
        TAILLE_GRILLE - 1 - marge,
        this.centreQuartier.x + rayon,
      );
      const minY = Math.max(marge, this.centreQuartier.y - rayon);
      const maxY = Math.min(
        TAILLE_GRILLE - 1 - marge,
        this.centreQuartier.y + rayon,
      );

      if (maxX >= minX && maxY >= minY) {
        const candidatsVus = new Set<string>();
        let meilleurCandidat: CoordonneesGrille | null = null;
        let meilleurScore = Number.NEGATIVE_INFINITY;

        for (
          let tentative = 0;
          tentative < CONFIG_PROGRESSION.nbMaxTentativesPlacement;
          tentative += 1
        ) {
          if (
            candidatsVus.size >=
            CONFIG_PROGRESSION.nbCandidatsQuartierDistantAEvaluer
          ) {
            break;
          }

          const x = minX + Math.floor(Math.random() * (maxX - minX + 1));
          const y = minY + Math.floor(Math.random() * (maxY - minY + 1));
          const cle = `${x},${y}`;
          if (candidatsVus.has(cle)) {
            continue;
          }

          if (!this.estEmplacementMaisonValide(x, y, couleurCible)) {
            continue;
          }

          let respecteDistance = true;
          for (const maison of maisonsMemeCouleur) {
            const dist = Math.hypot(x - maison.x, y - maison.y);
            if (dist < CONFIG_PROGRESSION.distanceMinSecondQuartierCases) {
              respecteDistance = false;
              break;
            }
          }
          if (!respecteDistance) {
            continue;
          }

          candidatsVus.add(cle);
          const score = this.calculerScoreQuartierDistant(
            { x, y },
            maisonsMemeCouleur,
            couleurCible,
          );
          if (meilleurCandidat === null || score > meilleurScore) {
            meilleurScore = score;
            meilleurCandidat = { x, y };
          }
        }

        if (meilleurCandidat !== null) {
          return meilleurCandidat;
        }
      }

      rayon += 1;
    }

    return null;
  }

  private trouverEmplacementMaisonValide(
    couleurCible: CouleurReseau,
  ): CoordonneesGrille | null {
    const maisonsMemeCouleur = this.maisons.filter(
      (maison) => maison.couleur === couleurCible,
    );
    if (maisonsMemeCouleur.length > 0) {
      const quartiers = this.regrouperMaisonsEnQuartiers(maisonsMemeCouleur);

      if (
        maisonsMemeCouleur.length >=
          CONFIG_PROGRESSION.seuilMaisonsPremierQuartier &&
        quartiers.length === 1
      ) {
        if (
          Math.random() < CONFIG_PROGRESSION.probabiliteNouveauQuartierDistant
        ) {
          const posDistant = this.trouverEmplacementNouveauQuartierDistant(
            maisonsMemeCouleur,
            couleurCible,
          );
          if (posDistant !== null) {
            return posDistant;
          }
        } else {
          const posQuartier = this.trouverEmplacementMaisonEnQuartier(
            maisonsMemeCouleur,
            couleurCible,
          );
          if (posQuartier !== null) {
            return posQuartier;
          }
        }
      } else {
        let groupeReference: readonly Maison[] = maisonsMemeCouleur;
        if (quartiers.length > 1) {
          let plusPetitQuartier = quartiers[0];
          for (let i = 1; i < quartiers.length; i += 1) {
            if (quartiers[i].length < plusPetitQuartier.length) {
              plusPetitQuartier = quartiers[i];
            }
          }
          groupeReference = plusPetitQuartier;
        }

        if (Math.random() < CONFIG_PROGRESSION.probabiliteQuartierMaison) {
          const posQuartier = this.trouverEmplacementMaisonEnQuartier(
            groupeReference,
            couleurCible,
          );
          if (posQuartier !== null) {
            return posQuartier;
          }
        }
      }
    }

    const marge = CONFIG_PROGRESSION.margeBordGrilleSpawn;
    let rayon = Math.round(this.rayonExpansionActuel);

    while (rayon <= CONFIG_PROGRESSION.rayonSpawnMaxCases) {
      const minX = Math.max(marge, this.centreQuartier.x - rayon);
      const maxX = Math.min(
        TAILLE_GRILLE - 1 - marge,
        this.centreQuartier.x + rayon,
      );
      const minY = Math.max(marge, this.centreQuartier.y - rayon);
      const maxY = Math.min(
        TAILLE_GRILLE - 1 - marge,
        this.centreQuartier.y + rayon,
      );

      if (maxX >= minX && maxY >= minY) {
        for (
          let tentative = 0;
          tentative < CONFIG_PROGRESSION.nbMaxTentativesPlacement;
          tentative += 1
        ) {
          const x = minX + Math.floor(Math.random() * (maxX - minX + 1));
          const y = minY + Math.floor(Math.random() * (maxY - minY + 1));

          if (this.estEmplacementMaisonValide(x, y, couleurCible)) {
            return { x, y };
          }
        }
      }

      rayon += 1;
    }
    return null;
  }

  private respecteDistanceEntreUsines(x: number, y: number): boolean {
    for (const usine of this.usines) {
      const dist = Math.hypot(usine.x - x, usine.y - y);
      if (dist < CONFIG_PROGRESSION.distanceMinEntreUsinesCases) {
        return false;
      }
    }
    return true;
  }

  private respecteDistanceMaisonUsines(x: number, y: number): boolean {
    for (const usine of this.usines) {
      if (usine.occupeCase(x, y)) {
        return false;
      }
      const dist = Math.hypot(usine.x - x, usine.y - y);
      if (dist < CONFIG_PROGRESSION.distanceMinMaisonUsineCases) {
        return false;
      }
    }
    return true;
  }

  private obtenirProchaineCouleurReseau(): CouleurReseau {
    const actives = this.obtenirCouleursActives();
    for (const couleur of ORDRE_COULEURS_RESEAU) {
      if (!actives.has(couleur)) {
        return couleur;
      }
    }

    let minUsines = Number.POSITIVE_INFINITY;
    let couleurChoisie =
      ORDRE_COULEURS_RESEAU[
        this.indiceCouleurSuivante % ORDRE_COULEURS_RESEAU.length
      ];

    for (let offset = 0; offset < ORDRE_COULEURS_RESEAU.length; offset += 1) {
      const couleur =
        ORDRE_COULEURS_RESEAU[
          (this.indiceCouleurSuivante + offset) % ORDRE_COULEURS_RESEAU.length
        ];
      const nbUsines = this.compterUsinesParCouleur(couleur);
      if (nbUsines < minUsines) {
        minUsines = nbUsines;
        couleurChoisie = couleur;
      }
    }

    this.indiceCouleurSuivante += 1;
    return couleurChoisie;
  }

  private trouverOffreParType(
    catalogue: OffreHebdomadaire[],
    typeBonus: TypeBonusHebdomadaire,
  ): OffreHebdomadaire | null {
    for (let i = 0; i < catalogue.length; i += 1) {
      if (catalogue[i].typeBonus === typeBonus) {
        const offre = catalogue[i];
        catalogue.splice(i, 1);
        return offre;
      }
    }
    return null;
  }

  private autoroutesSontDebloquees(): boolean {
    const nbBatiments = this.maisons.length + this.usines.length;
    const encoreEnPhaseInitiale =
      this.numeroSemaine < this.obtenirSeuilSemaineAutorouteCarte() &&
      nbBatiments < CONFIG_PROGRESSION.seuilBatimentsAutoroute;

    if (encoreEnPhaseInitiale) {
      return false;
    }

    if (this.rayonExpansionActuel >= CONFIG_PROGRESSION.seuilDistanceAutoroute) {
      return true;
    }

    for (const usine of this.usines) {
      for (const maison of this.maisons) {
        if (maison.couleur === usine.couleur) {
          const dist = Math.hypot(maison.x - usine.x, maison.y - usine.y);
          if (dist >= CONFIG_PROGRESSION.seuilDistanceAutoroute) {
            return true;
          }
        }
      }
    }

    return false;
  }

  private filtrerCatalogueOffresHebdomadaires(
    carteContientEau: boolean,
    carteContientMontagnes: boolean,
    autorouteDebloquee: boolean,
  ): OffreHebdomadaire[] {
    const catalogueFiltre: OffreHebdomadaire[] = [];
    for (const offre of CONFIG_TEMPS_ET_RECOMPENSES.offresHebdomadaires) {
      if (offre.typeBonus === 'PONT' && !carteContientEau) {
        continue;
      }
      if (offre.typeBonus === 'TUNNEL' && !carteContientMontagnes) {
        continue;
      }
      if (offre.typeBonus === 'AUTOROUTE' && !autorouteDebloquee) {
        continue;
      }
      catalogueFiltre.push(offre);
    }
    return catalogueFiltre;
  }

  private declencherChoixHebdomadaire(): void {
    this.choixHebdomadaireActif = true;

    const carteContientEau = this.grille.contientEau();
    const carteContientMontagnes = this.grille.contientMontagnes();
    const autorouteDebloquee = this.autoroutesSontDebloquees();

    const catalogue = this.filtrerCatalogueOffresHebdomadaires(
      carteContientEau,
      carteContientMontagnes,
      autorouteDebloquee,
    );
    const choisies: OffreHebdomadaire[] = [];

    let referenceTerrestre: CoordonneesGrille | null = null;
    if (this.usines.length > 0) {
      referenceTerrestre = this.usines[0].caseSortie;
    }

    const analyse = this.grille.analyserProchaineZoneExpansion(
      this.centreQuartier,
      this.rayonExpansionActuel,
      referenceTerrestre,
    );

    if (carteContientEau && analyse.besoinPont) {
      const offrePont = this.trouverOffreParType(catalogue, 'PONT');
      if (offrePont !== null) {
        choisies.push(offrePont);
      }
    } else if (carteContientMontagnes && analyse.besoinTunnel) {
      const offreTunnel = this.trouverOffreParType(catalogue, 'TUNNEL');
      if (offreTunnel !== null) {
        choisies.push(offreTunnel);
      }
    }

    const typesPrioritairesTrafic = [
      ...CONFIG_TEMPS_ET_RECOMPENSES.bonusPrioritairesTrafic,
    ];
    if (
      Math.random() <
        CONFIG_TEMPS_ET_RECOMPENSES.probabiliteInversionOrdrePrioritaire &&
      typesPrioritairesTrafic.length >=
        CONFIG_TEMPS_ET_RECOMPENSES.nbOffresParLundi
    ) {
      const premier = typesPrioritairesTrafic[0];
      typesPrioritairesTrafic[0] = typesPrioritairesTrafic[1];
      typesPrioritairesTrafic[1] = premier;
    }

    if (!autorouteDebloquee) {
      for (const typeTrafic of typesPrioritairesTrafic) {
        if (choisies.length >= CONFIG_TEMPS_ET_RECOMPENSES.nbOffresParLundi) {
          break;
        }
        const offreTrafic = this.trouverOffreParType(catalogue, typeTrafic);
        if (offreTrafic !== null) {
          choisies.push(offreTrafic);
        }
      }
    } else {
      if (choisies.length === 0 && typesPrioritairesTrafic.length > 0) {
        const offreTrafic = this.trouverOffreParType(
          catalogue,
          typesPrioritairesTrafic[0],
        );
        if (offreTrafic !== null) {
          choisies.push(offreTrafic);
        }
      }

      if (choisies.length < CONFIG_TEMPS_ET_RECOMPENSES.nbOffresParLundi) {
        const offreAutoroute = this.trouverOffreParType(catalogue, 'AUTOROUTE');
        if (offreAutoroute !== null) {
          choisies.push(offreAutoroute);
        }
      }
    }

    while (
      choisies.length < CONFIG_TEMPS_ET_RECOMPENSES.nbOffresParLundi &&
      catalogue.length > 0
    ) {
      const idx = Math.floor(Math.random() * catalogue.length);
      choisies.push(catalogue[idx]);
      catalogue.splice(idx, 1);
    }

    this.offresCourantes = choisies;
    this.callbacks.surChoixHebdomadaire(this.offresCourantes);
  }

  private declencherGameOver(usineSaturee: Usine): void {
    this.estGameOver = true;
    this.usineSatureeDefaite = usineSaturee;
    this.joursTenusDefaite = this.joursTotauxEcoules + 1;
    this.trajetsEffectuesDefaite = this.scoreActuel;
    const resultatFin = this.scoreManager.enregistrerFinDePartie(
      this.carteId,
      this.scoreActuel,
      this.joursTenusDefaite,
      this.modeJeu,
    );
    const meilleurScore = this.scoreManager.obtenirMeilleurScore(
      this.carteId,
      this.modeJeu,
    );
    this.callbacks.surGameOver({
      usineSatureeDefaite: usineSaturee,
      joursTenus: this.joursTenusDefaite,
      trajetsEffectues: this.trajetsEffectuesDefaite,
      meilleurScore,
      nouveauRecord: resultatFin.nouveauRecord,
      villesDebloquees: resultatFin.villesDebloquees,
    });
  }

  private trouverVoitureEtCheminPourUsine(
    usine: Usine,
    uniquementLiees: boolean,
  ): { voiture: Voiture; chemin: CoordonneesGrille[] } | null {
    let meilleur: {
      voiture: Voiture;
      chemin: CoordonneesGrille[];
      cout: number;
    } | null = null;

    for (const maison of this.maisons) {
      if (maison.couleur !== usine.couleur) {
        continue;
      }
      if (uniquementLiees && maison.idUsineLiee !== usine.ordreApparition) {
        continue;
      }
      const candidate = maison.obtenirVoitureDisponible();
      if (candidate === null) {
        continue;
      }
      const resultatChemin = trouverCheminAvecCout(
        this.grille,
        { x: maison.x, y: maison.y },
        {
          x: usine.caseAncrageSortie.x,
          y: usine.caseAncrageSortie.y,
        },
      );
      if (resultatChemin === null) {
        continue;
      }
      if (meilleur === null || resultatChemin.cout < meilleur.cout) {
        meilleur = {
          voiture: candidate,
          chemin: resultatChemin.chemin,
          cout: resultatChemin.cout,
        };
      }
    }

    if (meilleur === null) {
      return null;
    }
    return { voiture: meilleur.voiture, chemin: meilleur.chemin };
  }

  private assignerTrajetsDisponibles(): void {
    for (const usine of this.usines) {
      while (usine.aDemandeNonAssignee()) {
        let resultat = this.trouverVoitureEtCheminPourUsine(usine, true);
        if (resultat === null) {
          resultat = this.trouverVoitureEtCheminPourUsine(usine, false);
        }
        if (resultat === null) {
          break;
        }

        usine.assignerDemande();
        resultat.voiture.assignerTrajetVersUsine(
          usine,
          resultat.chemin,
          this.grille,
        );
      }
    }
  }
}
