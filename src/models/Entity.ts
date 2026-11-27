import {
  CONFIG_ENTITES,
  CONFIG_INFRASTRUCTURES,
  CONFIG_PARKING_USINE,
  CouleurReseau,
  HAUTEUR_USINE_CASES,
  LARGEUR_DOUBLE_USINE_CASES,
  LARGEUR_USINE_CASES,
  NOMBRE_PLACES_PARKING_DOUBLE_USINE,
  NOMBRE_PLACES_PARKING_USINE,
} from '../config';
import { AxeFeu, CoordonneesGrille, Grille } from './Grid';
import { trouverChemin } from './Pathfinding';

export type EtatVoiture =
  | 'A_LA_MAISON'
  | 'REPOS_MAISON'
  | 'ALLER_USINE'
  | 'ATTENTE_PARKING'
  | 'MANOEUVRE_ENTREE_PARKING'
  | 'A_L_USINE'
  | 'MANOEUVRE_SORTIE_PARKING'
  | 'RETOUR_MAISON';

/**
 * Représente une Usine multi-cases (3x2 simple ou 4x2 double usine partagée)
 * générant des demandes périodiques et gérant ses places de parking.
 */
export class Usine {
  public readonly id: string;
  public readonly x: number;
  public readonly y: number;
  public largeurCases: number;
  public hauteurCases: number;
  public readonly couleur: CouleurReseau;
  public caseAncrageSortie: CoordonneesGrille;
  public caseSortie: CoordonneesGrille;
  public estSecondaireDouble: boolean;
  public usinePartenaire: Usine | null;
  private placesParking: Array<Voiture | null>;
  private demandesEnAttente: number;
  private demandesAssignees: number;
  private totalDemandesLivrees: number;
  private chronoDemande: number;

  constructor(
    id: string,
    x: number,
    y: number,
    couleur: CouleurReseau,
    caseSortie: CoordonneesGrille,
    caseAncrageSortie?: CoordonneesGrille,
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.largeurCases = LARGEUR_USINE_CASES;
    this.hauteurCases = HAUTEUR_USINE_CASES;
    this.couleur = couleur;
    this.caseSortie = caseSortie;
    if (caseAncrageSortie !== undefined) {
      this.caseAncrageSortie = caseAncrageSortie;
    } else {
      this.caseAncrageSortie = { x, y };
    }
    this.estSecondaireDouble = false;
    this.usinePartenaire = null;
    this.placesParking = [];
    for (let i = 0; i < NOMBRE_PLACES_PARKING_USINE; i += 1) {
      this.placesParking.push(null);
    }
    this.demandesEnAttente = 0;
    this.demandesAssignees = 0;
    this.totalDemandesLivrees = 0;
    this.chronoDemande =
      CONFIG_ENTITES.intervalleDemandeUsineSec -
      CONFIG_ENTITES.delaiPremiereDemandeSec;
  }

  public fusionnerEnDoubleUsine(partenaireSecondaire: Usine): void {
    this.usinePartenaire = partenaireSecondaire;
    this.largeurCases = LARGEUR_DOUBLE_USINE_CASES;

    partenaireSecondaire.usinePartenaire = this;
    partenaireSecondaire.estSecondaireDouble = true;
    partenaireSecondaire.largeurCases = LARGEUR_DOUBLE_USINE_CASES;
    partenaireSecondaire.caseAncrageSortie = this.caseAncrageSortie;
    partenaireSecondaire.caseSortie = this.caseSortie;

    while (this.placesParking.length < NOMBRE_PLACES_PARKING_DOUBLE_USINE) {
      this.placesParking.push(null);
    }
    partenaireSecondaire.placesParking = this.placesParking;
  }

  public obtenirOrigineComplexe(): CoordonneesGrille {
    if (this.estSecondaireDouble && this.usinePartenaire !== null) {
      return { x: this.usinePartenaire.x, y: this.usinePartenaire.y };
    }
    return { x: this.x, y: this.y };
  }

  public occupeCase(cx: number, cy: number): boolean {
    const origine = this.obtenirOrigineComplexe();
    if (cx < origine.x || cx >= origine.x + this.largeurCases) {
      return false;
    }
    if (cy < origine.y || cy >= origine.y + this.hauteurCases) {
      return false;
    }
    return true;
  }

  public obtenirDemandesEnAttente(): number {
    return this.demandesEnAttente;
  }

  public obtenirDemandesAssignees(): number {
    return this.demandesAssignees;
  }

  public obtenirTotalDemandesLivrees(): number {
    return this.totalDemandesLivrees;
  }

  public aPlaceParkingLibre(): boolean {
    for (const occupant of this.placesParking) {
      if (occupant === null) {
        return true;
      }
    }
    return false;
  }

  public reserverPlaceParking(voiture: Voiture): number | null {
    for (let i = 0; i < this.placesParking.length; i += 1) {
      if (this.placesParking[i] === null) {
        this.placesParking[i] = voiture;
        return i;
      }
    }
    return null;
  }

  public obtenirCoordonneesPlaceParking(indicePlace: number): CoordonneesGrille {
    const origine = this.obtenirOrigineComplexe();
    const estDouble = this.usinePartenaire !== null;
    let catalogue = CONFIG_PARKING_USINE.placesSimpleDepuisOrigineCases;
    if (estDouble) {
      catalogue = CONFIG_PARKING_USINE.placesDoubleDepuisOrigineCases;
    }

    const decalage = catalogue[indicePlace];
    if (decalage === undefined) {
      return origine;
    }
    return {
      x: origine.x + decalage.decalageX,
      y: origine.y + decalage.decalageY,
    };
  }

  public libererPlaceParking(voiture: Voiture): void {
    for (let i = 0; i < this.placesParking.length; i += 1) {
      if (this.placesParking[i] === voiture) {
        this.placesParking[i] = null;
      }
    }
  }

  public mettreAJour(dtSecondes: number): void {
    if (this.demandesEnAttente >= CONFIG_ENTITES.maxDemandesParUsine) {
      return;
    }

    this.chronoDemande += dtSecondes;
    if (this.chronoDemande >= CONFIG_ENTITES.intervalleDemandeUsineSec) {
      this.chronoDemande -= CONFIG_ENTITES.intervalleDemandeUsineSec;
      this.demandesEnAttente += 1;
    }
  }

  public aDemandeNonAssignee(): boolean {
    return this.demandesEnAttente > this.demandesAssignees;
  }

  public assignerDemande(): boolean {
    if (!this.aDemandeNonAssignee()) {
      return false;
    }
    this.demandesAssignees += 1;
    return true;
  }

  public libererDemandeAssignee(): void {
    if (this.demandesAssignees > 0) {
      this.demandesAssignees -= 1;
    }
  }

  public livrerDemande(): void {
    if (this.demandesEnAttente > 0) {
      this.demandesEnAttente -= 1;
    }
    if (this.demandesAssignees > 0) {
      this.demandesAssignees -= 1;
    }
    this.totalDemandesLivrees += 1;
  }
}

/**
 * Représente une Voiture effectuant les trajets aller-retour, le stationnement en Usine
 * et une pause de repos obligatoire à la Maison avant de repartir.
 */
export class Voiture {
  public readonly id: string;
  public readonly couleur: CouleurReseau;
  public readonly maisonOrigine: Maison;
  public x: number;
  public y: number;
  public dirX: number;
  public dirY: number;
  private etat: EtatVoiture;
  private itineraire: CoordonneesGrille[];
  private indexEtape: number;
  private usineCible: Usine | null;
  private indicePlaceParking: number | null;
  private chronoArretUsine: number;
  private chronoReposMaison: number;

  constructor(id: string, couleur: CouleurReseau, maisonOrigine: Maison) {
    this.id = id;
    this.couleur = couleur;
    this.maisonOrigine = maisonOrigine;
    this.x = maisonOrigine.x;
    this.y = maisonOrigine.y;
    this.dirX = 1;
    this.dirY = 0;
    this.etat = 'A_LA_MAISON';
    this.itineraire = [];
    this.indexEtape = 0;
    this.usineCible = null;
    this.indicePlaceParking = null;
    this.chronoArretUsine = 0;
    this.chronoReposMaison = 0;
  }

  public obtenirEtat(): EtatVoiture {
    return this.etat;
  }

  public estDisponible(): boolean {
    return this.etat === 'A_LA_MAISON';
  }

  public estVisible(): boolean {
    if (this.etat === 'A_LA_MAISON' || this.etat === 'REPOS_MAISON') {
      return false;
    }
    return true;
  }

  public estSurVoieRoutiere(): boolean {
    if (this.etat === 'ALLER_USINE' || this.etat === 'RETOUR_MAISON') {
      return true;
    }
    return false;
  }

  public assignerTrajetVersUsine(
    usine: Usine,
    cheminAller: CoordonneesGrille[],
  ): void {
    this.usineCible = usine;
    this.indicePlaceParking = null;
    this.itineraire = cheminAller;
    if (cheminAller.length > 1) {
      this.indexEtape = 1;
    } else {
      this.indexEtape = 0;
    }
    this.x = this.maisonOrigine.x;
    this.y = this.maisonOrigine.y;
    this.etat = 'ALLER_USINE';
    this.chronoArretUsine = 0;
  }

  public mettreAJour(
    dtSecondes: number,
    toutesLesVoitures: readonly Voiture[],
    grille: Grille,
  ): void {
    if (this.etat === 'A_LA_MAISON') {
      return;
    }

    if (this.etat === 'REPOS_MAISON') {
      this.chronoReposMaison += dtSecondes;
      if (this.chronoReposMaison >= CONFIG_ENTITES.dureeReposMaisonSec) {
        this.chronoReposMaison = 0;
        this.etat = 'A_LA_MAISON';
      }
      return;
    }

    if (this.etat === 'ATTENTE_PARKING') {
      this.tenterEntreeParking();
      return;
    }

    if (this.etat === 'MANOEUVRE_ENTREE_PARKING') {
      this.mettreAJourManoeuvreEntree(dtSecondes);
      return;
    }

    if (this.etat === 'A_L_USINE') {
      this.chronoArretUsine += dtSecondes;
      if (this.chronoArretUsine >= CONFIG_ENTITES.dureeArretUsineSec) {
        if (this.usineCible !== null) {
          this.usineCible.libererPlaceParking(this);
        }
        this.indicePlaceParking = null;
        this.etat = 'MANOEUVRE_SORTIE_PARKING';
      }
      return;
    }

    if (this.etat === 'MANOEUVRE_SORTIE_PARKING') {
      this.mettreAJourManoeuvreSortie(dtSecondes, grille);
      return;
    }

    this.mettreAJourDeplacementRoute(dtSecondes, toutesLesVoitures, grille);
  }

  private mettreAJourDeplacementRoute(
    dtSecondes: number,
    toutesLesVoitures: readonly Voiture[],
    grille: Grille,
  ): void {
    if (this.indexEtape >= this.itineraire.length) {
      this.finaliserTrajetRoute();
      return;
    }

    const cible = this.itineraire[this.indexEtape];
    const vx = cible.x - this.x;
    const vy = cible.y - this.y;
    const distance = Math.hypot(vx, vy);

    if (distance <= CONFIG_ENTITES.seuilArriveeEtapeCases) {
      this.x = cible.x;
      this.y = cible.y;
      this.indexEtape += 1;

      if (this.etat === 'ALLER_USINE' && this.estArriveeASortieUsine()) {
        this.tenterEntreeParking();
        return;
      }

      if (this.indexEtape >= this.itineraire.length) {
        this.finaliserTrajetRoute();
      }
      return;
    }

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
    }

    if (this.doitSArreterAuFeu(grille, cible, distance)) {
      return;
    }

    const estSurAutoroute = this.estSegmentAutoroute(grille, cible);
    let facteurTrafic = 1;
    if (!estSurAutoroute && !grille.estRondPoint(cible.x, cible.y)) {
      facteurTrafic = this.calculerFacteurTrafic(toutesLesVoitures);
    }

    let vitesse = CONFIG_ENTITES.vitesseVoitureCasesParSec;
    if (estSurAutoroute) {
      vitesse *= CONFIG_INFRASTRUCTURES.multiplicateurVitesseAutoroute;
    }

    const deplacement = vitesse * facteurTrafic * dtSecondes;

    if (deplacement >= distance) {
      this.x = cible.x;
      this.y = cible.y;
    } else {
      this.x += this.dirX * deplacement;
      this.y += this.dirY * deplacement;
    }
  }

  private doitSArreterAuFeu(
    grille: Grille,
    cible: CoordonneesGrille,
    distance: number,
  ): boolean {
    const feu = grille.obtenirFeuCirculation(cible.x, cible.y);
    if (feu === null) {
      return false;
    }
    if (distance > CONFIG_INFRASTRUCTURES.distanceArretFeuCases) {
      return false;
    }
    let axeDeplacement: AxeFeu;
    if (Math.abs(this.dirX) >= Math.abs(this.dirY)) {
      axeDeplacement = 'HORIZONTAL';
    } else {
      axeDeplacement = 'VERTICAL';
    }
    return feu.axeVert !== axeDeplacement;
  }

  private estSegmentAutoroute(
    grille: Grille,
    cible: CoordonneesGrille,
  ): boolean {
    if (this.indexEtape <= 0) {
      return false;
    }
    const precedente = this.itineraire[this.indexEtape - 1];
    return grille.sontRelieesParAutoroute(
      precedente.x,
      precedente.y,
      cible.x,
      cible.y,
    );
  }

  private estArriveeASortieUsine(): boolean {
    if (this.usineCible === null) {
      return false;
    }
    const sortie = this.usineCible.caseSortie;
    return this.x === sortie.x && this.y === sortie.y;
  }

  private tenterEntreeParking(): void {
    if (this.usineCible === null) {
      return;
    }
    if (!this.usineCible.aPlaceParkingLibre()) {
      this.etat = 'ATTENTE_PARKING';
      return;
    }

    const indice = this.usineCible.reserverPlaceParking(this);
    if (indice === null) {
      this.etat = 'ATTENTE_PARKING';
      return;
    }

    this.indicePlaceParking = indice;
    this.etat = 'MANOEUVRE_ENTREE_PARKING';
  }

  private mettreAJourManoeuvreEntree(dtSecondes: number): void {
    if (this.usineCible === null || this.indicePlaceParking === null) {
      this.etat = 'A_L_USINE';
      this.chronoArretUsine = 0;
      return;
    }

    const cible = this.usineCible.obtenirCoordonneesPlaceParking(
      this.indicePlaceParking,
    );
    const vx = cible.x - this.x;
    const vy = cible.y - this.y;
    const distance = Math.hypot(vx, vy);

    if (distance <= CONFIG_ENTITES.seuilArriveeEtapeCases) {
      this.x = cible.x;
      this.y = cible.y;
      this.dirX = Math.cos(CONFIG_PARKING_USINE.angleOrientationRad);
      this.dirY = Math.sin(CONFIG_PARKING_USINE.angleOrientationRad);
      this.usineCible.livrerDemande();
      this.etat = 'A_L_USINE';
      this.chronoArretUsine = 0;
      return;
    }

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
    }

    const deplacement =
      CONFIG_PARKING_USINE.vitesseManoeuvreCasesParSec * dtSecondes;
    if (deplacement >= distance) {
      this.x = cible.x;
      this.y = cible.y;
    } else {
      this.x += this.dirX * deplacement;
      this.y += this.dirY * deplacement;
    }
  }

  private mettreAJourManoeuvreSortie(dtSecondes: number, grille: Grille): void {
    if (this.usineCible === null) {
      this.demarrerTrajetRetour(grille);
      return;
    }

    const sortie = this.usineCible.caseSortie;
    const vx = sortie.x - this.x;
    const vy = sortie.y - this.y;
    const distance = Math.hypot(vx, vy);

    if (distance <= CONFIG_ENTITES.seuilArriveeEtapeCases) {
      this.x = sortie.x;
      this.y = sortie.y;
      this.demarrerTrajetRetour(grille);
      return;
    }

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
    }

    const deplacement =
      CONFIG_PARKING_USINE.vitesseManoeuvreCasesParSec * dtSecondes;
    if (deplacement >= distance) {
      this.x = sortie.x;
      this.y = sortie.y;
    } else {
      this.x += this.dirX * deplacement;
      this.y += this.dirY * deplacement;
    }
  }

  private calculerFacteurTrafic(toutesLesVoitures: readonly Voiture[]): number {
    let facteur = 1;

    for (const autre of toutesLesVoitures) {
      if (autre === this) {
        continue;
      }
      if (!autre.estSurVoieRoutiere()) {
        continue;
      }

      const produitScalaire = this.dirX * autre.dirX + this.dirY * autre.dirY;
      if (produitScalaire <= CONFIG_ENTITES.seuilMemeSensProduitScalaire) {
        continue;
      }

      const dx = autre.x - this.x;
      const dy = autre.y - this.y;
      const projectionAvant = dx * this.dirX + dy * this.dirY;
      if (projectionAvant <= 0) {
        continue;
      }

      const ecartLateral = Math.abs(dx * -this.dirY + dy * this.dirX);
      if (ecartLateral > CONFIG_ENTITES.distanceArretTraficCases) {
        continue;
      }

      if (projectionAvant < CONFIG_ENTITES.distanceArretTraficCases) {
        return 0;
      }
      if (projectionAvant < CONFIG_ENTITES.distanceDetectionTraficCases) {
        facteur = Math.min(facteur, CONFIG_ENTITES.facteurRalentissementTrafic);
      }
    }

    return facteur;
  }

  private demarrerTrajetRetour(grille: Grille): void {
    let cheminRetour: CoordonneesGrille[] | null = null;
    if (this.usineCible !== null) {
      cheminRetour = trouverChemin(
        grille,
        {
          x: this.usineCible.caseSortie.x,
          y: this.usineCible.caseSortie.y,
        },
        { x: this.maisonOrigine.x, y: this.maisonOrigine.y },
      );
    }

    if (cheminRetour !== null && cheminRetour.length > 0) {
      this.itineraire = cheminRetour;
    } else {
      const inverse = [...this.itineraire].reverse();
      if (inverse.length > 1) {
        this.itineraire = inverse.slice(1);
      } else {
        this.itineraire = inverse;
      }
    }

    if (this.itineraire.length > 1) {
      this.indexEtape = 1;
    } else {
      this.indexEtape = 0;
    }
    this.etat = 'RETOUR_MAISON';
  }

  private finaliserTrajetRoute(): void {
    if (this.etat === 'ALLER_USINE') {
      this.tenterEntreeParking();
    } else if (this.etat === 'RETOUR_MAISON') {
      this.etat = 'REPOS_MAISON';
      this.chronoReposMaison = 0;
      this.itineraire = [];
      this.usineCible = null;
      this.indicePlaceParking = null;
      this.x = this.maisonOrigine.x;
      this.y = this.maisonOrigine.y;
    }
  }
}

/**
 * Représente une Maison possédant une couleur et une flotte limitée de Voitures.
 */
export class Maison {
  public readonly id: string;
  public readonly x: number;
  public readonly y: number;
  public readonly couleur: CouleurReseau;
  public caseSortie: CoordonneesGrille;
  public readonly voitures: Voiture[];

  constructor(
    id: string,
    x: number,
    y: number,
    couleur: CouleurReseau,
    caseSortie: CoordonneesGrille,
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.couleur = couleur;
    this.caseSortie = caseSortie;
    this.voitures = [];

    for (let i = 0; i < CONFIG_ENTITES.voituresParMaison; i += 1) {
      this.voitures.push(new Voiture(`${id}_v${i + 1}`, couleur, this));
    }
  }

  public obtenirVoitureDisponible(): Voiture | null {
    for (const voiture of this.voitures) {
      if (voiture.estDisponible()) {
        return voiture;
      }
    }
    return null;
  }
}
