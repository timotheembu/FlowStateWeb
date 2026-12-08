import {
  CONFIG_ALERTE_USINE,
  CONFIG_ENTITES,
  CONFIG_INFRASTRUCTURES,
  CONFIG_PARKING_USINE,
  CONFIG_PROGRESSION,
  CONFIG_RENDU,
  CouleurReseau,
  HAUTEUR_USINE_CASES,
  LARGEUR_DOUBLE_USINE_CASES,
  LARGEUR_USINE_CASES,
  NIVEAU_USINE_AGRANDIE,
  NIVEAU_USINE_INITIAL,
  NOMBRE_PLACES_PARKING_DOUBLE_USINE,
  NOMBRE_PLACES_PARKING_USINE,
} from '../config';
import {
  AxeFeu,
  CapteurVehiculeFeu,
  CoordonneesGrille,
  Grille,
  calculerPointControleBezierAutoroute,
  evaluerBezierQuadratiqueAutoroute,
} from './Grid';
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

interface PointItineraireVoiture {
  readonly x: number;
  readonly y: number;
  readonly caseGrille: CoordonneesGrille;
  readonly estSurAnneauRondPoint: boolean;
  readonly estDansVirage: boolean;
}

interface ContrainteDeplacement {
  readonly vitesseCible: number;
  readonly distanceArretStrict: number | null;
}

interface SegmentAutorouteActif {
  readonly indexEtapeCible: number;
  readonly depart: CoordonneesGrille;
  readonly controle: { readonly x: number; readonly y: number };
  readonly arrivee: CoordonneesGrille;
  readonly longueurApprocheeCases: number;
}

/**
 * Représente une Usine multi-cases (3x2 simple ou 4x2 double usine partagée)
 * générant des demandes périodiques et gérant ses places de parking.
 */
export class Usine {
  public readonly id: string;
  public readonly ordreApparition: number;
  public readonly x: number;
  public readonly y: number;
  public largeurCases: number;
  public hauteurCases: number;
  public readonly couleur: CouleurReseau;
  public caseAncrageSortie: CoordonneesGrille;
  public caseSortie: CoordonneesGrille;
  public estSecondaireDouble: boolean;
  public usinePartenaire: Usine | null;
  public niveau: number;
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
    ordreApparition = 0,
  ) {
    this.id = id;
    this.ordreApparition = ordreApparition;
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
    this.niveau = NIVEAU_USINE_INITIAL;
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
    let catalogue = CONFIG_PARKING_USINE.placesSimpleDepuisOrigineCases;
    if (this.usinePartenaire !== null) {
      catalogue = CONFIG_PARKING_USINE.placesDoubleDepuisOrigineCases;
    } else if (this.niveau >= NIVEAU_USINE_AGRANDIE) {
      catalogue = CONFIG_PARKING_USINE.placesSimpleNiveau2DepuisOrigineCases;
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

  public evoluerEnNiveau2(): boolean {
    if (this.niveau >= NIVEAU_USINE_AGRANDIE) {
      return false;
    }
    this.niveau = NIVEAU_USINE_AGRANDIE;
    if (this.usinePartenaire === null) {
      while (
        this.placesParking.length <
        CONFIG_PARKING_USINE.nombrePlacesSimpleNiveau2
      ) {
        this.placesParking.push(null);
      }
    }
    return true;
  }

  public obtenirQuotaMaisons(): number {
    if (this.niveau >= NIVEAU_USINE_AGRANDIE) {
      return (
        CONFIG_PROGRESSION.maxMaisonsParUsine +
        CONFIG_PROGRESSION.bonusQuotaMaisonsUsineNiv2
      );
    }
    return CONFIG_PROGRESSION.maxMaisonsParUsine;
  }

  public obtenirIntervalleDemandeSec(): number {
    if (this.niveau >= NIVEAU_USINE_AGRANDIE) {
      return (
        CONFIG_ENTITES.intervalleDemandeUsineSec /
        CONFIG_ENTITES.facteurCadenceUsineNiv2
      );
    }
    return CONFIG_ENTITES.intervalleDemandeUsineSec;
  }

  public obtenirSeuilAlerteSaturation(): number {
    if (this.niveau >= NIVEAU_USINE_AGRANDIE) {
      return CONFIG_ALERTE_USINE.seuilAlerteDemandesNiveau2;
    }
    return CONFIG_ALERTE_USINE.seuilAlerteDemandes;
  }

  public obtenirSeuilCritiqueSaturation(): number {
    if (this.niveau >= NIVEAU_USINE_AGRANDIE) {
      return CONFIG_ALERTE_USINE.seuilCritiqueDemandesNiveau2;
    }
    return CONFIG_ALERTE_USINE.seuilCritiqueDemandes;
  }

  public obtenirSeuilDefaite(): number {
    if (this.niveau >= NIVEAU_USINE_AGRANDIE) {
      return CONFIG_ENTITES.maxDemandesParUsineNiveau2;
    }
    return CONFIG_ENTITES.maxDemandesParUsine;
  }

  public mettreAJour(dtSecondes: number): void {
    const seuilDefaite = this.obtenirSeuilDefaite();
    if (this.demandesEnAttente >= seuilDefaite) {
      return;
    }

    const intervalleDemande = this.obtenirIntervalleDemandeSec();
    this.chronoDemande += dtSecondes;
    if (this.chronoDemande >= intervalleDemande) {
      this.chronoDemande -= intervalleDemande;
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
  public readonly indicePlaceGarage: number;
  public x: number;
  public y: number;
  public dirX: number;
  public dirY: number;
  public vitesseActuelle: number;
  public angleActuel: number;
  public surAutoroute: boolean;
  private progressionAutoroute: number;
  private segmentAutorouteActif: SegmentAutorouteActif | null;
  private etat: EtatVoiture;
  private itineraireBrut: CoordonneesGrille[];
  private itineraire: PointItineraireVoiture[];
  private indexEtape: number;
  private etapesManoeuvreParking: CoordonneesGrille[];
  private indexEtapeManoeuvre: number;
  private dernierePlaceStationnee: CoordonneesGrille | null;
  private usineCible: Usine | null;
  private indicePlaceParking: number | null;
  private chronoArretUsine: number;
  private chronoReposMaison: number;
  private estGareeNezDedans: boolean;
  private enSortieReculGarage: boolean;

  constructor(
    id: string,
    couleur: CouleurReseau,
    maisonOrigine: Maison,
    indicePlaceGarage = 0,
  ) {
    this.id = id;
    this.couleur = couleur;
    this.maisonOrigine = maisonOrigine;
    this.indicePlaceGarage = indicePlaceGarage;
    this.estGareeNezDedans = false;
    this.enSortieReculGarage = false;
    const placeGarage =
      maisonOrigine.obtenirPositionPlaceGarage(indicePlaceGarage);
    const angleSortie = maisonOrigine.obtenirAngleSortie();
    this.x = placeGarage.x;
    this.y = placeGarage.y;
    this.dirX = Math.cos(angleSortie);
    this.dirY = Math.sin(angleSortie);
    this.vitesseActuelle = 0;
    this.angleActuel = angleSortie;
    this.surAutoroute = false;
    this.progressionAutoroute = 0;
    this.segmentAutorouteActif = null;
    this.etat = 'A_LA_MAISON';
    this.itineraireBrut = [];
    this.itineraire = [];
    this.indexEtape = 0;
    this.etapesManoeuvreParking = [];
    this.indexEtapeManoeuvre = 0;
    this.dernierePlaceStationnee = null;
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

  public estAuGarage(): boolean {
    return this.etat === 'A_LA_MAISON' || this.etat === 'REPOS_MAISON';
  }

  public obtenirAngleAuGarage(): number {
    const angleSortie = this.maisonOrigine.obtenirAngleSortie();
    if (this.estGareeNezDedans) {
      return angleSortie + CONFIG_ENTITES.angleDemiTourRad;
    }
    return angleSortie;
  }

  public estEnCirculationRoutiere(): boolean {
    return (
      this.etat === 'ALLER_USINE' ||
      this.etat === 'RETOUR_MAISON' ||
      this.etat === 'ATTENTE_PARKING'
    );
  }

  public estVisible(): boolean {
    return true;
  }

  public obtenirFacteurDeportVoieDroite(): number {
    if (!this.estSurVoieRoutiere() || this.surAutoroute) {
      return 0;
    }

    if (this.etat === 'ALLER_USINE' && this.itineraire.length > 2) {
      const origineEstMaison =
        this.itineraire[0].caseGrille.x === this.maisonOrigine.x &&
        this.itineraire[0].caseGrille.y === this.maisonOrigine.y;
      if (origineEstMaison) {
        if (this.indexEtape <= 1) {
          return 0;
        }
        if (this.indexEtape === CONFIG_RENDU.diviseurDemiCase) {
          const p0 = this.itineraire[1];
          const p1 = this.itineraire[CONFIG_RENDU.diviseurDemiCase];
          const segX = p1.x - p0.x;
          const segY = p1.y - p0.y;
          const distSq = segX * segX + segY * segY;
          if (distSq <= CONFIG_ENTITES.seuilDistanceNulle) {
            return 1;
          }
          return Math.max(
            0,
            Math.min(
              1,
              ((this.x - p0.x) * segX + (this.y - p0.y) * segY) / distSq,
            ),
          );
        }
      }
    }

    if (
      this.etat === 'RETOUR_MAISON' &&
      this.itineraire.length >= 3
    ) {
      const dernierIdx = this.itineraire.length - 1;
      const finEstMaison =
        this.itineraire[dernierIdx].caseGrille.x === this.maisonOrigine.x &&
        this.itineraire[dernierIdx].caseGrille.y === this.maisonOrigine.y;
      if (finEstMaison) {
        if (this.indexEtape === dernierIdx) {
          return 0;
        }
        if (this.indexEtape === dernierIdx - 1) {
          const p0 = this.itineraire[dernierIdx - CONFIG_RENDU.diviseurDemiCase];
          const p1 = this.itineraire[dernierIdx - 1];
          const segX = p1.x - p0.x;
          const segY = p1.y - p0.y;
          const distSq = segX * segX + segY * segY;
          if (distSq <= CONFIG_ENTITES.seuilDistanceNulle) {
            return 0;
          }
          const t = Math.max(
            0,
            Math.min(
              1,
              ((this.x - p0.x) * segX + (this.y - p0.y) * segY) / distSq,
            ),
          );
          return 1 - t;
        }
      }
    }

    return 1;
  }

  public obtenirCasesOccupeesOuVisees(): CoordonneesGrille[] {
    if (!this.estVisible() || this.surAutoroute) {
      return [];
    }
    if (
      this.etat !== 'ALLER_USINE' &&
      this.etat !== 'RETOUR_MAISON' &&
      this.etat !== 'ATTENTE_PARKING'
    ) {
      return [];
    }

    const resultat: CoordonneesGrille[] = [];
    const vues = new Set<string>();
    const ajouter = (coord: CoordonneesGrille): void => {
      const cle = `${coord.x},${coord.y}`;
      if (!vues.has(cle)) {
        vues.add(cle);
        resultat.push(coord);
      }
    };

    ajouter({ x: Math.round(this.x), y: Math.round(this.y) });
    if (this.indexEtape >= 0 && this.indexEtape < this.itineraire.length) {
      ajouter(this.itineraire[this.indexEtape].caseGrille);
    }
    if (this.indexEtape > 0 && this.indexEtape - 1 < this.itineraire.length) {
      ajouter(this.itineraire[this.indexEtape - 1].caseGrille);
    }
    return resultat;
  }

  public estSurVoieRoutiere(): boolean {
    if (this.etat === 'ALLER_USINE' || this.etat === 'RETOUR_MAISON') {
      if (this.estSurAnneauRondPoint()) {
        return false;
      }
      return true;
    }
    return false;
  }

  public estSurAnneauRondPoint(): boolean {
    if (this.etat !== 'ALLER_USINE' && this.etat !== 'RETOUR_MAISON') {
      return false;
    }
    if (this.indexEtape >= 0 && this.indexEtape < this.itineraire.length) {
      return this.itineraire[this.indexEtape].estSurAnneauRondPoint;
    }
    return false;
  }

  public obtenirEtatCapteurFeu(): CapteurVehiculeFeu {
    return {
      x: this.x,
      y: this.y,
      dirX: this.dirX,
      dirY: this.dirY,
      estSurVoieRoutiere: this.estSurVoieRoutiere(),
    };
  }

  public assignerTrajetVersUsine(
    usine: Usine,
    cheminAller: CoordonneesGrille[],
    grille?: Grille,
  ): void {
    this.usineCible = usine;
    this.indicePlaceParking = null;
    this.dernierePlaceStationnee = null;
    this.itineraireBrut = cheminAller;
    this.itineraire = this.construireItineraireDetaille(cheminAller, grille);
    if (this.itineraire.length > 1) {
      this.indexEtape = 1;
    } else {
      this.indexEtape = 0;
    }
    const placeGarage = this.maisonOrigine.obtenirPositionPlaceGarage(
      this.indicePlaceGarage,
    );
    this.x = placeGarage.x;
    this.y = placeGarage.y;
    this.reinitialiserSegmentAutoroute();
    this.enSortieReculGarage = this.estGareeNezDedans;
    if (this.indexEtape < this.itineraire.length) {
      const premiereCible = this.itineraire[this.indexEtape];
      const dx = premiereCible.x - this.x;
      const dy = premiereCible.y - this.y;
      const norme = Math.hypot(dx, dy);
      if (norme > CONFIG_ENTITES.seuilDistanceNulle) {
        this.dirX = dx / norme;
        this.dirY = dy / norme;
      }
    }
    this.vitesseActuelle = 0;
    if (!this.estGareeNezDedans) {
      this.angleActuel = Math.atan2(this.dirY, this.dirX);
    }
    this.estGareeNezDedans = false;
    this.etat = 'ALLER_USINE';
    this.chronoArretUsine = 0;
  }

  private construireItineraireDetaille(
    cheminGrille: CoordonneesGrille[],
    grille?: Grille,
  ): PointItineraireVoiture[] {
    const points: PointItineraireVoiture[] = [];

    for (let i = 0; i < cheminGrille.length; i += 1) {
      const courante = cheminGrille[i];

      if (
        grille !== undefined &&
        i > 0 &&
        i < cheminGrille.length - 1 &&
        grille.estRondPoint(courante.x, courante.y)
      ) {
        const precedente = cheminGrille[i - 1];
        const suivante = cheminGrille[i + 1];

        const angleEntree = Math.atan2(
          precedente.y - courante.y,
          precedente.x - courante.x,
        );
        const angleSortie = Math.atan2(
          suivante.y - courante.y,
          suivante.x - courante.x,
        );

        let deltaAngle =
          (angleSortie - angleEntree) * CONFIG_ENTITES.sensCirculationRondPoint;
        while (deltaAngle <= CONFIG_ENTITES.angleMinArcRondPointRad) {
          deltaAngle += CONFIG_ENTITES.angleTourCompletRad;
        }
        while (deltaAngle > CONFIG_ENTITES.angleTourCompletRad) {
          deltaAngle -= CONFIG_ENTITES.angleTourCompletRad;
        }

        const nbPas = Math.max(
          CONFIG_ENTITES.nbPointsArcRondPointMin,
          Math.ceil(deltaAngle / CONFIG_ENTITES.pasAngulaireMaxArcRondPointRad),
        );
        const rayon = CONFIG_ENTITES.rayonTrajectoireRondPointCases;

        for (let p = 0; p <= nbPas; p += 1) {
          const fraction = p / nbPas;
          const angle =
            angleEntree +
            fraction * deltaAngle * CONFIG_ENTITES.sensCirculationRondPoint;
          points.push({
            x: courante.x + Math.cos(angle) * rayon,
            y: courante.y + Math.sin(angle) * rayon,
            caseGrille: courante,
            estSurAnneauRondPoint: true,
            estDansVirage: false,
          });
        }
      } else if (i > 0 && i < cheminGrille.length - 1) {
        const precedente = cheminGrille[i - 1];
        const suivante = cheminGrille[i + 1];

        const sautAutorouteAdj =
          (grille !== undefined &&
            (grille.sontRelieesParAutoroute(
              precedente.x,
              precedente.y,
              courante.x,
              courante.y,
            ) ||
              grille.sontRelieesParAutoroute(
                courante.x,
                courante.y,
                suivante.x,
                suivante.y,
              ))) ||
          Math.max(
            Math.abs(precedente.x - courante.x),
            Math.abs(precedente.y - courante.y),
          ) > 1 ||
          Math.max(
            Math.abs(suivante.x - courante.x),
            Math.abs(suivante.y - courante.y),
          ) > 1;

        const adjacentRondPoint =
          grille !== undefined &&
          (grille.estRondPoint(precedente.x, precedente.y) ||
            grille.estRondPoint(suivante.x, suivante.y));

        const estSortieMaisonDirecte =
          (i === 1 &&
            precedente.x === this.maisonOrigine.x &&
            precedente.y === this.maisonOrigine.y) ||
          (i === cheminGrille.length - CONFIG_RENDU.diviseurDemiCase &&
            suivante.x === this.maisonOrigine.x &&
            suivante.y === this.maisonOrigine.y);

        let virageLisse = false;
        if (
          !sautAutorouteAdj &&
          !adjacentRondPoint &&
          !estSortieMaisonDirecte
        ) {
          const inX = courante.x - precedente.x;
          const inY = courante.y - precedente.y;
          const distIn = Math.hypot(inX, inY);
          const outX = suivante.x - courante.x;
          const outY = suivante.y - courante.y;
          const distOut = Math.hypot(outX, outY);

          if (
            distIn > CONFIG_ENTITES.seuilDistanceNulle &&
            distOut > CONFIG_ENTITES.seuilDistanceNulle
          ) {
            const uInX = inX / distIn;
            const uInY = inY / distIn;
            const uOutX = outX / distOut;
            const uOutY = outY / distOut;
            const produit = Math.max(
              -1,
              Math.min(1, uInX * uOutX + uInY * uOutY),
            );
            const angleVirage = Math.acos(produit);

            if (angleVirage >= CONFIG_ENTITES.seuilAngleVirageLissageRad) {
              const rayonCoupe = Math.min(
                CONFIG_ENTITES.rayonCourbureVirageCases,
                distIn * CONFIG_ENTITES.facteurMaxCoupeVirage,
                distOut * CONFIG_ENTITES.facteurMaxCoupeVirage,
              );
              const p0x = courante.x - uInX * rayonCoupe;
              const p0y = courante.y - uInY * rayonCoupe;
              const p2x = courante.x + uOutX * rayonCoupe;
              const p2y = courante.y + uOutY * rayonCoupe;
              const nbSub = CONFIG_ENTITES.nbSousSegmentsVirage;
              const mult = CONFIG_RENDU.diviseurDemiCase;

              for (let s = 0; s <= nbSub; s += 1) {
                const t = s / nbSub;
                const unMoinsT = 1 - t;
                const bx =
                  unMoinsT * unMoinsT * p0x +
                  mult * unMoinsT * t * courante.x +
                  t * t * p2x;
                const by =
                  unMoinsT * unMoinsT * p0y +
                  mult * unMoinsT * t * courante.y +
                  t * t * p2y;
                points.push({
                  x: bx,
                  y: by,
                  caseGrille: courante,
                  estSurAnneauRondPoint: false,
                  estDansVirage: true,
                });
              }
              virageLisse = true;
            }
          }
        }

        if (!virageLisse) {
          points.push({
            x: courante.x,
            y: courante.y,
            caseGrille: courante,
            estSurAnneauRondPoint: false,
            estDansVirage: false,
          });
        }
      } else {
        points.push({
          x: courante.x,
          y: courante.y,
          caseGrille: courante,
          estSurAnneauRondPoint: false,
          estDansVirage: false,
        });
      }
    }

    if (points.length > 0) {
      const placeGarage = this.maisonOrigine.obtenirPositionPlaceGarage(
        this.indicePlaceGarage,
      );
      const seuilGarage = this.maisonOrigine.obtenirPositionSeuilGarage(
        this.indicePlaceGarage,
      );
      const premier = points[0];
      if (
        premier.caseGrille.x === this.maisonOrigine.x &&
        premier.caseGrille.y === this.maisonOrigine.y
      ) {
        points[0] = {
          ...premier,
          x: placeGarage.x,
          y: placeGarage.y,
        };
        points.splice(1, 0, {
          x: seuilGarage.x,
          y: seuilGarage.y,
          caseGrille: premier.caseGrille,
          estSurAnneauRondPoint: false,
          estDansVirage: false,
        });
      }
      const dernierIdx = points.length - 1;
      const dernier = points[dernierIdx];
      if (
        dernier.caseGrille.x === this.maisonOrigine.x &&
        dernier.caseGrille.y === this.maisonOrigine.y
      ) {
        points[dernierIdx] = {
          ...dernier,
          x: placeGarage.x,
          y: placeGarage.y,
        };
        points.splice(dernierIdx, 0, {
          x: seuilGarage.x,
          y: seuilGarage.y,
          caseGrille: dernier.caseGrille,
          estSurAnneauRondPoint: false,
          estDansVirage: false,
        });
      }
    }

    return points;
  }

  private reinitialiserSegmentAutoroute(): void {
    this.surAutoroute = false;
    this.progressionAutoroute = 0;
    this.segmentAutorouteActif = null;
  }

  public mettreAJour(
    dtSecondes: number,
    grille: Grille,
    toutesLesVoitures: readonly Voiture[] = [],
  ): void {
    if (this.etat === 'A_LA_MAISON') {
      this.reinitialiserSegmentAutoroute();
      this.vitesseActuelle = 0;
      this.synchroniserPositionAuGarage();
      return;
    }

    if (this.etat === 'REPOS_MAISON') {
      this.reinitialiserSegmentAutoroute();
      this.vitesseActuelle = 0;
      this.synchroniserPositionAuGarage();
      this.chronoReposMaison += dtSecondes;
      if (this.chronoReposMaison >= CONFIG_ENTITES.dureeReposMaisonSec) {
        this.chronoReposMaison = 0;
        this.etat = 'A_LA_MAISON';
      }
      return;
    }

    if (this.etat === 'ATTENTE_PARKING') {
      this.reinitialiserSegmentAutoroute();
      this.vitesseActuelle = 0;
      this.tenterEntreeParking();
      return;
    }

    if (this.etat === 'MANOEUVRE_ENTREE_PARKING') {
      this.reinitialiserSegmentAutoroute();
      this.mettreAJourManoeuvreEntree(dtSecondes);
      return;
    }

    if (this.etat === 'A_L_USINE') {
      this.reinitialiserSegmentAutoroute();
      this.vitesseActuelle = 0;
      this.chronoArretUsine += dtSecondes;
      if (this.chronoArretUsine >= CONFIG_ENTITES.dureeDepotUsineSec) {
        if (this.usineCible !== null) {
          this.usineCible.libererPlaceParking(this);
        }
        this.indicePlaceParking = null;
        this.preparerManoeuvreSortieParking();
        this.etat = 'MANOEUVRE_SORTIE_PARKING';
      }
      return;
    }

    if (this.etat === 'MANOEUVRE_SORTIE_PARKING') {
      this.reinitialiserSegmentAutoroute();
      this.mettreAJourManoeuvreSortie(dtSecondes, grille);
      return;
    }

    if (this.itineraireDoitIntegrerRondPoint(grille)) {
      this.itineraire = this.construireItineraireDetaille(
        this.itineraireBrut,
        grille,
      );
    }

    this.mettreAJourDeplacementRoute(dtSecondes, grille, toutesLesVoitures);
  }

  private synchroniserPositionAuGarage(): void {
    const placeGarage = this.maisonOrigine.obtenirPositionPlaceGarage(
      this.indicePlaceGarage,
    );
    const angleGarage = this.obtenirAngleAuGarage();
    this.x = placeGarage.x;
    this.y = placeGarage.y;
    this.dirX = Math.cos(angleGarage);
    this.dirY = Math.sin(angleGarage);
    this.angleActuel = angleGarage;
  }

  private itineraireDoitIntegrerRondPoint(grille: Grille): boolean {
    if (this.itineraireBrut.length <= CONFIG_RENDU.diviseurDemiCase) {
      return false;
    }
    for (let i = 1; i < this.itineraireBrut.length - 1; i += 1) {
      const c = this.itineraireBrut[i];
      if (grille.estRondPoint(c.x, c.y)) {
        const dejaIntegre = this.itineraire.some(
          (pt) =>
            pt.estSurAnneauRondPoint &&
            pt.caseGrille.x === c.x &&
            pt.caseGrille.y === c.y,
        );
        if (!dejaIntegre) {
          return true;
        }
      }
    }
    return false;
  }

  private interpolerAngleVers(angleCible: number, dtSecondes: number): void {
    let diff = angleCible - this.angleActuel;
    const demiTour = CONFIG_ENTITES.angleTourCompletRad / CONFIG_RENDU.diviseurDemiCase;
    while (diff > demiTour) {
      diff -= CONFIG_ENTITES.angleTourCompletRad;
    }
    while (diff < -demiTour) {
      diff += CONFIG_ENTITES.angleTourCompletRad;
    }

    const pasMax = CONFIG_ENTITES.vitesseRotationAngle * dtSecondes;
    if (Math.abs(diff) <= pasMax) {
      this.angleActuel = angleCible;
    } else {
      this.angleActuel += Math.sign(diff) * pasMax;
    }
  }

  private mettreAJourVitesseProgressive(
    vitesseCible: number,
    dtSecondes: number,
  ): void {
    if (this.vitesseActuelle < vitesseCible) {
      this.vitesseActuelle = Math.min(
        vitesseCible,
        this.vitesseActuelle + CONFIG_ENTITES.accelerationVoiture * dtSecondes,
      );
    } else if (this.vitesseActuelle > vitesseCible) {
      this.vitesseActuelle = Math.max(
        vitesseCible,
        this.vitesseActuelle - CONFIG_ENTITES.decelerationVoiture * dtSecondes,
      );
    }
  }

  private mettreAJourDeplacementRoute(
    dtSecondes: number,
    grille: Grille,
    toutesLesVoitures: readonly Voiture[],
  ): void {
    if (this.indexEtape >= this.itineraire.length) {
      this.finaliserTrajetRoute();
      return;
    }

    const cible = this.itineraire[this.indexEtape];
    const segmentDejaEnCours =
      this.segmentAutorouteActif !== null &&
      this.segmentAutorouteActif.indexEtapeCible === this.indexEtape;
    const estSurAutoroute =
      segmentDejaEnCours || this.estSegmentAutoroute(grille, cible.caseGrille);

    if (estSurAutoroute && this.indexEtape > 0) {
      this.surAutoroute = true;
      if (
        this.segmentAutorouteActif === null ||
        this.segmentAutorouteActif.indexEtapeCible !== this.indexEtape
      ) {
        const departCase = this.itineraire[this.indexEtape - 1].caseGrille;
        const arriveeCase = cible.caseGrille;
        const ctrl = calculerPointControleBezierAutoroute(
          departCase,
          arriveeCase,
        );
        const d1 = Math.hypot(ctrl.x - departCase.x, ctrl.y - departCase.y);
        const d2 = Math.hypot(arriveeCase.x - ctrl.x, arriveeCase.y - ctrl.y);
        const longueurApprocheeCases = Math.max(
          CONFIG_ENTITES.seuilDistanceNulle,
          (ctrl.distanceCases + d1 + d2) / CONFIG_RENDU.diviseurDemiCase,
        );
        this.segmentAutorouteActif = {
          indexEtapeCible: this.indexEtape,
          depart: departCase,
          controle: { x: ctrl.x, y: ctrl.y },
          arrivee: arriveeCase,
          longueurApprocheeCases,
        };
        this.progressionAutoroute = 0;
      }

      const vitesseMaxAutoroute =
        CONFIG_ENTITES.vitesseVoitureCasesParSec *
        CONFIG_INFRASTRUCTURES.multiplicateurVitesseAutoroute;
      const contrainteSuiviAutoroute = this.evaluerContrainteSuiviFile(
        vitesseMaxAutoroute,
        toutesLesVoitures,
      );
      this.mettreAJourVitesseProgressive(
        contrainteSuiviAutoroute.vitesseCible,
        dtSecondes,
      );

      let distanceAutorouteFrame = this.vitesseActuelle * dtSecondes;
      if (contrainteSuiviAutoroute.distanceArretStrict !== null) {
        distanceAutorouteFrame = Math.min(
          distanceAutorouteFrame,
          Math.max(0, contrainteSuiviAutoroute.distanceArretStrict),
        );
        if (
          contrainteSuiviAutoroute.distanceArretStrict <=
            CONFIG_ENTITES.seuilDistanceNulle &&
          contrainteSuiviAutoroute.vitesseCible <= 0
        ) {
          this.vitesseActuelle = 0;
          distanceAutorouteFrame = 0;
        }
      }

      this.progressionAutoroute +=
        distanceAutorouteFrame /
        this.segmentAutorouteActif.longueurApprocheeCases;

      if (this.progressionAutoroute >= 1) {
        this.x = cible.x;
        this.y = cible.y;
        this.reinitialiserSegmentAutoroute();
        this.indexEtape += 1;

        if (this.etat === 'ALLER_USINE' && this.estArriveeASortieUsine()) {
          this.tenterEntreeParking();
          return;
        }

        if (this.indexEtape >= this.itineraire.length) {
          this.finaliserTrajetRoute();
          return;
        }

        this.verifierEtRecalculerSiLienRompu(cible.caseGrille, grille);
        return;
      }

      const pointCourbe = evaluerBezierQuadratiqueAutoroute(
        this.segmentAutorouteActif.depart,
        this.segmentAutorouteActif.controle,
        this.segmentAutorouteActif.arrivee,
        this.progressionAutoroute,
      );
      const normaleDroiteX = -pointCourbe.dirY;
      const normaleDroiteY = pointCourbe.dirX;
      this.x =
        pointCourbe.x +
        normaleDroiteX * CONFIG_ENTITES.deportVoieAutorouteCases;
      this.y =
        pointCourbe.y +
        normaleDroiteY * CONFIG_ENTITES.deportVoieAutorouteCases;
      this.dirX = pointCourbe.dirX;
      this.dirY = pointCourbe.dirY;
      this.interpolerAngleVers(Math.atan2(this.dirY, this.dirX), dtSecondes);
      return;
    }

    this.reinitialiserSegmentAutoroute();
    const vx = cible.x - this.x;
    const vy = cible.y - this.y;
    const distance = Math.hypot(vx, vy);

    if (distance <= CONFIG_ENTITES.seuilArriveeEtapeCases) {
      this.x = cible.x;
      this.y = cible.y;
      if (this.etat === 'ALLER_USINE' && this.indexEtape === 1) {
        this.enSortieReculGarage = false;
      }
      this.indexEtape += 1;

      if (this.etat === 'ALLER_USINE' && this.estArriveeASortieUsine()) {
        this.tenterEntreeParking();
        return;
      }

      if (this.indexEtape >= this.itineraire.length) {
        this.finaliserTrajetRoute();
        return;
      }

      this.verifierEtRecalculerSiLienRompu(cible.caseGrille, grille);
      return;
    }

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
    }

    const vitesseMax = CONFIG_ENTITES.vitesseVoitureCasesParSec;
    const prochainesCases = this.obtenirProchainesCasesItineraire(
      CONFIG_RENDU.diviseurDemiCase,
    );

    const contrainteFeu = this.evaluerContrainteFeu(
      grille,
      prochainesCases,
      vitesseMax,
    );
    const contrainteSuivi = this.evaluerContrainteSuiviFile(
      vitesseMax,
      toutesLesVoitures,
    );
    const contrainteGarage =
      this.evaluerContrainteApprocheGarageMaison(vitesseMax);
    const contrainteIntermediaire = this.combinerContraintesDeplacement(
      contrainteFeu,
      contrainteSuivi,
    );
    const contrainteFinale = this.combinerContraintesDeplacement(
      contrainteIntermediaire,
      contrainteGarage,
    );

    this.mettreAJourVitesseProgressive(contrainteFinale.vitesseCible, dtSecondes);

    let deplacement = this.vitesseActuelle * dtSecondes;
    if (contrainteFinale.distanceArretStrict !== null) {
      deplacement = Math.min(
        deplacement,
        Math.max(0, contrainteFinale.distanceArretStrict),
      );
      if (
        contrainteFinale.distanceArretStrict <=
          CONFIG_ENTITES.seuilDistanceNulle &&
        contrainteFinale.vitesseCible <= 0
      ) {
        this.vitesseActuelle = 0;
        deplacement = 0;
      }
    }

    if (deplacement >= distance) {
      this.x = cible.x;
      this.y = cible.y;
    } else if (deplacement > 0) {
      this.x += this.dirX * deplacement;
      this.y += this.dirY * deplacement;
    }

    const angleCible = this.calculerAngleCibleRoute(vx, vy);
    this.interpolerAngleVers(angleCible, dtSecondes);
  }

  private obtenirProchainesCasesItineraire(
    nbMaxCasesDistinctes: number,
  ): CoordonneesGrille[] {
    const cases: CoordonneesGrille[] = [];
    for (let i = this.indexEtape; i < this.itineraire.length; i += 1) {
      const c = this.itineraire[i].caseGrille;
      const derniere = cases[cases.length - 1];
      if (
        derniere === undefined ||
        derniere.x !== c.x ||
        derniere.y !== c.y
      ) {
        cases.push(c);
        if (cases.length >= nbMaxCasesDistinctes) {
          break;
        }
      }
    }
    return cases;
  }

  private estSegmentAutoroute(
    grille: Grille,
    cible: CoordonneesGrille,
  ): boolean {
    if (this.indexEtape <= 0) {
      return false;
    }
    const precedente = this.itineraire[this.indexEtape - 1].caseGrille;
    if (
      grille.sontRelieesParAutoroute(
        precedente.x,
        precedente.y,
        cible.x,
        cible.y,
      )
    ) {
      return true;
    }
    const distanceChebyshev = Math.max(
      Math.abs(precedente.x - cible.x),
      Math.abs(precedente.y - cible.y),
    );
    return distanceChebyshev > 1;
  }

  private verifierEtRecalculerSiLienRompu(
    caseAtteinte: CoordonneesGrille,
    grille: Grille,
  ): void {
    if (this.indexEtape >= this.itineraire.length) {
      return;
    }

    const prochaineCase = this.itineraire[this.indexEtape].caseGrille;
    if (
      prochaineCase.x === caseAtteinte.x &&
      prochaineCase.y === caseAtteinte.y
    ) {
      return;
    }

    const entreDansZoneFantome =
      !grille.estCaseEnSuppression(caseAtteinte.x, caseAtteinte.y) &&
      grille.estCaseEnSuppression(prochaineCase.x, prochaineCase.y);

    const estConnectee =
      grille.sontConnectees(
        caseAtteinte.x,
        caseAtteinte.y,
        prochaineCase.x,
        prochaineCase.y,
      ) ||
      grille.sontRelieesParAutoroute(
        caseAtteinte.x,
        caseAtteinte.y,
        prochaineCase.x,
        prochaineCase.y,
      );

    if (estConnectee && !entreDansZoneFantome) {
      return;
    }

    let destination: CoordonneesGrille | null = null;
    if (this.etat === 'ALLER_USINE' && this.usineCible !== null) {
      destination = this.usineCible.caseAncrageSortie;
    } else if (this.etat === 'RETOUR_MAISON') {
      destination = { x: this.maisonOrigine.x, y: this.maisonOrigine.y };
    }
    if (destination === null) {
      return;
    }

    const nouveauChemin = trouverChemin(grille, caseAtteinte, destination);
    if (nouveauChemin !== null && nouveauChemin.length > 0) {
      this.itineraireBrut = nouveauChemin;
      this.itineraire = this.construireItineraireDetaille(
        nouveauChemin,
        grille,
      );
      if (this.itineraire.length > 1) {
        this.indexEtape = 1;
      } else {
        this.indexEtape = 0;
      }
      return;
    }

    if (this.etat === 'ALLER_USINE') {
      if (this.usineCible !== null) {
        this.usineCible.libererDemandeAssignee();
      }
      this.etat = 'RETOUR_MAISON';
      const cheminRetour = trouverChemin(grille, caseAtteinte, {
        x: this.maisonOrigine.x,
        y: this.maisonOrigine.y,
      });
      if (cheminRetour !== null && cheminRetour.length > 0) {
        this.itineraireBrut = cheminRetour;
        this.itineraire = this.construireItineraireDetaille(
          cheminRetour,
          grille,
        );
        if (this.itineraire.length > 1) {
          this.indexEtape = 1;
        } else {
          this.indexEtape = 0;
        }
      }
    }
  }

  private estArriveeASortieUsine(): boolean {
    if (this.usineCible === null) {
      return false;
    }
    const sortie = this.usineCible.caseSortie;
    return (
      Math.hypot(this.x - sortie.x, this.y - sortie.y) <=
      CONFIG_ENTITES.seuilArriveeEtapeCases
    );
  }

  private tenterEntreeParking(): void {
    this.reinitialiserSegmentAutoroute();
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
    const place = this.usineCible.obtenirCoordonneesPlaceParking(indice);
    this.dernierePlaceStationnee = place;
    const origine = this.usineCible.obtenirOrigineComplexe();
    const ancrage = this.usineCible.caseAncrageSortie;
    const yAllee = origine.y + CONFIG_PARKING_USINE.decalageYAlleeParkingCases;
    const dxVersPlace = place.x - ancrage.x;
    const rayonVirage = CONFIG_PARKING_USINE.rayonVirageEntreePlaceCases;

    const etapes: CoordonneesGrille[] = [{ x: ancrage.x, y: yAllee }];
    if (Math.abs(dxVersPlace) > rayonVirage) {
      etapes.push({
        x: place.x - Math.sign(dxVersPlace) * rayonVirage,
        y: yAllee,
      });
    }
    etapes.push({ x: place.x, y: yAllee });
    etapes.push({ x: place.x, y: place.y });

    this.etapesManoeuvreParking = etapes;
    this.indexEtapeManoeuvre = 0;
    this.etat = 'MANOEUVRE_ENTREE_PARKING';
  }

  private mettreAJourVitesseManoeuvre(
    vitesseCible: number,
    dtSecondes: number,
  ): void {
    if (this.vitesseActuelle < vitesseCible) {
      this.vitesseActuelle = Math.min(
        vitesseCible,
        this.vitesseActuelle + CONFIG_ENTITES.accelerationVoiture * dtSecondes,
      );
    } else if (this.vitesseActuelle > vitesseCible) {
      this.vitesseActuelle = Math.max(
        vitesseCible,
        this.vitesseActuelle -
          CONFIG_PARKING_USINE.decelerationManoeuvreParking * dtSecondes,
      );
    }
  }

  private calculerDistanceRestanteManoeuvre(): number {
    if (this.indexEtapeManoeuvre >= this.etapesManoeuvreParking.length) {
      return 0;
    }
    const cible = this.etapesManoeuvreParking[this.indexEtapeManoeuvre];
    let total = Math.hypot(cible.x - this.x, cible.y - this.y);
    for (
      let i = this.indexEtapeManoeuvre;
      i < this.etapesManoeuvreParking.length - 1;
      i += 1
    ) {
      const a = this.etapesManoeuvreParking[i];
      const b = this.etapesManoeuvreParking[i + 1];
      total += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return total;
  }

  private preparerManoeuvreSortieParking(): void {
    if (this.usineCible === null) {
      this.etapesManoeuvreParking = [];
      this.indexEtapeManoeuvre = 0;
      return;
    }
    const origine = this.usineCible.obtenirOrigineComplexe();
    const ancrage = this.usineCible.caseAncrageSortie;
    const sortie = this.usineCible.caseSortie;
    const yAllee = origine.y + CONFIG_PARKING_USINE.decalageYAlleeParkingCases;
    let departX = this.x;
    if (this.dernierePlaceStationnee !== null) {
      departX = this.dernierePlaceStationnee.x;
    }

    this.vitesseActuelle = 0;
    this.etapesManoeuvreParking = [
      { x: departX, y: yAllee },
      { x: ancrage.x, y: yAllee },
      { x: sortie.x, y: sortie.y },
    ];
    this.indexEtapeManoeuvre = 0;
  }

  private mettreAJourManoeuvreEntree(dtSecondes: number): void {
    if (this.usineCible === null || this.indicePlaceParking === null) {
      this.etat = 'A_L_USINE';
      this.chronoArretUsine = 0;
      return;
    }

    const finaliserStationnement = (): void => {
      const angleFinal = CONFIG_PARKING_USINE.angleStationnementRad;
      this.dirX = Math.cos(angleFinal);
      this.dirY = Math.sin(angleFinal);
      this.angleActuel = angleFinal;
      this.vitesseActuelle = 0;
      if (this.usineCible !== null) {
        this.usineCible.livrerDemande();
      }
      this.etat = 'A_L_USINE';
      this.chronoArretUsine = 0;
    };

    if (this.indexEtapeManoeuvre >= this.etapesManoeuvreParking.length) {
      finaliserStationnement();
      return;
    }

    const cible = this.etapesManoeuvreParking[this.indexEtapeManoeuvre];
    const vx = cible.x - this.x;
    const vy = cible.y - this.y;
    const distance = Math.hypot(vx, vy);

    if (distance <= CONFIG_ENTITES.seuilArriveeEtapeCases) {
      this.x = cible.x;
      this.y = cible.y;
      this.indexEtapeManoeuvre += 1;
      if (this.indexEtapeManoeuvre >= this.etapesManoeuvreParking.length) {
        finaliserStationnement();
      }
      return;
    }

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
      let angleCible = Math.atan2(this.dirY, this.dirX);
      if (
        this.indexEtapeManoeuvre ===
        this.etapesManoeuvreParking.length - 1
      ) {
        angleCible = CONFIG_PARKING_USINE.angleStationnementRad;
      }
      this.interpolerAngleVers(angleCible, dtSecondes);
    }

    const distanceRestante = this.calculerDistanceRestanteManoeuvre();
    let vitesseCible: number =
      CONFIG_PARKING_USINE.vitesseManoeuvreCasesParSec;
    if (distanceRestante < CONFIG_PARKING_USINE.distanceFreinagePlaceCases) {
      const ratio = Math.max(
        0,
        Math.min(
          1,
          distanceRestante / CONFIG_PARKING_USINE.distanceFreinagePlaceCases,
        ),
      );
      vitesseCible =
        CONFIG_PARKING_USINE.vitesseMinApprocheCasesParSec +
        (CONFIG_PARKING_USINE.vitesseManoeuvreCasesParSec -
          CONFIG_PARKING_USINE.vitesseMinApprocheCasesParSec) *
          ratio;
    }
    this.mettreAJourVitesseManoeuvre(vitesseCible, dtSecondes);

    const deplacement = this.vitesseActuelle * dtSecondes;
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

    if (this.indexEtapeManoeuvre >= this.etapesManoeuvreParking.length) {
      this.demarrerTrajetRetour(grille);
      return;
    }

    const cible = this.etapesManoeuvreParking[this.indexEtapeManoeuvre];
    const vx = cible.x - this.x;
    const vy = cible.y - this.y;
    const distance = Math.hypot(vx, vy);

    if (distance <= CONFIG_ENTITES.seuilArriveeEtapeCases) {
      this.x = cible.x;
      this.y = cible.y;
      this.indexEtapeManoeuvre += 1;
      if (this.indexEtapeManoeuvre >= this.etapesManoeuvreParking.length) {
        this.demarrerTrajetRetour(grille);
      }
      return;
    }

    const enMarcheArriere = this.indexEtapeManoeuvre === 0;
    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;

      let angleCible = Math.atan2(this.dirY, this.dirX);
      if (enMarcheArriere && this.etapesManoeuvreParking.length > 1) {
        const prochaine = this.etapesManoeuvreParking[1];
        const dxAllee = prochaine.x - cible.x;
        const dyAllee = prochaine.y - cible.y;
        if (Math.hypot(dxAllee, dyAllee) > CONFIG_ENTITES.seuilDistanceNulle) {
          angleCible = Math.atan2(dyAllee, dxAllee);
        } else if (this.etapesManoeuvreParking.length > CONFIG_RENDU.diviseurDemiCase) {
          const sortiePt =
            this.etapesManoeuvreParking[CONFIG_RENDU.diviseurDemiCase];
          const dxSortie = sortiePt.x - cible.x;
          const dySortie = sortiePt.y - cible.y;
          if (
            Math.hypot(dxSortie, dySortie) > CONFIG_ENTITES.seuilDistanceNulle
          ) {
            angleCible = Math.atan2(dySortie, dxSortie);
          }
        }
      }
      this.interpolerAngleVers(angleCible, dtSecondes);
    }

    let vitesseCible: number =
      CONFIG_PARKING_USINE.vitesseManoeuvreCasesParSec;
    if (enMarcheArriere) {
      vitesseCible = CONFIG_PARKING_USINE.vitesseMarcheArriereCasesParSec;
    }
    this.mettreAJourVitesseManoeuvre(vitesseCible, dtSecondes);

    const deplacement = this.vitesseActuelle * dtSecondes;
    if (deplacement >= distance) {
      this.x = cible.x;
      this.y = cible.y;
    } else {
      this.x += this.dirX * deplacement;
      this.y += this.dirY * deplacement;
    }
  }

  private calculerAngleCibleRoute(vx: number, vy: number): number {
    let angleCible = Math.atan2(this.dirY, this.dirX);
    if (Math.hypot(vx, vy) > CONFIG_ENTITES.seuilDistanceNulle) {
      angleCible = Math.atan2(vy, vx);
    }

    if (this.etat === 'ALLER_USINE' && this.itineraire.length > 2) {
      const origineEstMaison =
        this.itineraire[0].caseGrille.x === this.maisonOrigine.x &&
        this.itineraire[0].caseGrille.y === this.maisonOrigine.y;
      if (origineEstMaison && this.indexEtape === 1 && this.enSortieReculGarage) {
        const pSortie = this.itineraire[CONFIG_RENDU.diviseurDemiCase];
        const pSeuil = this.itineraire[1];
        const dx = pSortie.x - pSeuil.x;
        const dy = pSortie.y - pSeuil.y;
        if (Math.hypot(dx, dy) > CONFIG_ENTITES.seuilDistanceNulle) {
          return Math.atan2(dy, dx);
        }
      }
      if (
        origineEstMaison &&
        this.indexEtape === CONFIG_RENDU.diviseurDemiCase &&
        this.itineraire.length > 3
      ) {
        const pSeuil = this.itineraire[1];
        const pSortie = this.itineraire[CONFIG_RENDU.diviseurDemiCase];
        const pRoute = this.itineraire[3];
        const segX = pSortie.x - pSeuil.x;
        const segY = pSortie.y - pSeuil.y;
        const distSq = segX * segX + segY * segY;
        const rx = pRoute.x - pSortie.x;
        const ry = pRoute.y - pSortie.y;
        if (
          distSq > CONFIG_ENTITES.seuilDistanceNulle &&
          Math.hypot(rx, ry) > CONFIG_ENTITES.seuilDistanceNulle
        ) {
          const t = Math.max(
            0,
            Math.min(
              1,
              ((this.x - pSeuil.x) * segX + (this.y - pSeuil.y) * segY) /
                distSq,
            ),
          );
          if (t >= CONFIG_ENTITES.facteurAlignementSortieMaisonDebut) {
            return Math.atan2(ry, rx);
          }
        }
      }
    }

    return angleCible;
  }

  private evaluerContrainteApprocheGarageMaison(
    vitesseMax: number,
  ): ContrainteDeplacement {
    if (this.etat === 'ALLER_USINE' && this.enSortieReculGarage && this.indexEtape === 1) {
      return {
        vitesseCible: Math.min(
          vitesseMax,
          CONFIG_ENTITES.vitesseSortieReculGarageCasesParSec,
        ),
        distanceArretStrict: null,
      };
    }

    if (this.etat !== 'RETOUR_MAISON' || this.itineraire.length < 3) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
      };
    }

    const dernierIdx = this.itineraire.length - 1;
    const dernier = this.itineraire[dernierIdx];
    const finEstMaison =
      dernier.caseGrille.x === this.maisonOrigine.x &&
      dernier.caseGrille.y === this.maisonOrigine.y;
    if (!finEstMaison) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
      };
    }

    if (this.indexEtape === dernierIdx) {
      return {
        vitesseCible: Math.min(
          vitesseMax,
          CONFIG_ENTITES.vitesseMinAccostageGarageCasesParSec,
        ),
        distanceArretStrict: null,
      };
    }

    const distAuGarage = Math.hypot(dernier.x - this.x, dernier.y - this.y);
    if (distAuGarage < CONFIG_ENTITES.distanceDecelerationEntreeMaisonCases) {
      const ratio = Math.max(
        0,
        Math.min(
          1,
          distAuGarage / CONFIG_ENTITES.distanceDecelerationEntreeMaisonCases,
        ),
      );
      const vitesseDouce =
        CONFIG_ENTITES.vitesseMinAccostageGarageCasesParSec +
        (CONFIG_ENTITES.vitesseEntreeGarageMaisonCasesParSec -
          CONFIG_ENTITES.vitesseMinAccostageGarageCasesParSec) *
          ratio;
      return {
        vitesseCible: Math.min(vitesseMax, vitesseDouce),
        distanceArretStrict: null,
      };
    }

    return {
      vitesseCible: vitesseMax,
      distanceArretStrict: null,
    };
  }

  private evaluerContrainteFeu(
    grille: Grille,
    prochainesCases: readonly CoordonneesGrille[],
    vitesseMax: number,
  ): ContrainteDeplacement {
    for (const c of prochainesCases) {
      const feu = grille.obtenirFeuCirculation(c.x, c.y);
      if (feu === null) {
        continue;
      }

      const vx = c.x - this.x;
      const vy = c.y - this.y;
      const distFeu = Math.hypot(vx, vy);
      if (distFeu > CONFIG_INFRASTRUCTURES.distanceDecelerationFeuCases) {
        continue;
      }

      if (distFeu > CONFIG_ENTITES.seuilDistanceNulle) {
        const produitApproche = (vx * this.dirX + vy * this.dirY) / distFeu;
        if (produitApproche < CONFIG_INFRASTRUCTURES.seuilApprocheCapteurFeu) {
          continue;
        }
      }

      let axeDeplacement: AxeFeu;
      if (Math.abs(this.dirX) >= Math.abs(this.dirY)) {
        axeDeplacement = 'HORIZONTAL';
      } else {
        axeDeplacement = 'VERTICAL';
      }

      if (feu.axeVert === axeDeplacement) {
        return {
          vitesseCible: vitesseMax * CONFIG_ENTITES.facteurVitesseFeuVert,
          distanceArretStrict: null,
        };
      }

      if (distFeu <= CONFIG_INFRASTRUCTURES.distanceEngagementFeuCases) {
        return {
          vitesseCible: vitesseMax * CONFIG_ENTITES.facteurVitesseFeuVert,
          distanceArretStrict: null,
        };
      }

      if (distFeu <= CONFIG_INFRASTRUCTURES.distanceArretFeuCases) {
        return {
          vitesseCible: 0,
          distanceArretStrict: 0,
        };
      }

      const plage =
        CONFIG_INFRASTRUCTURES.distanceDecelerationFeuCases -
        CONFIG_INFRASTRUCTURES.distanceArretFeuCases;
      let ratio = 0;
      if (plage > CONFIG_ENTITES.seuilDistanceNulle) {
        ratio =
          (distFeu - CONFIG_INFRASTRUCTURES.distanceArretFeuCases) / plage;
      }
      return {
        vitesseCible: vitesseMax * ratio,
        distanceArretStrict: Math.max(
          0,
          distFeu - CONFIG_INFRASTRUCTURES.distanceArretFeuCases,
        ),
      };
    }

    return {
      vitesseCible: vitesseMax,
      distanceArretStrict: null,
    };
  }

  private combinerContraintesDeplacement(
    a: ContrainteDeplacement,
    b: ContrainteDeplacement,
  ): ContrainteDeplacement {
    const vitesseCible = Math.min(a.vitesseCible, b.vitesseCible);
    let distanceArretStrict: number | null = a.distanceArretStrict;
    if (b.distanceArretStrict !== null) {
      if (
        distanceArretStrict === null ||
        b.distanceArretStrict < distanceArretStrict
      ) {
        distanceArretStrict = b.distanceArretStrict;
      }
    }
    return {
      vitesseCible,
      distanceArretStrict,
    };
  }

  private evaluerContrainteSuiviFile(
    vitesseMax: number,
    toutesLesVoitures: readonly Voiture[],
  ): ContrainteDeplacement {
    const normeSelf = Math.hypot(this.dirX, this.dirY);
    if (normeSelf <= CONFIG_ENTITES.seuilDistanceNulle) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
      };
    }
    const ux = this.dirX / normeSelf;
    const uy = this.dirY / normeSelf;

    let vitesseCible = vitesseMax;
    let distanceArretStrict: number | null = null;

    for (const autre of toutesLesVoitures) {
      if (
        autre === this ||
        !autre.estEnCirculationRoutiere() ||
        autre.surAutoroute !== this.surAutoroute
      ) {
        continue;
      }

      const dx = autre.x - this.x;
      const dy = autre.y - this.y;
      const projectionLongitudinale = dx * ux + dy * uy;
      if (
        projectionLongitudinale <= 0 ||
        projectionLongitudinale >= CONFIG_ENTITES.distanceAnticipationFreinageCases
      ) {
        continue;
      }

      const normeAutre = Math.hypot(autre.dirX, autre.dirY);
      if (normeAutre <= CONFIG_ENTITES.seuilDistanceNulle) {
        continue;
      }
      const aux = autre.dirX / normeAutre;
      const auy = autre.dirY / normeAutre;
      const produitAlignement = ux * aux + uy * auy;
      if (produitAlignement <= CONFIG_ENTITES.seuilAlignementSuivi) {
        continue;
      }

      const ecartLateral = Math.abs(-uy * dx + ux * dy);
      if (ecartLateral >= CONFIG_ENTITES.largeurBandeSuiviCases) {
        continue;
      }

      const distanceCentre = Math.hypot(dx, dy);
      if (distanceCentre >= CONFIG_ENTITES.distanceAnticipationFreinageCases) {
        continue;
      }

      let vitesseLocale = vitesseMax;
      let arretLocal = Math.max(
        0,
        projectionLongitudinale - CONFIG_ENTITES.distanceSuiviMinCases,
      );

      if (distanceCentre <= CONFIG_ENTITES.distanceSuiviMinCases) {
        vitesseLocale = 0;
        arretLocal = 0;
      } else {
        const plage =
          CONFIG_ENTITES.distanceAnticipationFreinageCases -
          CONFIG_ENTITES.distanceSuiviMinCases;
        let ratio = 0;
        if (plage > CONFIG_ENTITES.seuilDistanceNulle) {
          ratio = Math.max(
            0,
            Math.min(
              1,
              (distanceCentre - CONFIG_ENTITES.distanceSuiviMinCases) / plage,
            ),
          );
        }
        const vitesseSuivie = Math.max(0, autre.vitesseActuelle);
        vitesseLocale = Math.min(
          vitesseMax,
          vitesseSuivie + (vitesseMax - vitesseSuivie) * ratio,
        );
      }

      if (vitesseLocale < vitesseCible) {
        vitesseCible = vitesseLocale;
      }
      if (distanceArretStrict === null || arretLocal < distanceArretStrict) {
        distanceArretStrict = arretLocal;
      }
    }

    return {
      vitesseCible,
      distanceArretStrict,
    };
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

    let cheminBase: CoordonneesGrille[];
    if (cheminRetour !== null && cheminRetour.length > 0) {
      cheminBase = cheminRetour;
    } else {
      const inverse = [...this.itineraireBrut].reverse();
      if (inverse.length > 1) {
        cheminBase = inverse.slice(1);
      } else {
        cheminBase = inverse;
      }
    }

    this.itineraireBrut = cheminBase;
    this.itineraire = this.construireItineraireDetaille(cheminBase, grille);

    if (this.itineraire.length > 1) {
      this.indexEtape = 1;
    } else {
      this.indexEtape = 0;
    }
    this.etat = 'RETOUR_MAISON';
  }

  private finaliserTrajetRoute(): void {
    this.reinitialiserSegmentAutoroute();
    this.vitesseActuelle = 0;
    if (this.etat === 'ALLER_USINE') {
      this.tenterEntreeParking();
    } else if (this.etat === 'RETOUR_MAISON') {
      this.etat = 'REPOS_MAISON';
      this.chronoReposMaison = 0;
      this.itineraireBrut = [];
      this.itineraire = [];
      this.etapesManoeuvreParking = [];
      this.indexEtapeManoeuvre = 0;
      this.dernierePlaceStationnee = null;
      this.usineCible = null;
      this.indicePlaceParking = null;
      this.estGareeNezDedans = true;
      this.enSortieReculGarage = false;
      this.synchroniserPositionAuGarage();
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
  public idUsineLiee: number | null;
  public readonly voitures: Voiture[];

  constructor(
    id: string,
    x: number,
    y: number,
    couleur: CouleurReseau,
    caseSortie: CoordonneesGrille,
    idUsineLiee: number | null = null,
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.couleur = couleur;
    this.caseSortie = caseSortie;
    this.idUsineLiee = idUsineLiee;
    this.voitures = [];

    for (let i = 0; i < CONFIG_ENTITES.voituresParMaison; i += 1) {
      this.voitures.push(new Voiture(`${id}_v${i + 1}`, couleur, this, i));
    }
  }

  public obtenirAngleSortie(): number {
    return Math.atan2(this.caseSortie.y - this.y, this.caseSortie.x - this.x);
  }

  public obtenirPositionPlaceGarage(indicePlace: number): CoordonneesGrille {
    const angle = this.obtenirAngleSortie();
    const cosAngle = Math.cos(angle);
    const sinAngle = Math.sin(angle);
    let signeLateral = -1;
    if (indicePlace % CONFIG_RENDU.diviseurDemiCase === 1) {
      signeLateral = 1;
    }
    const lx = CONFIG_ENTITES.decalageLongitudinalGarageMaisonCases;
    const ly = signeLateral * CONFIG_ENTITES.decalageLateralGarageMaisonCases;
    return {
      x: this.x + lx * cosAngle - ly * sinAngle,
      y: this.y + lx * sinAngle + ly * cosAngle,
    };
  }

  public obtenirPositionSeuilGarage(indicePlace: number): CoordonneesGrille {
    const angle = this.obtenirAngleSortie();
    const cosAngle = Math.cos(angle);
    const sinAngle = Math.sin(angle);
    let signeLateral = -1;
    if (indicePlace % CONFIG_RENDU.diviseurDemiCase === 1) {
      signeLateral = 1;
    }
    const lx = CONFIG_ENTITES.decalageSeuilEntreeGarageCases;
    const ly = signeLateral * CONFIG_ENTITES.decalageLateralGarageMaisonCases;
    return {
      x: this.x + lx * cosAngle - ly * sinAngle,
      y: this.y + lx * sinAngle + ly * cosAngle,
    };
  }

  public obtenirNombreVoituresAuGarage(): number {
    let total = 0;
    for (const voiture of this.voitures) {
      if (voiture.estAuGarage()) {
        total += 1;
      }
    }
    return total;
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
