import {
  CASE_MAISON,
  CASE_USINE,
  CASE_VIDE,
  CONFIG_PROGRESSION,
  CONFIG_RENDU,
  CONFIG_TEMPS_ET_RECOMPENSES,
  CouleurReseau,
  IdentifiantCarte,
  IdentifiantTheme,
  ORDRE_COULEURS_RESEAU,
  OffreHebdomadaire,
  TAILLE_GRILLE,
} from '../config';
import { Maison, Usine, Voiture } from '../models/Entity';
import { CoordonneesGrille, Grille } from '../models/Grid';
import { trouverChemin } from '../models/Pathfinding';
import { ScoreManager } from '../models/ScoreManager';

export interface CallbacksGameEngine {
  readonly surMiseAJourReseau: () => void;
  readonly surChoixHebdomadaire: (offres: readonly OffreHebdomadaire[]) => void;
  readonly surGameOver: (
    scoreFinal: number,
    meilleurScore: number,
    nouveauRecord: boolean,
  ) => void;
  readonly surChangementFacteurZoomExpansion: (facteurZoom: number) => void;
}

/**
 * Contrôleur principal de la boucle temporelle, de l'apparition procédurale,
 * du choix hebdomadaire du lundi et de la détection du Game Over.
 */
export class GameEngine {
  private readonly scoreManager: ScoreManager;
  private readonly callbacks: CallbacksGameEngine;
  private grille: Grille;
  private carteId: IdentifiantCarte;
  private themeId: IdentifiantTheme;
  private maisons: Maison[];
  private usines: Usine[];
  private voitures: Voiture[];
  private scoreActuel: number;
  private jourIndex: number;
  private chronoJourSec: number;
  private numeroSemaine: number;
  private enCoursDePartie: boolean;
  private choixHebdomadaireActif: boolean;
  private estGameOver: boolean;
  private offresCourantes: OffreHebdomadaire[];
  private rayonExpansionActuel: number;
  private chronoSpawnSec: number;
  private intervalleSpawnActuelSec: number;
  private indiceCouleurSuivante: number;
  private compteurEntites: number;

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
    this.grille = new Grille(carteInitiale);
    this.maisons = [];
    this.usines = [];
    this.voitures = [];
    this.scoreActuel = 0;
    this.jourIndex = 0;
    this.chronoJourSec = 0;
    this.numeroSemaine = 1;
    this.enCoursDePartie = false;
    this.choixHebdomadaireActif = false;
    this.estGameOver = false;
    this.offresCourantes = [];
    this.rayonExpansionActuel = CONFIG_PROGRESSION.rayonSpawnInitialCases;
    this.chronoSpawnSec = 0;
    this.intervalleSpawnActuelSec = CONFIG_PROGRESSION.intervalleSpawnInitialSec;
    this.indiceCouleurSuivante = 0;
    this.compteurEntites = 0;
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

  public obtenirMaisons(): readonly Maison[] {
    return this.maisons;
  }

  public obtenirUsines(): readonly Usine[] {
    return this.usines;
  }

  public obtenirVoitures(): readonly Voiture[] {
    return this.voitures;
  }

  public obtenirScoreActuel(): number {
    return this.scoreActuel;
  }

  public obtenirJourAbrege(): string {
    return CONFIG_TEMPS_ET_RECOMPENSES.joursSemaine[this.jourIndex];
  }

  public obtenirProgressionJour(): number {
    return this.chronoJourSec / CONFIG_TEMPS_ET_RECOMPENSES.dureeJourneeSec;
  }

  public estEnCoursDePartie(): boolean {
    return this.enCoursDePartie;
  }

  public estChoixHebdomadaireActif(): boolean {
    return this.choixHebdomadaireActif;
  }

  public estEnGameOver(): boolean {
    return this.estGameOver;
  }

  public arreterPartie(): void {
    this.enCoursDePartie = false;
    this.choixHebdomadaireActif = false;
  }

  public demarrerNouvellePartie(
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
  ): void {
    this.carteId = carteId;
    this.themeId = themeId;
    this.grille = new Grille(carteId);
    this.maisons = [];
    this.usines = [];
    this.voitures = [];
    this.scoreActuel = 0;
    this.jourIndex = 0;
    this.chronoJourSec = 0;
    this.numeroSemaine = 1;
    this.enCoursDePartie = true;
    this.choixHebdomadaireActif = false;
    this.estGameOver = false;
    this.offresCourantes = [];
    this.rayonExpansionActuel = CONFIG_PROGRESSION.rayonSpawnInitialCases;
    this.chronoSpawnSec = 0;
    this.intervalleSpawnActuelSec = CONFIG_PROGRESSION.intervalleSpawnInitialSec;
    this.indiceCouleurSuivante = 0;
    this.compteurEntites = 0;

    const premiereCouleur = this.obtenirProchaineCouleurReseau();
    this.faireApparaitreUsineEtMaisonAssociee(premiereCouleur);
    this.faireApparaitreMaisonPourCouleur(premiereCouleur);

    this.callbacks.surChangementFacteurZoomExpansion(
      this.calculerFacteurZoomExpansion(),
    );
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

    this.chronoJourSec += dtSecondes;
    if (this.chronoJourSec >= CONFIG_TEMPS_ET_RECOMPENSES.dureeJourneeSec) {
      this.chronoJourSec -= CONFIG_TEMPS_ET_RECOMPENSES.dureeJourneeSec;
      this.jourIndex =
        (this.jourIndex + 1) % CONFIG_TEMPS_ET_RECOMPENSES.joursSemaine.length;

      if (this.jourIndex === 0) {
        this.numeroSemaine += 1;
        this.declencherChoixHebdomadaire();
        return;
      }
    }

    this.chronoSpawnSec += dtSecondes;
    if (this.chronoSpawnSec >= this.intervalleSpawnActuelSec) {
      this.chronoSpawnSec = 0;
      this.intervalleSpawnActuelSec = Math.max(
        CONFIG_PROGRESSION.intervalleSpawnMinSec,
        this.intervalleSpawnActuelSec *
          CONFIG_PROGRESSION.facteurAccelerationSpawn,
      );
      this.rayonExpansionActuel = Math.min(
        CONFIG_PROGRESSION.rayonSpawnMaxCases,
        this.rayonExpansionActuel + CONFIG_PROGRESSION.pasExpansionRayonCases,
      );
      this.callbacks.surChangementFacteurZoomExpansion(
        this.calculerFacteurZoomExpansion(),
      );
      this.declencherApparitionProcedurale();
    }

    this.grille.mettreAJourFeux(dtSecondes);

    let totalLivrees = 0;
    for (const usine of this.usines) {
      usine.mettreAJour(dtSecondes);
      totalLivrees += usine.obtenirTotalDemandesLivrees();
      if (
        usine.obtenirDemandesEnAttente() >=
        CONFIG_PROGRESSION.seuilCritiqueDemandesUsine
      ) {
        this.scoreActuel = totalLivrees;
        this.declencherGameOver();
        return;
      }
    }
    this.scoreActuel = totalLivrees;

    this.assignerTrajetsDisponibles();

    for (const voiture of this.voitures) {
      voiture.mettreAJour(dtSecondes, this.voitures, this.grille);
    }
  }

  private calculerFacteurZoomExpansion(): number {
    const plageRayon =
      CONFIG_PROGRESSION.rayonSpawnMaxCases -
      CONFIG_PROGRESSION.rayonSpawnInitialCases;
    let progression = 0;
    if (plageRayon > 0) {
      progression =
        (this.rayonExpansionActuel -
          CONFIG_PROGRESSION.rayonSpawnInitialCases) /
        plageRayon;
    }
    return (
      CONFIG_PROGRESSION.facteurZoomDebutPartie -
      progression *
        (CONFIG_PROGRESSION.facteurZoomDebutPartie -
          CONFIG_PROGRESSION.facteurZoomFinExpansion)
    );
  }

  private declencherApparitionProcedurale(): void {
    const peutCreerUsine =
      this.usines.length < CONFIG_PROGRESSION.nbMaxUsines &&
      Math.random() < CONFIG_PROGRESSION.probabiliteNouvelleUsine;

    if (peutCreerUsine) {
      const couleur = this.obtenirProchaineCouleurReseau();
      this.faireApparaitreUsineEtMaisonAssociee(couleur);
      this.callbacks.surMiseAJourReseau();
      return;
    }

    if (
      this.maisons.length < CONFIG_PROGRESSION.nbMaxMaisons &&
      this.usines.length > 0
    ) {
      const usineExistante =
        this.usines[Math.floor(Math.random() * this.usines.length)];
      if (this.faireApparaitreMaisonPourCouleur(usineExistante.couleur)) {
        this.callbacks.surMiseAJourReseau();
      }
    }
  }

  private faireApparaitreUsineEtMaisonAssociee(couleur: CouleurReseau): void {
    const posUsine = this.trouverEmplacementValide(true);
    if (posUsine === null) {
      return;
    }
    const sortieUsine = this.grille.trouverSortieLibreAdjacente(
      posUsine.x,
      posUsine.y,
    );
    if (sortieUsine === null) {
      return;
    }

    if (
      !this.grille.enregistrerBatiment(
        posUsine.x,
        posUsine.y,
        CASE_USINE,
        sortieUsine.x,
        sortieUsine.y,
      )
    ) {
      return;
    }

    this.compteurEntites += 1;
    const usine = new Usine(
      `usine_${this.compteurEntites}`,
      posUsine.x,
      posUsine.y,
      couleur,
      sortieUsine,
    );
    this.usines.push(usine);

    this.faireApparaitreMaisonPourCouleur(couleur);
  }

  private faireApparaitreMaisonPourCouleur(couleur: CouleurReseau): boolean {
    const posMaison = this.trouverEmplacementValide(false);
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

    if (
      !this.grille.enregistrerBatiment(
        posMaison.x,
        posMaison.y,
        CASE_MAISON,
        sortieMaison.x,
        sortieMaison.y,
      )
    ) {
      return false;
    }

    this.compteurEntites += 1;
    const maison = new Maison(
      `maison_${this.compteurEntites}`,
      posMaison.x,
      posMaison.y,
      couleur,
      sortieMaison,
    );
    this.maisons.push(maison);
    this.voitures.push(...maison.voitures);
    return true;
  }

  private trouverEmplacementValide(estUsine: boolean): CoordonneesGrille | null {
    const centre = Math.floor(TAILLE_GRILLE / CONFIG_RENDU.diviseurDemiCase);
    const rayon = Math.round(this.rayonExpansionActuel);
    const marge = CONFIG_PROGRESSION.margeBordGrilleSpawn;

    const minCoord = Math.max(marge, centre - rayon);
    const maxCoord = Math.min(TAILLE_GRILLE - 1 - marge, centre + rayon);

    for (
      let tentative = 0;
      tentative < CONFIG_PROGRESSION.nbMaxTentativesPlacement;
      tentative += 1
    ) {
      const x =
        minCoord + Math.floor(Math.random() * (maxCoord - minCoord + 1));
      const y =
        minCoord + Math.floor(Math.random() * (maxCoord - minCoord + 1));

      if (this.grille.obtenirCase(x, y) !== CASE_VIDE) {
        continue;
      }

      if (this.grille.trouverSortieLibreAdjacente(x, y) === null) {
        continue;
      }

      if (estUsine && !this.respecteDistanceEntreUsines(x, y)) {
        continue;
      }

      if (!estUsine && !this.respecteDistanceMaisonUsines(x, y)) {
        continue;
      }

      return { x, y };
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
      const dist = Math.hypot(usine.x - x, usine.y - y);
      if (dist < CONFIG_PROGRESSION.distanceMinMaisonUsineCases) {
        return false;
      }
    }
    return true;
  }

  private obtenirProchaineCouleurReseau(): CouleurReseau {
    const couleur =
      ORDRE_COULEURS_RESEAU[
        this.indiceCouleurSuivante % ORDRE_COULEURS_RESEAU.length
      ];
    this.indiceCouleurSuivante += 1;
    return couleur;
  }

  private declencherChoixHebdomadaire(): void {
    this.choixHebdomadaireActif = true;
    const catalogue = [...CONFIG_TEMPS_ET_RECOMPENSES.offresHebdomadaires];
    const choisies: OffreHebdomadaire[] = [];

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

  private declencherGameOver(): void {
    this.estGameOver = true;
    const nouveauRecord = this.scoreManager.enregistrerScore(
      this.carteId,
      this.scoreActuel,
    );
    const meilleurScore = this.scoreManager.obtenirMeilleurScore(this.carteId);
    this.callbacks.surGameOver(this.scoreActuel, meilleurScore, nouveauRecord);
  }

  private assignerTrajetsDisponibles(): void {
    for (const usine of this.usines) {
      while (usine.aDemandeNonAssignee()) {
        let voitureTrouvee: Voiture | null = null;
        let cheminTrouve: CoordonneesGrille[] | null = null;

        for (const maison of this.maisons) {
          if (maison.couleur !== usine.couleur) {
            continue;
          }
          const candidate = maison.obtenirVoitureDisponible();
          if (candidate === null) {
            continue;
          }
          const chemin = trouverChemin(
            this.grille,
            { x: maison.x, y: maison.y },
            { x: usine.x, y: usine.y },
          );
          if (chemin !== null) {
            voitureTrouvee = candidate;
            cheminTrouve = chemin;
            break;
          }
        }

        if (voitureTrouvee === null || cheminTrouve === null) {
          break;
        }

        usine.assignerDemande();
        voitureTrouvee.assignerTrajetVersUsine(usine, cheminTrouve);
      }
    }
  }
}
