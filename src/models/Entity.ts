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
      if (
        this.indexEtape >= 0 &&
        this.indexEtape < this.itineraire.length &&
        this.itineraire[this.indexEtape].estSurAnneauRondPoint
      ) {
        return false;
      }
      return true;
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
          });
        }
      } else {
        points.push({
          x: courante.x,
          y: courante.y,
          caseGrille: courante,
          estSurAnneauRondPoint: false,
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
      return;
    }

    if (this.etat === 'REPOS_MAISON') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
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
      this.tenterEntreeParking();
      return;
    }

    if (this.etat === 'MANOEUVRE_ENTREE_PARKING') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
      this.mettreAJourManoeuvreEntree(dtSecondes);
      return;
    }

    if (this.etat === 'A_L_USINE') {
      this.reinitialiserSegmentAutoroute();
      this.chronoAttenteIntersection = 0;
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
      this.mettreAJourManoeuvreSortie(dtSecondes, grille);
      return;
    }

    if (
      this.itineraire.length === this.itineraireBrut.length &&
      this.itineraireBrut.length > 2
    ) {
      for (const c of this.itineraireBrut) {
        if (grille.estRondPoint(c.x, c.y)) {
          this.itineraire = this.construireItineraireDetaille(
            this.itineraireBrut,
            grille,
          );
          break;
        }
      }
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

      const vitesseAutoroute =
        CONFIG_ENTITES.vitesseVoitureCasesParSec *
        CONFIG_INFRASTRUCTURES.multiplicateurVitesseAutoroute;
      this.progressionAutoroute +=
        (vitesseAutoroute * dtSecondes) /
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
      this.x = pointCourbe.x;
      this.y = pointCourbe.y;
      this.dirX = pointCourbe.dirX;
      this.dirY = pointCourbe.dirY;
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

    if (this.doitSArreterAuFeu(grille, cible.caseGrille, distance)) {
      return;
    }

    let facteurTrafic = 1;
    if (
      !cible.estSurAnneauRondPoint &&
      !grille.estRondPoint(cible.caseGrille.x, cible.caseGrille.y)
    ) {
      facteurTrafic = this.calculerFacteurTrafic(toutesLesVoitures);
    }

    const facteurIntersection = this.calculerFacteurIntersection(
      grille,
      cible,
      distance,
      toutesLesVoitures,
      dtSecondes,
    );
    const facteurVitesse = Math.min(facteurTrafic, facteurIntersection);

    const vitesse = CONFIG_ENTITES.vitesseVoitureCasesParSec;
    const deplacement = vitesse * facteurVitesse * dtSecondes;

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
    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      const vx = cible.x - this.x;
      const vy = cible.y - this.y;
      const produitApproche = (vx * this.dirX + vy * this.dirY) / distance;
      if (produitApproche < CONFIG_INFRASTRUCTURES.seuilApprocheCapteurFeu) {
        return false;
      }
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
        this.usineCible.livrerDemande();
        this.etat = 'A_L_USINE';
        this.chronoArretUsine = 0;
      }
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

  private calculerFacteurIntersection(
    grille: Grille,
    cible: PointItineraireVoiture,
    distanceCible: number,
    toutesLesVoitures: readonly Voiture[],
    dtSecondes: number,
  ): number {
    if (
      cible.estSurAnneauRondPoint ||
      grille.estRondPoint(cible.caseGrille.x, cible.caseGrille.y)
    ) {
      this.chronoAttenteIntersection = 0;
      return CONFIG_ENTITES.facteurVitesseRondPoint;
    }

    if (
      grille.obtenirFeuCirculation(cible.caseGrille.x, cible.caseGrille.y) !==
      null
    ) {
      this.chronoAttenteIntersection = 0;
      return CONFIG_ENTITES.facteurVitesseFeuVert;
    }

    let caseIntersection: CoordonneesGrille | null = null;
    let distanceAuCentre = 0;

    if (
      distanceCible <= CONFIG_ENTITES.distanceApprocheIntersectionCases &&
      grille.estIntersectionNonRegulee(cible.caseGrille.x, cible.caseGrille.y)
    ) {
      caseIntersection = cible.caseGrille;
      distanceAuCentre = distanceCible;
    } else {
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
      this.chronoAttenteIntersection = 0;
      return 1;
    }

    const rayonEngagement =
      CONFIG_ENTITES.rayonConflitIntersectionCases *
      CONFIG_ENTITES.facteurRayonEngagementIntersection;

    if (
      distanceAuCentre > rayonEngagement &&
      this.aConflitTraverseeIntersection(
        caseIntersection,
        distanceAuCentre,
        toutesLesVoitures,
      )
    ) {
      if (
        this.chronoAttenteIntersection <
        CONFIG_ENTITES.dureeMaxArretConflitIntersectionSec
      ) {
        this.chronoAttenteIntersection += dtSecondes;
        return 0;
      }
      return CONFIG_ENTITES.facteurRalentissementIntersection;
    }

    this.chronoAttenteIntersection = 0;
    return CONFIG_ENTITES.facteurRalentissementIntersection;
  }

  private aConflitTraverseeIntersection(
    caseIntersection: CoordonneesGrille,
    distanceAuCentre: number,
    toutesLesVoitures: readonly Voiture[],
  ): boolean {
    for (const autre of toutesLesVoitures) {
      if (autre === this) {
        continue;
      }
      if (!autre.estSurVoieRoutiere() || autre.surAutoroute) {
        continue;
      }

      const alignementBranches = Math.abs(
        this.dirX * autre.dirX + this.dirY * autre.dirY,
      );
      if (
        alignementBranches >= CONFIG_ENTITES.seuilConflitBrancheIntersection
      ) {
        continue;
      }

      const distAutre = Math.hypot(
        autre.x - caseIntersection.x,
        autre.y - caseIntersection.y,
      );
      if (distAutre > CONFIG_ENTITES.rayonConflitIntersectionCases) {
        continue;
      }

      if (
        distAutre < distanceAuCentre ||
        (distAutre === distanceAuCentre && autre.id < this.id)
      ) {
        return true;
      }
    }

    return false;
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
    this.chronoAttenteIntersection = 0;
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
