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
  readonly enAttentePriorite: boolean;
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
  private chronoAttenteIntersection: number;

  constructor(id: string, couleur: CouleurReseau, maisonOrigine: Maison) {
    this.id = id;
    this.couleur = couleur;
    this.maisonOrigine = maisonOrigine;
    this.x = maisonOrigine.x;
    this.y = maisonOrigine.y;
    this.dirX = 1;
    this.dirY = 0;
    this.vitesseActuelle = 0;
    this.angleActuel = 0;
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
    this.chronoAttenteIntersection = 0;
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

  public estEnCirculation(): boolean {
    return (
      this.etat === 'ALLER_USINE' ||
      this.etat === 'RETOUR_MAISON' ||
      this.etat === 'ATTENTE_PARKING'
    );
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
    this.x = this.maisonOrigine.x;
    this.y = this.maisonOrigine.y;
    this.reinitialiserSegmentAutoroute();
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
    this.angleActuel = Math.atan2(this.dirY, this.dirX);
    this.etat = 'ALLER_USINE';
    this.chronoArretUsine = 0;
    this.chronoAttenteIntersection = 0;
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

        let virageLisse = false;
        if (!sautAutorouteAdj && !adjacentRondPoint) {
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

    return points;
  }

  private reinitialiserSegmentAutoroute(): void {
    this.surAutoroute = false;
    this.progressionAutoroute = 0;
    this.segmentAutorouteActif = null;
  }

  public mettreAJour(
    dtSecondes: number,
    toutesLesVoitures: readonly Voiture[],
    grille: Grille,
  ): void {
    if (this.etat === 'A_LA_MAISON') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
      this.vitesseActuelle = 0;
      return;
    }

    if (this.etat === 'REPOS_MAISON') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
      this.vitesseActuelle = 0;
      this.chronoReposMaison += dtSecondes;
      if (this.chronoReposMaison >= CONFIG_ENTITES.dureeReposMaisonSec) {
        this.chronoReposMaison = 0;
        this.etat = 'A_LA_MAISON';
      }
      return;
    }

    if (this.etat === 'ATTENTE_PARKING') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
      this.vitesseActuelle = 0;
      this.tenterEntreeParking();
      return;
    }

    if (this.etat === 'MANOEUVRE_ENTREE_PARKING') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
      this.vitesseActuelle = CONFIG_PARKING_USINE.vitesseManoeuvreCasesParSec;
      this.mettreAJourManoeuvreEntree(dtSecondes);
      return;
    }

    if (this.etat === 'A_L_USINE') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
      this.vitesseActuelle = 0;
      this.chronoArretUsine += dtSecondes;
      if (this.chronoArretUsine >= CONFIG_ENTITES.dureeArretUsineSec) {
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
      this.chronoAttenteIntersection = 0;
      this.vitesseActuelle = CONFIG_PARKING_USINE.vitesseManoeuvreCasesParSec;
      this.mettreAJourManoeuvreSortie(dtSecondes, grille);
      return;
    }

    if (this.itineraireDoitIntegrerRondPoint(grille)) {
      this.itineraire = this.construireItineraireDetaille(
        this.itineraireBrut,
        grille,
      );
    }

    this.mettreAJourDeplacementRoute(dtSecondes, toutesLesVoitures, grille);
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
    toutesLesVoitures: readonly Voiture[],
    grille: Grille,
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
      this.chronoAttenteIntersection = 0;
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
      const suiviAutoroute = this.calculerContrainteSuiviFile(
        toutesLesVoitures,
        vitesseMaxAutoroute,
      );
      this.mettreAJourVitesseProgressive(
        suiviAutoroute.vitesseCible,
        dtSecondes,
      );

      let pasAutoroute =
        (this.vitesseActuelle * dtSecondes) /
        this.segmentAutorouteActif.longueurApprocheeCases;
      if (
        suiviAutoroute.distanceArretStrict !== null &&
        suiviAutoroute.distanceArretStrict <= CONFIG_ENTITES.seuilDistanceNulle &&
        suiviAutoroute.vitesseCible <= 0
      ) {
        this.vitesseActuelle = 0;
        pasAutoroute = 0;
      }
      this.progressionAutoroute += pasAutoroute;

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

    const contrainteSuivi = this.calculerContrainteSuiviFile(
      toutesLesVoitures,
      vitesseMax,
    );
    const contrainteFeu = this.evaluerContrainteFeu(
      grille,
      prochainesCases,
      vitesseMax,
    );
    const contrainteRondPoint = this.evaluerContrainteRondPoint(
      grille,
      prochainesCases,
      toutesLesVoitures,
      vitesseMax,
    );
    const contrainteIntersection = this.evaluerContrainteIntersectionNonRegulee(
      grille,
      prochainesCases,
      toutesLesVoitures,
      vitesseMax,
    );
    const contrainteAntiGridlock = this.evaluerContrainteAntiGridlock(
      grille,
      prochainesCases,
      toutesLesVoitures,
      vitesseMax,
    );

    const enAttentePriorite =
      contrainteRondPoint.enAttentePriorite ||
      contrainteIntersection.enAttentePriorite ||
      contrainteAntiGridlock.enAttentePriorite;
    if (enAttentePriorite) {
      this.chronoAttenteIntersection += dtSecondes;
    } else {
      this.chronoAttenteIntersection = 0;
    }

    const vitesseCible = Math.min(
      contrainteSuivi.vitesseCible,
      contrainteFeu.vitesseCible,
      contrainteRondPoint.vitesseCible,
      contrainteIntersection.vitesseCible,
      contrainteAntiGridlock.vitesseCible,
    );

    const distancesStrictes = [
      contrainteSuivi.distanceArretStrict,
      contrainteFeu.distanceArretStrict,
      contrainteRondPoint.distanceArretStrict,
      contrainteIntersection.distanceArretStrict,
      contrainteAntiGridlock.distanceArretStrict,
    ];
    let distanceArretStrict: number | null = null;
    for (const d of distancesStrictes) {
      if (d !== null) {
        if (distanceArretStrict === null || d < distanceArretStrict) {
          distanceArretStrict = d;
        }
      }
    }

    this.mettreAJourVitesseProgressive(vitesseCible, dtSecondes);

    let deplacement = this.vitesseActuelle * dtSecondes;
    if (distanceArretStrict !== null) {
      deplacement = Math.min(deplacement, Math.max(0, distanceArretStrict));
      if (
        distanceArretStrict <= CONFIG_ENTITES.seuilDistanceNulle &&
        vitesseCible <= 0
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

    this.interpolerAngleVers(Math.atan2(this.dirY, this.dirX), dtSecondes);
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

    this.etapesManoeuvreParking = [
      { x: ancrage.x, y: yAllee },
      { x: place.x, y: yAllee },
      { x: place.x, y: place.y },
    ];
    this.indexEtapeManoeuvre = 0;
    this.etat = 'MANOEUVRE_ENTREE_PARKING';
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

    if (this.indexEtapeManoeuvre >= this.etapesManoeuvreParking.length) {
      this.dirX = Math.cos(CONFIG_PARKING_USINE.angleOrientationRad);
      this.dirY = Math.sin(CONFIG_PARKING_USINE.angleOrientationRad);
      this.angleActuel = CONFIG_PARKING_USINE.angleOrientationRad;
      this.vitesseActuelle = 0;
      this.usineCible.livrerDemande();
      this.etat = 'A_L_USINE';
      this.chronoArretUsine = 0;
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
        this.dirX = Math.cos(CONFIG_PARKING_USINE.angleOrientationRad);
        this.dirY = Math.sin(CONFIG_PARKING_USINE.angleOrientationRad);
        this.angleActuel = CONFIG_PARKING_USINE.angleOrientationRad;
        this.vitesseActuelle = 0;
        this.usineCible.livrerDemande();
        this.etat = 'A_L_USINE';
        this.chronoArretUsine = 0;
      }
      return;
    }

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
      this.interpolerAngleVers(Math.atan2(this.dirY, this.dirX), dtSecondes);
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

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
      this.interpolerAngleVers(Math.atan2(this.dirY, this.dirX), dtSecondes);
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

  private calculerContrainteSuiviFile(
    toutesLesVoitures: readonly Voiture[],
    vitesseMax: number,
  ): ContrainteDeplacement {
    let vitesseCible = vitesseMax;
    let distanceArretStrict: number | null = null;

    for (const autre of toutesLesVoitures) {
      if (autre === this) {
        continue;
      }
      if (autre.surAutoroute !== this.surAutoroute) {
        continue;
      }
      if (!autre.estEnCirculation()) {
        continue;
      }
      if (!this.surAutoroute && autre.estSurAnneauRondPoint() !== this.estSurAnneauRondPoint()) {
        if (!autre.estSurVoieRoutiere() && !this.estSurAnneauRondPoint()) {
          continue;
        }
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
      if (ecartLateral > CONFIG_ENTITES.rayonCouloirSuiviCases) {
        continue;
      }

      if (projectionAvant <= CONFIG_ENTITES.distanceSecuriteVoitureCases) {
        return {
          vitesseCible: 0,
          distanceArretStrict: 0,
          enAttentePriorite: false,
        };
      }

      if (projectionAvant < CONFIG_ENTITES.distanceAnticipationSuiviCases) {
        const plage =
          CONFIG_ENTITES.distanceAnticipationSuiviCases -
          CONFIG_ENTITES.distanceSecuriteVoitureCases;
        let ratio = 1;
        if (plage > CONFIG_ENTITES.seuilDistanceNulle) {
          ratio =
            (projectionAvant - CONFIG_ENTITES.distanceSecuriteVoitureCases) /
            plage;
        }
        const vitesseFile =
          autre.vitesseActuelle * CONFIG_ENTITES.facteurSuiviVitessePrecedent;
        const vitesseAdaptee = vitesseFile + (vitesseMax - vitesseFile) * ratio;
        vitesseCible = Math.min(vitesseCible, vitesseAdaptee);

        const margeArret = Math.max(
          0,
          projectionAvant - CONFIG_ENTITES.distanceSecuriteVoitureCases,
        );
        if (distanceArretStrict === null || margeArret < distanceArretStrict) {
          distanceArretStrict = margeArret;
        }
      }
    }

    return {
      vitesseCible,
      distanceArretStrict,
      enAttentePriorite: false,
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
          enAttentePriorite: false,
        };
      }

      if (distFeu <= CONFIG_INFRASTRUCTURES.distanceEngagementFeuCases) {
        return {
          vitesseCible: vitesseMax * CONFIG_ENTITES.facteurVitesseFeuVert,
          distanceArretStrict: null,
          enAttentePriorite: false,
        };
      }

      if (distFeu <= CONFIG_INFRASTRUCTURES.distanceArretFeuCases) {
        return {
          vitesseCible: 0,
          distanceArretStrict: 0,
          enAttentePriorite: false,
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
        enAttentePriorite: false,
      };
    }

    return {
      vitesseCible: vitesseMax,
      distanceArretStrict: null,
      enAttentePriorite: false,
    };
  }

  private evaluerContrainteRondPoint(
    grille: Grille,
    prochainesCases: readonly CoordonneesGrille[],
    toutesLesVoitures: readonly Voiture[],
    vitesseMax: number,
  ): ContrainteDeplacement {
    if (this.estSurAnneauRondPoint()) {
      return {
        vitesseCible: vitesseMax * CONFIG_ENTITES.facteurVitesseRondPoint,
        distanceArretStrict: null,
        enAttentePriorite: false,
      };
    }

    for (const c of prochainesCases) {
      if (!grille.estRondPoint(c.x, c.y)) {
        continue;
      }
      const distRp = Math.hypot(c.x - this.x, c.y - this.y);
      if (distRp > CONFIG_INFRASTRUCTURES.distanceApprocheRondPointCases) {
        continue;
      }
      if (distRp <= CONFIG_ENTITES.rayonTrajectoireRondPointCases) {
        return {
          vitesseCible: vitesseMax * CONFIG_ENTITES.facteurVitesseRondPoint,
          distanceArretStrict: null,
          enAttentePriorite: false,
        };
      }

      if (
        this.chronoAttenteIntersection <
          CONFIG_INFRASTRUCTURES.delaiMaxPrioriteSec &&
        this.aTraficPrioritaireSurAnneau(c, toutesLesVoitures)
      ) {
        if (
          distRp <= CONFIG_INFRASTRUCTURES.distanceArretEntreeRondPointCases
        ) {
          return {
            vitesseCible: 0,
            distanceArretStrict: 0,
            enAttentePriorite: true,
          };
        }
        const plage =
          CONFIG_INFRASTRUCTURES.distanceApprocheRondPointCases -
          CONFIG_INFRASTRUCTURES.distanceArretEntreeRondPointCases;
        let ratio = 0;
        if (plage > CONFIG_ENTITES.seuilDistanceNulle) {
          ratio =
            (distRp -
              CONFIG_INFRASTRUCTURES.distanceArretEntreeRondPointCases) /
            plage;
        }
        return {
          vitesseCible: vitesseMax * ratio,
          distanceArretStrict: Math.max(
            0,
            distRp - CONFIG_INFRASTRUCTURES.distanceArretEntreeRondPointCases,
          ),
          enAttentePriorite: true,
        };
      }
    }

    return {
      vitesseCible: vitesseMax,
      distanceArretStrict: null,
      enAttentePriorite: false,
    };
  }

  private aTraficPrioritaireSurAnneau(
    centreRp: CoordonneesGrille,
    toutesLesVoitures: readonly Voiture[],
  ): boolean {
    const angleEntree = Math.atan2(this.y - centreRp.y, this.x - centreRp.x);
    const rayonMaxDetection =
      CONFIG_ENTITES.rayonTrajectoireRondPointCases +
      CONFIG_INFRASTRUCTURES.margeRayonAnneauDetectionCases;

    for (const autre of toutesLesVoitures) {
      if (autre === this || !autre.estEnCirculation() || autre.surAutoroute) {
        continue;
      }
      if (!autre.estSurAnneauRondPoint()) {
        continue;
      }
      const distCentre = Math.hypot(
        autre.x - centreRp.x,
        autre.y - centreRp.y,
      );
      if (distCentre > rayonMaxDetection) {
        continue;
      }

      const angleAutre = Math.atan2(
        autre.y - centreRp.y,
        autre.x - centreRp.x,
      );
      let deltaAmont =
        (angleEntree - angleAutre) * CONFIG_ENTITES.sensCirculationRondPoint;
      while (deltaAmont < 0) {
        deltaAmont += CONFIG_ENTITES.angleTourCompletRad;
      }
      while (deltaAmont >= CONFIG_ENTITES.angleTourCompletRad) {
        deltaAmont -= CONFIG_ENTITES.angleTourCompletRad;
      }

      if (
        deltaAmont <= CONFIG_INFRASTRUCTURES.angleConflitInsertionRondPointRad
      ) {
        return true;
      }
    }

    return false;
  }

  private evaluerContrainteIntersectionNonRegulee(
    grille: Grille,
    prochainesCases: readonly CoordonneesGrille[],
    toutesLesVoitures: readonly Voiture[],
    vitesseMax: number,
  ): ContrainteDeplacement {
    let caseIntersection: CoordonneesGrille | null = null;
    let distanceAuCentre = 0;

    for (const c of prochainesCases) {
      if (!grille.estIntersectionNonRegulee(c.x, c.y)) {
        continue;
      }
      const distC = Math.hypot(c.x - this.x, c.y - this.y);
      if (distC <= CONFIG_ENTITES.distanceApprocheIntersectionCases) {
        caseIntersection = c;
        distanceAuCentre = distC;
        break;
      }
    }

    if (caseIntersection === null) {
      const caseCourante: CoordonneesGrille = {
        x: Math.round(this.x),
        y: Math.round(this.y),
      };
      if (grille.estIntersectionNonRegulee(caseCourante.x, caseCourante.y)) {
        const distCourante = Math.hypot(
          caseCourante.x - this.x,
          caseCourante.y - this.y,
        );
        if (
          distCourante <= CONFIG_ENTITES.distanceApprocheIntersectionCases
        ) {
          caseIntersection = caseCourante;
          distanceAuCentre = distCourante;
        }
      }
    }

    if (caseIntersection === null) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
        enAttentePriorite: false,
      };
    }

    const vitesseRalentie =
      vitesseMax * CONFIG_ENTITES.facteurRalentissementIntersection;
    const rayonEngagement =
      CONFIG_ENTITES.rayonConflitIntersectionCases *
      CONFIG_ENTITES.facteurRayonEngagementIntersection;

    if (
      distanceAuCentre > rayonEngagement &&
      this.chronoAttenteIntersection <
        CONFIG_INFRASTRUCTURES.delaiMaxPrioriteSec &&
      this.aConflitPrioriteDroiteOuTraversee(
        caseIntersection,
        distanceAuCentre,
        toutesLesVoitures,
      )
    ) {
      const distArret = CONFIG_INFRASTRUCTURES.distanceArretIntersectionCases;
      if (distanceAuCentre <= distArret) {
        return {
          vitesseCible: 0,
          distanceArretStrict: 0,
          enAttentePriorite: true,
        };
      }
      const plage =
        CONFIG_ENTITES.distanceApprocheIntersectionCases - distArret;
      let ratio = 0;
      if (plage > CONFIG_ENTITES.seuilDistanceNulle) {
        ratio = (distanceAuCentre - distArret) / plage;
      }
      return {
        vitesseCible: vitesseRalentie * ratio,
        distanceArretStrict: Math.max(0, distanceAuCentre - distArret),
        enAttentePriorite: true,
      };
    }

    return {
      vitesseCible: vitesseRalentie,
      distanceArretStrict: null,
      enAttentePriorite: false,
    };
  }

  private aConflitPrioriteDroiteOuTraversee(
    caseIntersection: CoordonneesGrille,
    distanceAuCentre: number,
    toutesLesVoitures: readonly Voiture[],
  ): boolean {
    const droiteX = -this.dirY;
    const droiteY = this.dirX;
    const seuilDepartageSec =
      CONFIG_INFRASTRUCTURES.delaiMaxPrioriteSec *
      CONFIG_INFRASTRUCTURES.facteurDepartageDelaiPriorite;

    for (const autre of toutesLesVoitures) {
      if (autre === this || !autre.estEnCirculation() || autre.surAutoroute) {
        continue;
      }

      const relX = autre.x - caseIntersection.x;
      const relY = autre.y - caseIntersection.y;
      const distAutre = Math.hypot(relX, relY);

      const alignementBranches = Math.abs(
        this.dirX * autre.dirX + this.dirY * autre.dirY,
      );
      if (
        alignementBranches < CONFIG_ENTITES.seuilConflitBrancheIntersection &&
        distAutre <= CONFIG_ENTITES.rayonConflitIntersectionCases
      ) {
        if (
          distAutre < distanceAuCentre ||
          (distAutre === distanceAuCentre && autre.id < this.id)
        ) {
          return true;
        }
      }

      if (
        distAutre > CONFIG_ENTITES.seuilDistanceNulle &&
        distAutre <=
          CONFIG_INFRASTRUCTURES.distanceDetectionPrioriteDroiteCases
      ) {
        const ux = relX / distAutre;
        const uy = relY / distAutre;
        const surBrancheDroite = ux * droiteX + uy * droiteY;
        const approcheCentre = -ux * autre.dirX - uy * autre.dirY;

        if (
          surBrancheDroite >=
            CONFIG_INFRASTRUCTURES.seuilAlignementBrancheDroite &&
          approcheCentre >= CONFIG_INFRASTRUCTURES.seuilApprocheBrancheDroite
        ) {
          if (
            this.chronoAttenteIntersection >= seuilDepartageSec &&
            autre.vitesseActuelle <= CONFIG_ENTITES.seuilVitesseArret
          ) {
            if (autre.id < this.id) {
              return true;
            }
          } else {
            return true;
          }
        }
      }
    }

    return false;
  }

  private evaluerContrainteAntiGridlock(
    grille: Grille,
    prochainesCases: readonly CoordonneesGrille[],
    toutesLesVoitures: readonly Voiture[],
    vitesseMax: number,
  ): ContrainteDeplacement {
    let noeudCible: CoordonneesGrille | null = null;
    for (const c of prochainesCases) {
      if (grille.estNoeudCarrefourOuRondPoint(c.x, c.y)) {
        noeudCible = c;
        break;
      }
    }

    if (noeudCible === null) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
        enAttentePriorite: false,
      };
    }

    const distNoeud = Math.hypot(noeudCible.x - this.x, noeudCible.y - this.y);
    const rayonEngagement =
      CONFIG_ENTITES.rayonConflitIntersectionCases *
      CONFIG_ENTITES.facteurRayonEngagementIntersection;
    if (
      distNoeud <= rayonEngagement ||
      distNoeud > CONFIG_INFRASTRUCTURES.distanceApprocheRondPointCases
    ) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
        enAttentePriorite: false,
      };
    }

    const caseSortieImmediate = this.trouverCaseSortieApresNoeud(noeudCible);
    if (
      caseSortieImmediate === null ||
      !grille.estCaseRoutiere(caseSortieImmediate.x, caseSortieImmediate.y)
    ) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
        enAttentePriorite: false,
      };
    }

    if (
      this.chronoAttenteIntersection >=
      CONFIG_INFRASTRUCTURES.delaiMaxAntiGridlockSec
    ) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
        enAttentePriorite: false,
      };
    }

    const sx = caseSortieImmediate.x - noeudCible.x;
    const sy = caseSortieImmediate.y - noeudCible.y;
    const normSortie = Math.hypot(sx, sy);

    let sortieBloquee = false;
    for (const autre of toutesLesVoitures) {
      if (autre === this || !autre.estEnCirculation() || autre.surAutoroute) {
        continue;
      }
      if (autre.vitesseActuelle > CONFIG_ENTITES.seuilVitesseArret) {
        continue;
      }
      const distSortie = Math.hypot(
        autre.x - caseSortieImmediate.x,
        autre.y - caseSortieImmediate.y,
      );
      if (
        distSortie >
        CONFIG_INFRASTRUCTURES.rayonSaturationSortieCarrefourCases
      ) {
        continue;
      }

      if (normSortie > CONFIG_ENTITES.seuilDistanceNulle) {
        const alignSortie =
          (sx / normSortie) * autre.dirX + (sy / normSortie) * autre.dirY;
        if (
          alignSortie >= CONFIG_INFRASTRUCTURES.seuilAlignementSortieCarrefour
        ) {
          sortieBloquee = true;
          break;
        }
      } else {
        sortieBloquee = true;
        break;
      }
    }

    if (!sortieBloquee) {
      return {
        vitesseCible: vitesseMax,
        distanceArretStrict: null,
        enAttentePriorite: false,
      };
    }

    let distArret: number = CONFIG_INFRASTRUCTURES.distanceArretIntersectionCases;
    if (grille.estRondPoint(noeudCible.x, noeudCible.y)) {
      distArret = CONFIG_INFRASTRUCTURES.distanceArretEntreeRondPointCases;
    }

    if (distNoeud <= distArret) {
      return {
        vitesseCible: 0,
        distanceArretStrict: 0,
        enAttentePriorite: true,
      };
    }

    const plage =
      CONFIG_INFRASTRUCTURES.distanceApprocheRondPointCases - distArret;
    let ratio = 0;
    if (plage > CONFIG_ENTITES.seuilDistanceNulle) {
      ratio = (distNoeud - distArret) / plage;
    }
    return {
      vitesseCible: vitesseMax * ratio,
      distanceArretStrict: Math.max(0, distNoeud - distArret),
      enAttentePriorite: true,
    };
  }

  private trouverCaseSortieApresNoeud(
    noeud: CoordonneesGrille,
  ): CoordonneesGrille | null {
    let apresNoeud = false;
    for (let i = this.indexEtape; i < this.itineraire.length; i += 1) {
      const c = this.itineraire[i].caseGrille;
      if (c.x === noeud.x && c.y === noeud.y) {
        apresNoeud = true;
      } else if (apresNoeud) {
        return c;
      }
    }
    return null;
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
    this.vitesseActuelle = 0;
    this.etat = 'RETOUR_MAISON';
  }

  private finaliserTrajetRoute(): void {
    this.reinitialiserSegmentAutoroute();
    this.chronoAttenteIntersection = 0;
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
