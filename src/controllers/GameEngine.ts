import {
  CASE_MAISON,
  CASE_USINE,
  CASE_VIDE,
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

interface ExtensionDoubleReservee {
  readonly usinePrincipale: Usine;
  readonly origineExtX: number;
  readonly origineExtY: number;
  readonly largeurExt: number;
  readonly hauteurExt: number;
}

/**
 * Contrôleur principal de la boucle temporelle, de l'apparition procédurale
 * (usines 3x2 et doubles usines 4x2), du choix hebdomadaire du lundi et du Game Over.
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
  private extensionsDoublesEnAttente: ExtensionDoubleReservee[];
  private scoreActuel: number;
  private jourIndex: number;
  private joursTotauxEcoules: number;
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
    this.grille = new Grille(carteInitiale);
    this.maisons = [];
    this.usines = [];
    this.voitures = [];
    this.extensionsDoublesEnAttente = [];
    this.scoreActuel = 0;
    this.jourIndex = 0;
    this.joursTotauxEcoules = 0;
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
    this.extensionsDoublesEnAttente = [];
    this.scoreActuel = 0;
    this.jourIndex = 0;
    this.joursTotauxEcoules = 0;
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
    this.zoneTerrestrePrincipale = this.grille.obtenirZoneTerrestrePrincipale(
      CONFIG_PROGRESSION.rayonSpawnInitialCases,
    );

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
      this.joursTotauxEcoules += 1;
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
      let facteurAcceleration: number =
        CONFIG_PROGRESSION.facteurAccelerationSpawn;
      if (this.numeroSemaine <= CONFIG_PROGRESSION.seuilSemainesSansObstacle) {
        facteurAcceleration = CONFIG_PROGRESSION.facteurAccelerationSpawnDebut;
      }
      this.intervalleSpawnActuelSec = Math.max(
        CONFIG_PROGRESSION.intervalleSpawnMinSec,
        this.intervalleSpawnActuelSec * facteurAcceleration,
      );

      this.declencherApparitionProcedurale();

      if (this.peutDemarrerDezoomCamera()) {
        this.rayonExpansionActuel = Math.min(
          CONFIG_PROGRESSION.rayonSpawnMaxCases,
          this.rayonExpansionActuel + CONFIG_PROGRESSION.pasExpansionRayonCases,
        );
        this.callbacks.surChangementFacteurZoomExpansion(
          this.calculerFacteurZoomExpansion(),
        );
      }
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
      if (this.extensionsDoublesEnAttente.length > 0) {
        const extension = this.extensionsDoublesEnAttente.shift();
        if (extension !== undefined) {
          this.completerDoubleUsine(extension);
          this.callbacks.surMiseAJourReseau();
          return;
        }
      }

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

  private completerDoubleUsine(extension: ExtensionDoubleReservee): void {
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
      return;
    }

    this.compteurEntites += 1;
    const secondeUsine = new Usine(
      `usine_${this.compteurEntites}`,
      extension.origineExtX,
      extension.origineExtY,
      couleur,
      extension.usinePrincipale.caseSortie,
      extension.usinePrincipale.caseAncrageSortie,
    );

    extension.usinePrincipale.fusionnerEnDoubleUsine(secondeUsine);
    this.usines.push(secondeUsine);
    this.faireApparaitreMaisonPourCouleur(couleur);
  }

  private faireApparaitreUsineEtMaisonAssociee(couleur: CouleurReseau): void {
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
    );
    let estDoubleReservee = tenterDouble && posUsine !== null;

    if (posUsine === null && tenterDouble) {
      posUsine = this.trouverEmplacementUsineMultiCases(
        LARGEUR_USINE_CASES,
        HAUTEUR_USINE_CASES,
      );
      estDoubleReservee = false;
    }

    if (posUsine === null) {
      return;
    }

    const acces = this.grille.trouverSortiePerimetreRectangle(
      posUsine.x,
      posUsine.y,
      LARGEUR_USINE_CASES,
      HAUTEUR_USINE_CASES,
    );
    if (acces === null) {
      return;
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
      return;
    }

    const usine = new Usine(
      idUsine,
      posUsine.x,
      posUsine.y,
      couleur,
      acces.sortie,
      acces.ancrage,
    );
    this.usines.push(usine);

    if (estDoubleReservee) {
      const origineExtX = posUsine.x + LARGEUR_USINE_CASES;
      const origineExtY = posUsine.y;
      const largeurExt = LARGEUR_DOUBLE_USINE_CASES - LARGEUR_USINE_CASES;
      const hauteurExt = HAUTEUR_DOUBLE_USINE_CASES;

      this.grille.reserverZoneExtensionUsine(
        origineExtX,
        origineExtY,
        largeurExt,
        hauteurExt,
      );
      this.extensionsDoublesEnAttente.push({
        usinePrincipale: usine,
        origineExtX,
        origineExtY,
        largeurExt,
        hauteurExt,
      });
    }

    this.faireApparaitreMaisonPourCouleur(couleur);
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
    if (this.numeroSemaine <= CONFIG_PROGRESSION.seuilSemainesSansObstacle) {
      return true;
    }
    if (
      this.grille.obtenirStockPonts() === 0 &&
      this.grille.obtenirStockTunnels() === 0
    ) {
      return true;
    }
    return false;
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
      for (const usine of this.usines) {
        if (usine.couleur === couleurCible) {
          referenceSortie = usine.caseSortie;
          break;
        }
      }
    }

    return this.grille.estAccessibleParRouteSimple(
      referenceSortie,
      sortieCandidat,
      cellulesExclues,
    );
  }

  private faireApparaitreMaisonPourCouleur(couleur: CouleurReseau): boolean {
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

    const maison = new Maison(
      idMaison,
      posMaison.x,
      posMaison.y,
      couleur,
      sortieMaison,
    );
    this.maisons.push(maison);
    this.voitures.push(...maison.voitures);
    return true;
  }

  private trouverEmplacementUsineMultiCases(
    largeurCases: number,
    hauteurCases: number,
  ): CoordonneesGrille | null {
    const centre = Math.floor(TAILLE_GRILLE / CONFIG_RENDU.diviseurDemiCase);
    const rayon = Math.round(this.rayonExpansionActuel);
    const marge = CONFIG_PROGRESSION.margeBordGrilleSpawn;

    const minX = Math.max(marge, centre - rayon);
    const maxX = Math.min(
      TAILLE_GRILLE - largeurCases - marge,
      centre + rayon,
    );
    const minY = Math.max(marge, centre - rayon);
    const maxY = Math.min(
      TAILLE_GRILLE - hauteurCases - marge,
      centre + rayon,
    );

    if (maxX < minX || maxY < minY) {
      return null;
    }

    for (
      let tentative = 0;
      tentative < CONFIG_PROGRESSION.nbMaxTentativesPlacement;
      tentative += 1
    ) {
      const x = minX + Math.floor(Math.random() * (maxX - minX + 1));
      const y = minY + Math.floor(Math.random() * (maxY - minY + 1));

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

      return { x, y };
    }
    return null;
  }

  private trouverEmplacementMaisonValide(
    couleurCible: CouleurReseau,
  ): CoordonneesGrille | null {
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

      const sortie = this.grille.trouverSortieLibreAdjacente(x, y);
      if (sortie === null) {
        continue;
      }

      if (!this.respecteDistanceMaisonUsines(x, y)) {
        continue;
      }

      if (
        !this.estSortieConnecteeAuReseauTerrestre(sortie, couleurCible, [
          { x, y },
        ])
      ) {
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
            {
              x: usine.caseAncrageSortie.x,
              y: usine.caseAncrageSortie.y,
            },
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
