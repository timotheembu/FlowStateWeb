import {
  CASE_MAISON,
  CASE_PARKING,
  CASE_USINE,
  CONFIG_CONTROLES,
  OutilEdition,
} from '../config';
import { Maison, Usine } from '../models/Entity';
import { CoordonneesGrille, Grille } from '../models/Grid';
import {
  ExtremitePoigneeAutoroute,
  PixiRenderer,
} from '../views/PixiRenderer';

interface EtatDeplacementAutoroute {
  readonly idAutoroute: string;
  readonly extremite: ExtremitePoigneeAutoroute;
  readonly departInitial: CoordonneesGrille;
  readonly arriveeInitiale: CoordonneesGrille;
  readonly caseSaisieInitiale: CoordonneesGrille;
  nouveauDepart: CoordonneesGrille;
  nouvelleArrivee: CoordonneesGrille;
}

/**
 * Contrôleur des entrées clavier et souris :
 * basculement Mode Édition [E], Pause [Espace], sélection d'outils [1-5],
 * tracé fluide (angles droits et diagonales par rayon centré), réorientation,
 * glisser-déposer avec aperçu en direct et déplacement des autoroutes.
 */
export class InputHandler {
  private grille: Grille;
  private readonly rendu: PixiRenderer;
  private maisons: readonly Maison[];
  private usines: readonly Usine[];
  private readonly surChangementReseau: () => void;
  private readonly surBasculePause?: () => void;
  private readonly surVitesseNormale?: () => void;
  private readonly surBasculeVitesseRapide?: () => void;
  private surVitesseX3?: () => void;
  private surPoseRoute?: (indexPasContinu: number) => void;
  private surSuppressionRoute?: () => void;
  private surPoseEquipement?: () => void;
  private surActionGomme?: () => void;
  private estPointSurDockOutils?: (clientX: number, clientY: number) => boolean;
  private surBasculeInspectionBonus?: () => void;
  private surChangementOutil?: (outil: OutilEdition) => void;

  private modeEdition: boolean;
  private editionVerrouillee: boolean;
  private editionVerrouilleePause: boolean;
  private actifEnPartie: boolean;
  private outilActif: OutilEdition;
  private enTrainDeTracer: boolean;
  private enTrainDeGommer: boolean;
  private enTrainDeGlisserRondPoint: boolean;
  private enTrainDeGlisserFeu: boolean;
  private enTrainDeGlisserAutorouteDepuisDock: boolean;
  private enTrainDeTracerAutoroute: boolean;
  private departGlissementDockX: number;
  private departGlissementDockY: number;
  private aQuitteDockPendantGlissement: boolean;
  private autorouteEnDeplacement: EtatDeplacementAutoroute | null;
  private batimentEnReorientation: CoordonneesGrille | null;
  private departAutoroute: CoordonneesGrille | null;
  private historiqueTrace: CoordonneesGrille[];

  constructor(
    grille: Grille,
    rendu: PixiRenderer,
    maisons: readonly Maison[],
    usines: readonly Usine[],
    surChangementReseau: () => void,
    surBasculePause?: () => void,
    surVitesseNormale?: () => void,
    surBasculeVitesseRapide?: () => void,
  ) {
    this.grille = grille;
    this.rendu = rendu;
    this.maisons = maisons;
    this.usines = usines;
    this.surChangementReseau = surChangementReseau;
    this.surBasculePause = surBasculePause;
    this.surVitesseNormale = surVitesseNormale;
    this.surBasculeVitesseRapide = surBasculeVitesseRapide;

    this.modeEdition = CONFIG_CONTROLES.modeEditionInitial;
    this.editionVerrouillee = false;
    this.editionVerrouilleePause = false;
    this.actifEnPartie = false;
    this.outilActif = 'ROUTE';
    this.enTrainDeTracer = false;
    this.enTrainDeGommer = false;
    this.enTrainDeGlisserRondPoint = false;
    this.enTrainDeGlisserFeu = false;
    this.enTrainDeGlisserAutorouteDepuisDock = false;
    this.enTrainDeTracerAutoroute = false;
    this.departGlissementDockX = 0;
    this.departGlissementDockY = 0;
    this.aQuitteDockPendantGlissement = false;
    this.autorouteEnDeplacement = null;
    this.batimentEnReorientation = null;
    this.departAutoroute = null;
    this.historiqueTrace = [];

    this.rendu.definirModeEdition(this.modeEdition);
    this.attacherEvenements();
  }

  public definirDetecteurDockOutils(
    detecteur: (clientX: number, clientY: number) => boolean,
  ): void {
    this.estPointSurDockOutils = detecteur;
  }

  public definirEditionVerrouillee(verrouille: boolean): void {
    this.editionVerrouillee = verrouille;
    if (verrouille) {
      this.reinitialiserGestes();
      this.rendu.effacerTousLesApercus();
    }
  }

  public definirEditionVerrouilleePause(verrouille: boolean): void {
    if (this.editionVerrouilleePause === verrouille) {
      return;
    }
    this.editionVerrouilleePause = verrouille;
    if (verrouille) {
      this.reinitialiserGestes();
      this.rendu.effacerTousLesApercus();
    }
  }

  private construireCasesOccupeesParVoitures(): Set<string> {
    const casesOccupees = new Set<string>();
    for (const maison of this.maisons) {
      for (const voiture of maison.voitures) {
        for (const coord of voiture.obtenirCasesOccupeesOuVisees()) {
          casesOccupees.add(`${coord.x},${coord.y}`);
        }
      }
    }
    return casesOccupees;
  }

  private estEditionBloquee(): boolean {
    return this.editionVerrouillee || this.editionVerrouilleePause;
  }

  public definirCallbackInspectionBonus(callback: () => void): void {
    this.surBasculeInspectionBonus = callback;
  }

  public definirCallbackChangementOutil(
    callback: (outil: OutilEdition) => void,
  ): void {
    this.surChangementOutil = callback;
  }

  public definirCallbackVitesseX3(callback: () => void): void {
    this.surVitesseX3 = callback;
  }

  public definirCallbacksActionsReseau(callbacks: {
    readonly surPoseRoute?: (indexPasContinu: number) => void;
    readonly surSuppressionRoute?: () => void;
    readonly surPoseEquipement?: () => void;
    readonly surActionGomme?: () => void;
  }): void {
    this.surPoseRoute = callbacks.surPoseRoute;
    this.surSuppressionRoute = callbacks.surSuppressionRoute;
    this.surPoseEquipement = callbacks.surPoseEquipement;
    this.surActionGomme = callbacks.surActionGomme;
  }

  private aGesteActifEnCours(): boolean {
    return (
      this.enTrainDeTracer ||
      this.enTrainDeGommer ||
      this.enTrainDeGlisserRondPoint ||
      this.enTrainDeGlisserFeu ||
      this.enTrainDeGlisserAutorouteDepuisDock ||
      this.enTrainDeTracerAutoroute ||
      this.autorouteEnDeplacement !== null ||
      this.batimentEnReorientation !== null ||
      this.departAutoroute !== null ||
      this.outilActif !== 'ROUTE'
    );
  }

  public definirContextePartie(
    grille: Grille,
    maisons: readonly Maison[],
    usines: readonly Usine[],
  ): void {
    this.grille = grille;
    this.maisons = maisons;
    this.usines = usines;
    this.modeEdition = CONFIG_CONTROLES.modeEditionInitial;
    this.editionVerrouillee = false;
    this.editionVerrouilleePause = false;
    this.actifEnPartie = true;
    this.outilActif = 'ROUTE';
    this.reinitialiserGestes();
    this.rendu.definirModeEdition(this.modeEdition);
    if (this.surChangementOutil !== undefined) {
      this.surChangementOutil(this.outilActif);
    }
  }

  public definirActifEnPartie(actif: boolean): void {
    this.actifEnPartie = actif;
    if (!actif) {
      this.modeEdition = false;
      this.editionVerrouillee = false;
      this.editionVerrouilleePause = false;
      this.reinitialiserGestes();
      this.rendu.definirModeEdition(false);
    }
  }

  public estModeEdition(): boolean {
    return this.modeEdition;
  }

  public basculerModeEdition(): void {
    if (this.estEditionBloquee()) {
      return;
    }
    this.modeEdition = !this.modeEdition;
    this.reinitialiserGestes();
    this.rendu.definirModeEdition(this.modeEdition);
  }

  public obtenirOutilActif(): OutilEdition {
    return this.outilActif;
  }

  public definirOutilActif(outil: OutilEdition): void {
    if (this.estEditionBloquee()) {
      return;
    }
    this.outilActif = outil;
    if (!this.modeEdition) {
      this.modeEdition = true;
      this.rendu.definirModeEdition(true);
    }
    if (outil !== 'ROND_POINT') {
      this.rendu.definirApercuRondPoint(null);
    }
    if (outil !== 'FEU_CIRCULATION') {
      this.rendu.definirApercuFeu(null);
    }
    if (outil !== 'AUTOROUTE') {
      this.departAutoroute = null;
      this.enTrainDeGlisserAutorouteDepuisDock = false;
      this.enTrainDeTracerAutoroute = false;
      this.rendu.definirApercuAutoroute(null);
    }
    if (this.surChangementOutil !== undefined) {
      this.surChangementOutil(this.outilActif);
    }
  }

  public demarrerGlisserDeposerRondPoint(
    clientX: number,
    clientY: number,
  ): void {
    if (!this.actifEnPartie || this.estEditionBloquee()) {
      return;
    }
    this.definirOutilActif('ROND_POINT');
    this.enTrainDeGlisserRondPoint = true;
    this.initialiserSuiviGlissementDock(clientX, clientY);
    if (this.estSurDock(clientX, clientY)) {
      this.rendu.definirApercuRondPoint(null);
    } else {
      this.mettreAJourApercuRondPointDepuisEcran(clientX, clientY);
    }
  }

  public demarrerGlisserDeposerFeu(clientX: number, clientY: number): void {
    if (!this.actifEnPartie || this.estEditionBloquee()) {
      return;
    }
    this.definirOutilActif('FEU_CIRCULATION');
    this.enTrainDeGlisserFeu = true;
    this.initialiserSuiviGlissementDock(clientX, clientY);
    if (this.estSurDock(clientX, clientY)) {
      this.rendu.definirApercuFeu(null);
    } else {
      this.mettreAJourApercuFeuDepuisEcran(clientX, clientY);
    }
  }

  public demarrerGlisserDeposerAutoroute(
    clientX: number,
    clientY: number,
  ): void {
    if (!this.actifEnPartie || this.estEditionBloquee()) {
      return;
    }
    this.definirOutilActif('AUTOROUTE');
    this.departAutoroute = null;
    this.enTrainDeGlisserAutorouteDepuisDock = true;
    this.initialiserSuiviGlissementDock(clientX, clientY);
    if (this.estSurDock(clientX, clientY)) {
      this.rendu.definirApercuAutoroute(null);
    } else {
      this.mettreAJourApercuAutorouteDepuisEcran(clientX, clientY);
    }
  }

  private initialiserSuiviGlissementDock(
    clientX: number,
    clientY: number,
  ): void {
    this.departGlissementDockX = clientX;
    this.departGlissementDockY = clientY;
    this.aQuitteDockPendantGlissement = !this.estSurDock(clientX, clientY);
  }

  private estSurDock(clientX: number, clientY: number): boolean {
    if (this.estPointSurDockOutils === undefined) {
      return false;
    }
    return this.estPointSurDockOutils(clientX, clientY);
  }

  private aDepasseSeuilGlissementDock(
    clientX: number,
    clientY: number,
  ): boolean {
    if (this.aQuitteDockPendantGlissement) {
      return true;
    }
    const distance = Math.hypot(
      clientX - this.departGlissementDockX,
      clientY - this.departGlissementDockY,
    );
    return distance > CONFIG_CONTROLES.seuilGlissementDockPx;
  }

  private annulerGlissementVersRoute(): void {
    this.reinitialiserGestes();
    this.rendu.effacerTousLesApercus();
    this.definirOutilActif('ROUTE');
  }

  private mettreAJourApercuRondPointDepuisEcran(
    clientX: number,
    clientY: number,
  ): void {
    const cellule = this.rendu.convertirEcranVersGrille(clientX, clientY);
    if (cellule === null) {
      this.rendu.definirApercuRondPoint(null);
      return;
    }
    const valide = this.grille.peutPlacerRondPoint(cellule.x, cellule.y);
    this.rendu.definirApercuRondPoint({
      x: cellule.x,
      y: cellule.y,
      valide,
    });
  }

  private mettreAJourApercuFeuDepuisEcran(
    clientX: number,
    clientY: number,
  ): void {
    const cellule = this.rendu.convertirEcranVersGrille(clientX, clientY);
    if (cellule === null) {
      this.rendu.definirApercuFeu(null);
      return;
    }
    const valide = this.grille.peutPlacerFeuCirculation(cellule.x, cellule.y);
    this.rendu.definirApercuFeu({
      x: cellule.x,
      y: cellule.y,
      valide,
    });
  }

  private mettreAJourApercuAutorouteDepuisEcran(
    clientX: number,
    clientY: number,
  ): void {
    const cellule = this.rendu.convertirEcranVersGrille(clientX, clientY);
    if (cellule === null) {
      if (this.departAutoroute !== null) {
        this.rendu.definirApercuAutoroute({
          depart: this.departAutoroute,
          arrivee: null,
          valide: true,
        });
      } else {
        this.rendu.definirApercuAutoroute(null);
      }
      return;
    }

    if (this.departAutoroute !== null) {
      const memeCase =
        cellule.x === this.departAutoroute.x &&
        cellule.y === this.departAutoroute.y;
      if (memeCase) {
        this.rendu.definirApercuAutoroute({
          depart: this.departAutoroute,
          arrivee: null,
          valide: true,
        });
        return;
      }
      const valide = this.grille.peutPlacerAutoroute(
        this.departAutoroute,
        cellule,
      );
      this.rendu.definirApercuAutoroute({
        depart: this.departAutoroute,
        arrivee: cellule,
        valide,
      });
      return;
    }

    const valideDepart =
      this.grille.obtenirStockAutoroutes() > 0 &&
      this.grille.peutPlacerExtremiteAutoroute(cellule.x, cellule.y);
    this.rendu.definirApercuAutoroute({
      depart: cellule,
      arrivee: null,
      valide: valideDepart,
    });
  }

  private mettreAJourDeplacementAutorouteDepuisEcran(
    clientX: number,
    clientY: number,
  ): void {
    if (this.autorouteEnDeplacement === null) {
      return;
    }
    const cellule = this.rendu.convertirEcranVersGrille(clientX, clientY);
    if (cellule === null) {
      return;
    }

    let nouveauDepart: CoordonneesGrille;
    let nouvelleArrivee: CoordonneesGrille;

    if (this.autorouteEnDeplacement.extremite === 'DEPART') {
      nouveauDepart = cellule;
      nouvelleArrivee = this.autorouteEnDeplacement.arriveeInitiale;
    } else if (this.autorouteEnDeplacement.extremite === 'ARRIVEE') {
      nouveauDepart = this.autorouteEnDeplacement.departInitial;
      nouvelleArrivee = cellule;
    } else {
      const dx = cellule.x - this.autorouteEnDeplacement.caseSaisieInitiale.x;
      const dy = cellule.y - this.autorouteEnDeplacement.caseSaisieInitiale.y;
      nouveauDepart = {
        x: this.autorouteEnDeplacement.departInitial.x + dx,
        y: this.autorouteEnDeplacement.departInitial.y + dy,
      };
      nouvelleArrivee = {
        x: this.autorouteEnDeplacement.arriveeInitiale.x + dx,
        y: this.autorouteEnDeplacement.arriveeInitiale.y + dy,
      };
    }

    this.autorouteEnDeplacement.nouveauDepart = nouveauDepart;
    this.autorouteEnDeplacement.nouvelleArrivee = nouvelleArrivee;

    const valide = this.grille.peutPlacerAutoroute(
      nouveauDepart,
      nouvelleArrivee,
      this.autorouteEnDeplacement.idAutoroute,
    );
    this.rendu.definirApercuAutoroute({
      depart: nouveauDepart,
      arrivee: nouvelleArrivee,
      valide,
    });
  }

  private attacherEvenements(): void {
    const canvas = this.rendu.obtenirCanvas();

    window.addEventListener('keydown', (evenement: KeyboardEvent) => {
      if (!this.actifEnPartie) {
        return;
      }
      if (this.editionVerrouillee) {
        if (
          evenement.code === CONFIG_CONTROLES.toucheInspectionBonusTab ||
          evenement.code === CONFIG_CONTROLES.toucheInspectionBonusV
        ) {
          evenement.preventDefault();
          if (this.surBasculeInspectionBonus !== undefined) {
            this.surBasculeInspectionBonus();
          }
        }
        return;
      }
      if (evenement.code === CONFIG_CONTROLES.toucheRetourEchap) {
        evenement.preventDefault();
        if (this.aGesteActifEnCours()) {
          this.annulerGlissementVersRoute();
        } else if (this.surBasculePause !== undefined) {
          this.surBasculePause();
        }
        return;
      }
      if (evenement.code === CONFIG_CONTROLES.touchePause) {
        evenement.preventDefault();
        if (this.surBasculePause !== undefined) {
          this.surBasculePause();
        }
        return;
      }
      if (
        evenement.code === CONFIG_CONTROLES.toucheVitesseNormale ||
        evenement.code === CONFIG_CONTROLES.toucheVitesseNormalePave
      ) {
        if (this.surVitesseNormale !== undefined) {
          this.surVitesseNormale();
        }
        return;
      }
      if (
        evenement.code === CONFIG_CONTROLES.toucheVitesseRapide ||
        evenement.code === CONFIG_CONTROLES.toucheVitesseRapidePave
      ) {
        if (this.surBasculeVitesseRapide !== undefined) {
          this.surBasculeVitesseRapide();
        }
        return;
      }
      if (
        evenement.code === CONFIG_CONTROLES.toucheVitesseX3 ||
        evenement.code === CONFIG_CONTROLES.toucheVitesseX3Pave
      ) {
        if (this.surVitesseX3 !== undefined) {
          this.surVitesseX3();
        }
        return;
      }
      if (evenement.code === CONFIG_CONTROLES.toucheModeEdition) {
        this.basculerModeEdition();
        return;
      }

      if (this.editionVerrouilleePause) {
        return;
      }

      if (evenement.code === CONFIG_CONTROLES.toucheOutilRouteR) {
        this.definirOutilActif('ROUTE');
      } else if (evenement.code === CONFIG_CONTROLES.toucheOutilAutoroute) {
        this.definirOutilActif('AUTOROUTE');
      } else if (evenement.code === CONFIG_CONTROLES.toucheOutilGomme) {
        this.definirOutilActif('GOMME');
      }
    });

    canvas.addEventListener('contextmenu', (evenement: MouseEvent) => {
      evenement.preventDefault();
    });

    canvas.addEventListener('pointerdown', (evenement: PointerEvent) => {
      if (!this.modeEdition || this.estEditionBloquee()) {
        return;
      }

      const cellule = this.rendu.convertirEcranVersGrille(
        evenement.clientX,
        evenement.clientY,
      );

      if (
        evenement.button === CONFIG_CONTROLES.boutonSourisDroit ||
        (evenement.button === CONFIG_CONTROLES.boutonSourisGauche &&
          this.outilActif === 'GOMME')
      ) {
        if (this.departAutoroute !== null) {
          this.departAutoroute = null;
          this.rendu.definirApercuAutoroute(null);
          return;
        }
        const poigneeSuppression = this.rendu.detecterPoigneeAutoroute(
          evenement.clientX,
          evenement.clientY,
        );
        if (
          poigneeSuppression !== null &&
          poigneeSuppression.extremite === 'BADGE'
        ) {
          if (
            this.grille.supprimerAutorouteParId(poigneeSuppression.idAutoroute)
          ) {
            this.surChangementReseau();
            if (this.surSuppressionRoute !== undefined) {
              this.surSuppressionRoute();
            }
            if (this.surActionGomme !== undefined) {
              this.surActionGomme();
            }
          }
          return;
        }
        if (cellule === null) {
          return;
        }
        this.enTrainDeGommer = true;
        if (
          this.grille.demanderSuppressionRouteOuInfrastructure(
            cellule.x,
            cellule.y,
            this.construireCasesOccupeesParVoitures(),
          )
        ) {
          this.surChangementReseau();
          if (this.surSuppressionRoute !== undefined) {
            this.surSuppressionRoute();
          }
          if (this.surActionGomme !== undefined) {
            this.surActionGomme();
          }
        }
        return;
      }

      if (evenement.button !== CONFIG_CONTROLES.boutonSourisGauche) {
        return;
      }

      if (this.departAutoroute === null) {
        const poignee = this.rendu.detecterPoigneeAutoroute(
          evenement.clientX,
          evenement.clientY,
        );
        if (poignee !== null) {
          const autoroute = this.grille.obtenirAutorouteParId(
            poignee.idAutoroute,
          );
          if (autoroute !== null) {
            let caseSaisie = autoroute.depart;
            if (cellule !== null) {
              caseSaisie = cellule;
            }
            this.autorouteEnDeplacement = {
              idAutoroute: autoroute.id,
              extremite: poignee.extremite,
              departInitial: autoroute.depart,
              arriveeInitiale: autoroute.arrivee,
              caseSaisieInitiale: caseSaisie,
              nouveauDepart: autoroute.depart,
              nouvelleArrivee: autoroute.arrivee,
            };
            this.rendu.definirAutorouteEnDeplacement(autoroute.id);
            this.rendu.definirApercuAutoroute({
              depart: autoroute.depart,
              arrivee: autoroute.arrivee,
              valide: true,
            });
            return;
          }
        }
      }

      if (cellule === null) {
        return;
      }

      this.gererClicGaucheDebut(cellule);
    });

    window.addEventListener('pointermove', (evenement: PointerEvent) => {
      if (!this.modeEdition || this.estEditionBloquee()) {
        return;
      }

      const surDock = this.estSurDock(evenement.clientX, evenement.clientY);
      const glissementBonusActif =
        this.enTrainDeGlisserRondPoint ||
        this.enTrainDeGlisserFeu ||
        this.enTrainDeGlisserAutorouteDepuisDock ||
        this.enTrainDeTracerAutoroute;

      if (!surDock && glissementBonusActif) {
        this.aQuitteDockPendantGlissement = true;
      }

      if (surDock) {
        if (
          glissementBonusActif ||
          this.autorouteEnDeplacement !== null ||
          this.outilActif === 'ROND_POINT' ||
          this.outilActif === 'FEU_CIRCULATION' ||
          this.outilActif === 'AUTOROUTE'
        ) {
          this.rendu.definirApercuRondPoint(null);
          this.rendu.definirApercuFeu(null);
          this.rendu.definirApercuAutoroute(null);
          return;
        }
        if (this.enTrainDeTracer && this.grille.aOuvrageProvisoireEnCours()) {
          return;
        }
      }

      if (this.autorouteEnDeplacement !== null) {
        this.mettreAJourDeplacementAutorouteDepuisEcran(
          evenement.clientX,
          evenement.clientY,
        );
        return;
      }

      if (this.enTrainDeGlisserRondPoint || this.outilActif === 'ROND_POINT') {
        this.mettreAJourApercuRondPointDepuisEcran(
          evenement.clientX,
          evenement.clientY,
        );
        if (this.enTrainDeGlisserRondPoint) {
          return;
        }
      }

      if (this.enTrainDeGlisserFeu || this.outilActif === 'FEU_CIRCULATION') {
        this.mettreAJourApercuFeuDepuisEcran(
          evenement.clientX,
          evenement.clientY,
        );
        if (this.enTrainDeGlisserFeu) {
          return;
        }
      }

      if (
        this.enTrainDeGlisserAutorouteDepuisDock ||
        this.enTrainDeTracerAutoroute ||
        this.departAutoroute !== null ||
        this.outilActif === 'AUTOROUTE'
      ) {
        this.mettreAJourApercuAutorouteDepuisEcran(
          evenement.clientX,
          evenement.clientY,
        );
        if (
          this.enTrainDeGlisserAutorouteDepuisDock ||
          this.enTrainDeTracerAutoroute
        ) {
          return;
        }
      }

      if (this.enTrainDeTracer) {
        const celluleToleree = this.rendu.convertirEcranVersGrilleAvecRayon(
          evenement.clientX,
          evenement.clientY,
          CONFIG_CONTROLES.rayonDetectionCase,
        );
        if (celluleToleree !== null) {
          this.gererGlissementRoute(celluleToleree);
        }
        return;
      }

      if (this.batimentEnReorientation !== null) {
        const celluleReorientation =
          this.rendu.convertirEcranVersGrilleAvecRayon(
            evenement.clientX,
            evenement.clientY,
            CONFIG_CONTROLES.rayonDetectionCase,
          );
        if (celluleReorientation !== null) {
          this.gererReorientationSortie(celluleReorientation);
        }
        return;
      }

      const cellule = this.rendu.convertirEcranVersGrille(
        evenement.clientX,
        evenement.clientY,
      );
      if (cellule === null) {
        return;
      }

      if (this.enTrainDeGommer) {
        if (
          this.grille.demanderSuppressionRouteOuInfrastructure(
            cellule.x,
            cellule.y,
            this.construireCasesOccupeesParVoitures(),
          )
        ) {
          this.surChangementReseau();
          if (this.surSuppressionRoute !== undefined) {
            this.surSuppressionRoute();
          }
          if (this.surActionGomme !== undefined) {
            this.surActionGomme();
          }
        }
      }
    });

    window.addEventListener('pointerup', (evenement: PointerEvent) => {
      if (this.estEditionBloquee()) {
        return;
      }
      const surCanvas = evenement.target === canvas;
      const surDock = this.estSurDock(evenement.clientX, evenement.clientY);

      if (
        this.modeEdition &&
        this.autorouteEnDeplacement !== null &&
        evenement.button === CONFIG_CONTROLES.boutonSourisGauche
      ) {
        const deplacement = this.autorouteEnDeplacement;
        this.autorouteEnDeplacement = null;
        let aDeplace = false;
        if (!surDock && surCanvas) {
          aDeplace = this.grille.deplacerAutoroute(
            deplacement.idAutoroute,
            deplacement.nouveauDepart,
            deplacement.nouvelleArrivee,
          );
        }
        this.rendu.definirAutorouteEnDeplacement(null);
        this.rendu.definirApercuAutoroute(null);
        if (aDeplace) {
          this.surChangementReseau();
          if (this.surPoseEquipement !== undefined) {
            this.surPoseEquipement();
          }
        }
        this.reinitialiserGestes();
        return;
      }

      if (
        this.modeEdition &&
        this.enTrainDeGlisserRondPoint &&
        evenement.button === CONFIG_CONTROLES.boutonSourisGauche
      ) {
        if (surDock) {
          if (
            this.aDepasseSeuilGlissementDock(
              evenement.clientX,
              evenement.clientY,
            )
          ) {
            this.annulerGlissementVersRoute();
          } else {
            this.rendu.definirApercuRondPoint(null);
            this.reinitialiserGestes();
          }
          return;
        }
        if (!surCanvas) {
          this.annulerGlissementVersRoute();
          return;
        }
        const cibleRp = this.rendu.convertirEcranVersGrille(
          evenement.clientX,
          evenement.clientY,
        );
        if (cibleRp === null) {
          this.annulerGlissementVersRoute();
          return;
        }
        const poseRondPointReussie = this.grille.placerRondPoint(
          cibleRp.x,
          cibleRp.y,
        );
        if (poseRondPointReussie) {
          this.surChangementReseau();
          if (this.surPoseEquipement !== undefined) {
            this.surPoseEquipement();
          }
        }
        this.rendu.definirApercuRondPoint(null);
        this.reinitialiserGestes();
        if (poseRondPointReussie || this.grille.obtenirStockRondsPoints() <= 0) {
          this.definirOutilActif('ROUTE');
        }
        return;
      }

      if (
        this.modeEdition &&
        this.enTrainDeGlisserFeu &&
        evenement.button === CONFIG_CONTROLES.boutonSourisGauche
      ) {
        if (surDock) {
          if (
            this.aDepasseSeuilGlissementDock(
              evenement.clientX,
              evenement.clientY,
            )
          ) {
            this.annulerGlissementVersRoute();
          } else {
            this.rendu.definirApercuFeu(null);
            this.reinitialiserGestes();
          }
          return;
        }
        if (!surCanvas) {
          this.annulerGlissementVersRoute();
          return;
        }
        const cibleFeu = this.rendu.convertirEcranVersGrille(
          evenement.clientX,
          evenement.clientY,
        );
        if (cibleFeu === null) {
          this.annulerGlissementVersRoute();
          return;
        }
        const poseFeuReussie = this.grille.placerFeuCirculation(
          cibleFeu.x,
          cibleFeu.y,
        );
        if (poseFeuReussie) {
          this.surChangementReseau();
          if (this.surPoseEquipement !== undefined) {
            this.surPoseEquipement();
          }
        }
        this.rendu.definirApercuFeu(null);
        this.reinitialiserGestes();
        if (poseFeuReussie || this.grille.obtenirStockFeux() <= 0) {
          this.definirOutilActif('ROUTE');
        }
        return;
      }

      if (
        this.modeEdition &&
        this.enTrainDeGlisserAutorouteDepuisDock &&
        evenement.button === CONFIG_CONTROLES.boutonSourisGauche
      ) {
        this.enTrainDeGlisserAutorouteDepuisDock = false;
        if (surDock) {
          if (
            this.aDepasseSeuilGlissementDock(
              evenement.clientX,
              evenement.clientY,
            )
          ) {
            this.annulerGlissementVersRoute();
          } else {
            this.rendu.definirApercuAutoroute(null);
            this.reinitialiserGestes();
          }
          return;
        }
        if (!surCanvas) {
          this.annulerGlissementVersRoute();
          return;
        }
        const celluleDepart = this.rendu.convertirEcranVersGrille(
          evenement.clientX,
          evenement.clientY,
        );
        if (
          celluleDepart !== null &&
          this.grille.obtenirStockAutoroutes() > 0 &&
          this.grille.peutPlacerExtremiteAutoroute(
            celluleDepart.x,
            celluleDepart.y,
          )
        ) {
          this.departAutoroute = celluleDepart;
          this.rendu.definirApercuAutoroute({
            depart: celluleDepart,
            arrivee: null,
            valide: true,
          });
          return;
        }
        this.annulerGlissementVersRoute();
        return;
      }

      if (
        this.modeEdition &&
        this.outilActif === 'AUTOROUTE' &&
        this.enTrainDeTracerAutoroute &&
        this.departAutoroute !== null &&
        evenement.button === CONFIG_CONTROLES.boutonSourisGauche
      ) {
        this.enTrainDeTracerAutoroute = false;
        if (surDock || !surCanvas) {
          this.annulerGlissementVersRoute();
          return;
        }
        const arrivee = this.rendu.convertirEcranVersGrille(
          evenement.clientX,
          evenement.clientY,
        );
        if (arrivee === null) {
          this.annulerGlissementVersRoute();
          return;
        }
        const memeCase =
          arrivee.x === this.departAutoroute.x &&
          arrivee.y === this.departAutoroute.y;
        if (memeCase) {
          this.rendu.definirApercuAutoroute({
            depart: this.departAutoroute,
            arrivee: null,
            valide: true,
          });
          return;
        }
        const poseAutorouteReussie = this.grille.placerAutoroute(
          this.departAutoroute,
          arrivee,
        );
        if (poseAutorouteReussie) {
          this.surChangementReseau();
          if (this.surPoseEquipement !== undefined) {
            this.surPoseEquipement();
          }
        }
        this.departAutoroute = null;
        this.rendu.definirApercuAutoroute(null);
        this.reinitialiserGestes();
        if (
          poseAutorouteReussie ||
          this.grille.obtenirStockAutoroutes() <= 0
        ) {
          this.definirOutilActif('ROUTE');
        }
        return;
      }

      if (
        this.modeEdition &&
        this.enTrainDeTracer &&
        this.grille.aOuvrageProvisoireEnCours() &&
        surDock
      ) {
        this.annulerGlissementVersRoute();
        return;
      }

      this.reinitialiserGestes();
    });
  }

  private gererClicGaucheDebut(cellule: CoordonneesGrille): void {
    if (this.outilActif === 'ROUTE') {
      const typeCase = this.grille.obtenirCase(cellule.x, cellule.y);
      if (
        typeCase === CASE_MAISON ||
        typeCase === CASE_USINE ||
        typeCase === CASE_PARKING
      ) {
        this.batimentEnReorientation = cellule;
        return;
      }

      if (!this.grille.peutPlacerRoute(cellule.x, cellule.y)) {
        return;
      }

      this.enTrainDeTracer = true;
      this.historiqueTrace = [cellule];
      if (this.grille.placerRoute(cellule.x, cellule.y)) {
        this.surChangementReseau();
        if (this.surPoseRoute !== undefined) {
          this.surPoseRoute(0);
        }
      }
      return;
    }

    if (this.outilActif === 'FEU_CIRCULATION') {
      this.enTrainDeGlisserFeu = true;
      const valide = this.grille.peutPlacerFeuCirculation(cellule.x, cellule.y);
      this.rendu.definirApercuFeu({
        x: cellule.x,
        y: cellule.y,
        valide,
      });
      return;
    }

    if (this.outilActif === 'ROND_POINT') {
      this.enTrainDeGlisserRondPoint = true;
      const valide = this.grille.peutPlacerRondPoint(cellule.x, cellule.y);
      this.rendu.definirApercuRondPoint({
        x: cellule.x,
        y: cellule.y,
        valide,
      });
      return;
    }

    if (this.outilActif === 'AUTOROUTE') {
      if (this.departAutoroute !== null) {
        this.enTrainDeTracerAutoroute = true;
        const valide = this.grille.peutPlacerAutoroute(
          this.departAutoroute,
          cellule,
        );
        this.rendu.definirApercuAutoroute({
          depart: this.departAutoroute,
          arrivee: cellule,
          valide,
        });
        return;
      }
      if (
        this.grille.obtenirStockAutoroutes() > 0 &&
        this.grille.peutPlacerExtremiteAutoroute(cellule.x, cellule.y)
      ) {
        this.departAutoroute = cellule;
        this.enTrainDeTracerAutoroute = true;
        this.rendu.definirApercuAutoroute({
          depart: cellule,
          arrivee: null,
          valide: true,
        });
      }
    }
  }

  private gererReorientationSortie(cellule: CoordonneesGrille): void {
    if (this.batimentEnReorientation === null) {
      return;
    }
    const bx = this.batimentEnReorientation.x;
    const by = this.batimentEnReorientation.y;

    if (cellule.x === bx && cellule.y === by) {
      return;
    }

    const infosDepart = this.grille.obtenirInfosSortieBatimentParCase(bx, by);
    const infosCible = this.grille.obtenirInfosSortieBatimentParCase(
      cellule.x,
      cellule.y,
    );
    if (
      infosDepart !== null &&
      infosCible !== null &&
      infosDepart.idBatiment === infosCible.idBatiment
    ) {
      this.batimentEnReorientation = cellule;
      return;
    }

    if (this.grille.reorienterSortieBatiment(bx, by, cellule.x, cellule.y)) {
      const nouvellesInfos = this.grille.obtenirInfosSortieBatimentParCase(
        bx,
        by,
      );
      if (nouvellesInfos !== null) {
        this.mettreAJourSortieEntite(
          bx,
          by,
          nouvellesInfos.ancrage,
          nouvellesInfos.sortie,
        );
      }
      this.batimentEnReorientation = null;
      this.enTrainDeTracer = true;
      this.historiqueTrace = [cellule];
      this.surChangementReseau();
      if (this.surPoseRoute !== undefined) {
        this.surPoseRoute(0);
      }
    }
  }

  private mettreAJourSortieEntite(
    bx: number,
    by: number,
    nouvelAncrage: CoordonneesGrille,
    nouvelleSortie: CoordonneesGrille,
  ): void {
    for (const maison of this.maisons) {
      if (maison.x === bx && maison.y === by) {
        maison.caseSortie = nouvelleSortie;
        return;
      }
    }
    for (const usine of this.usines) {
      if (usine.occupeCase(bx, by)) {
        usine.caseAncrageSortie = nouvelAncrage;
        usine.caseSortie = nouvelleSortie;
        if (usine.usinePartenaire !== null) {
          usine.usinePartenaire.caseAncrageSortie = nouvelAncrage;
          usine.usinePartenaire.caseSortie = nouvelleSortie;
        }
        return;
      }
    }
  }

  private gererGlissementRoute(cellule: CoordonneesGrille): void {
    if (this.historiqueTrace.length === 0) {
      return;
    }

    const dernier = this.historiqueTrace[this.historiqueTrace.length - 1];
    if (cellule.x === dernier.x && cellule.y === dernier.y) {
      return;
    }

    if (this.historiqueTrace.length >= 2) {
      const avantDernier =
        this.historiqueTrace[this.historiqueTrace.length - 2];
      if (cellule.x === avantDernier.x && cellule.y === avantDernier.y) {
        if (this.grille.aOuvrageProvisoireEnCours()) {
          if (
            this.grille.reculerDansOuvrageProvisoire(
              avantDernier.x,
              avantDernier.y,
            )
          ) {
            this.historiqueTrace.pop();
            this.surChangementReseau();
            if (this.surSuppressionRoute !== undefined) {
              this.surSuppressionRoute();
            }
          }
          return;
        }
        this.grille.deconnecterCases(
          avantDernier.x,
          avantDernier.y,
          dernier.x,
          dernier.y,
        );
        this.historiqueTrace.pop();
        if (this.grille.obtenirVoisinsConnectes(dernier.x, dernier.y).length === 0) {
          this.grille.supprimerRouteOuInfrastructure(dernier.x, dernier.y);
        }
        this.surChangementReseau();
        if (this.surSuppressionRoute !== undefined) {
          this.surSuppressionRoute();
        }
        return;
      }
    }

    const dx = Math.abs(cellule.x - dernier.x);
    const dy = Math.abs(cellule.y - dernier.y);
    if (dx > 1 || dy > 1) {
      return;
    }

    const etaitEnOuvrageProvisoire = this.grille.aOuvrageProvisoireEnCours();
    if (
      this.grille.connecterCases(dernier.x, dernier.y, cellule.x, cellule.y)
    ) {
      this.historiqueTrace.push(cellule);
      this.surChangementReseau();
      if (
        etaitEnOuvrageProvisoire &&
        !this.grille.aOuvrageProvisoireEnCours()
      ) {
        if (this.surPoseEquipement !== undefined) {
          this.surPoseEquipement();
        }
        this.definirOutilActif('ROUTE');
      } else if (this.surPoseRoute !== undefined) {
        this.surPoseRoute(Math.max(0, this.historiqueTrace.length - 1));
      }
    }
  }

  private reinitialiserGestes(): void {
    if (this.grille.annulerOuvrageProvisoire()) {
      this.surChangementReseau();
    }
    this.enTrainDeTracer = false;
    this.enTrainDeGommer = false;
    this.enTrainDeGlisserRondPoint = false;
    this.enTrainDeGlisserFeu = false;
    this.enTrainDeGlisserAutorouteDepuisDock = false;
    this.enTrainDeTracerAutoroute = false;
    this.aQuitteDockPendantGlissement = false;
    if (this.autorouteEnDeplacement !== null) {
      this.autorouteEnDeplacement = null;
      this.rendu.definirAutorouteEnDeplacement(null);
      this.rendu.definirApercuAutoroute(null);
    }
    this.batimentEnReorientation = null;
    this.departAutoroute = null;
    this.historiqueTrace = [];
  }
}
