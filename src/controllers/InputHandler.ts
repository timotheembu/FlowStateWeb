import {
  CASE_MAISON,
  CASE_ROUTE,
  CASE_USINE,
  CONFIG_CONTROLES,
  OutilEdition,
} from '../config';
import { Maison, Usine } from '../models/Entity';
import { CoordonneesGrille, Grille } from '../models/Grid';
import { PixiRenderer } from '../views/PixiRenderer';

interface EtapeTrace {
  readonly x: number;
  readonly y: number;
  readonly nouvellementPosee: boolean;
}

/**
 * Contrôleur des entrées clavier et souris :
 * basculement Mode Édition [E], Pause [Espace], sélection d'outils [1-5],
 * tracé fluide avec lissage diagonal, réorientation des sorties et gomme.
 */
export class InputHandler {
  private grille: Grille;
  private readonly rendu: PixiRenderer;
  private maisons: readonly Maison[];
  private usines: readonly Usine[];
  private readonly surChangementReseau: () => void;
  private readonly surBasculePause?: () => void;

  private modeEdition: boolean;
  private actifEnPartie: boolean;
  private outilActif: OutilEdition;
  private enTrainDeTracer: boolean;
  private enTrainDeGommer: boolean;
  private enTrainDeGlisserRondPoint: boolean;
  private batimentEnReorientation: CoordonneesGrille | null;
  private departAutoroute: CoordonneesGrille | null;
  private historiqueTrace: EtapeTrace[];

  constructor(
    grille: Grille,
    rendu: PixiRenderer,
    maisons: readonly Maison[],
    usines: readonly Usine[],
    surChangementReseau: () => void,
    surBasculePause?: () => void,
  ) {
    this.grille = grille;
    this.rendu = rendu;
    this.maisons = maisons;
    this.usines = usines;
    this.surChangementReseau = surChangementReseau;
    this.surBasculePause = surBasculePause;

    this.modeEdition = CONFIG_CONTROLES.modeEditionInitial;
    this.actifEnPartie = false;
    this.outilActif = 'ROUTE';
    this.enTrainDeTracer = false;
    this.enTrainDeGommer = false;
    this.enTrainDeGlisserRondPoint = false;
    this.batimentEnReorientation = null;
    this.departAutoroute = null;
    this.historiqueTrace = [];

    this.rendu.definirModeEdition(this.modeEdition);
    this.attacherEvenements();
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
    this.actifEnPartie = true;
    this.outilActif = 'ROUTE';
    this.reinitialiserGestes();
    this.rendu.definirModeEdition(this.modeEdition);
  }

  public definirActifEnPartie(actif: boolean): void {
    this.actifEnPartie = actif;
    if (!actif) {
      this.modeEdition = false;
      this.reinitialiserGestes();
      this.rendu.definirModeEdition(false);
    }
  }

  public estModeEdition(): boolean {
    return this.modeEdition;
  }

  public basculerModeEdition(): void {
    this.modeEdition = !this.modeEdition;
    this.reinitialiserGestes();
    this.rendu.definirModeEdition(this.modeEdition);
  }

  public obtenirOutilActif(): OutilEdition {
    return this.outilActif;
  }

  public definirOutilActif(outil: OutilEdition): void {
    this.outilActif = outil;
    if (!this.modeEdition) {
      this.modeEdition = true;
      this.rendu.definirModeEdition(true);
    }
    if (outil !== 'ROND_POINT') {
      this.rendu.definirApercuRondPoint(null);
    }
  }

  public demarrerGlisserDeposerRondPoint(
    clientX: number,
    clientY: number,
  ): void {
    if (!this.actifEnPartie) {
      return;
    }
    this.definirOutilActif('ROND_POINT');
    this.enTrainDeGlisserRondPoint = true;
    this.mettreAJourApercuRondPointDepuisEcran(clientX, clientY);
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

  private attacherEvenements(): void {
    const canvas = this.rendu.obtenirCanvas();

    window.addEventListener('keydown', (evenement: KeyboardEvent) => {
      if (!this.actifEnPartie) {
        return;
      }
      if (evenement.code === CONFIG_CONTROLES.touchePause) {
        evenement.preventDefault();
        if (this.surBasculePause !== undefined) {
          this.surBasculePause();
        }
        return;
      }
      if (evenement.code === CONFIG_CONTROLES.toucheModeEdition) {
        this.basculerModeEdition();
        return;
      }

      if (evenement.code === CONFIG_CONTROLES.toucheOutilRoute) {
        this.definirOutilActif('ROUTE');
      } else if (evenement.code === CONFIG_CONTROLES.toucheOutilFeu) {
        this.definirOutilActif('FEU_CIRCULATION');
      } else if (evenement.code === CONFIG_CONTROLES.toucheOutilRondPoint) {
        this.definirOutilActif('ROND_POINT');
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
      if (!this.modeEdition) {
        return;
      }

      const cellule = this.rendu.convertirEcranVersGrille(
        evenement.clientX,
        evenement.clientY,
      );
      if (cellule === null) {
        return;
      }

      if (
        evenement.button === CONFIG_CONTROLES.boutonSourisDroit ||
        (evenement.button === CONFIG_CONTROLES.boutonSourisGauche &&
          this.outilActif === 'GOMME')
      ) {
        this.enTrainDeGommer = true;
        if (this.grille.supprimerRouteOuInfrastructure(cellule.x, cellule.y)) {
          this.surChangementReseau();
        }
        return;
      }

      if (evenement.button !== CONFIG_CONTROLES.boutonSourisGauche) {
        return;
      }

      this.gererClicGaucheDebut(cellule);
    });

    window.addEventListener('pointermove', (evenement: PointerEvent) => {
      if (!this.modeEdition) {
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

      const cellule = this.rendu.convertirEcranVersGrille(
        evenement.clientX,
        evenement.clientY,
      );
      if (cellule === null) {
        return;
      }

      if (this.enTrainDeGommer) {
        if (this.grille.supprimerRouteOuInfrastructure(cellule.x, cellule.y)) {
          this.surChangementReseau();
        }
        return;
      }

      if (this.batimentEnReorientation !== null) {
        this.gererReorientationSortie(cellule);
      }
    });

    window.addEventListener('pointerup', (evenement: PointerEvent) => {
      if (
        this.modeEdition &&
        this.enTrainDeGlisserRondPoint &&
        evenement.button === CONFIG_CONTROLES.boutonSourisGauche
      ) {
        const cibleRp = this.rendu.convertirEcranVersGrille(
          evenement.clientX,
          evenement.clientY,
        );
        if (cibleRp !== null) {
          if (this.grille.placerRondPoint(cibleRp.x, cibleRp.y)) {
            this.surChangementReseau();
          }
        }
        this.rendu.definirApercuRondPoint(null);
      }

      if (
        this.modeEdition &&
        this.outilActif === 'AUTOROUTE' &&
        this.departAutoroute !== null &&
        evenement.button === CONFIG_CONTROLES.boutonSourisGauche
      ) {
        const arrivee = this.rendu.convertirEcranVersGrille(
          evenement.clientX,
          evenement.clientY,
        );
        if (arrivee !== null) {
          if (this.grille.placerAutoroute(this.departAutoroute, arrivee)) {
            this.surChangementReseau();
          }
        }
      }

      this.reinitialiserGestes();
    });
  }

  private gererClicGaucheDebut(cellule: CoordonneesGrille): void {
    if (this.outilActif === 'ROUTE') {
      const typeCase = this.grille.obtenirCase(cellule.x, cellule.y);
      if (typeCase === CASE_MAISON || typeCase === CASE_USINE) {
        this.batimentEnReorientation = cellule;
        return;
      }

      if (!this.grille.peutPlacerRoute(cellule.x, cellule.y)) {
        return;
      }

      const etaitDejaRoute = this.grille.estCaseRoutiere(cellule.x, cellule.y);
      this.enTrainDeTracer = true;
      this.historiqueTrace = [
        {
          x: cellule.x,
          y: cellule.y,
          nouvellementPosee: !etaitDejaRoute,
        },
      ];
      if (this.grille.placerRoute(cellule.x, cellule.y)) {
        this.surChangementReseau();
      }
      return;
    }

    if (this.outilActif === 'FEU_CIRCULATION') {
      if (this.grille.placerFeuCirculation(cellule.x, cellule.y)) {
        this.surChangementReseau();
      }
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
      if (this.grille.obtenirCase(cellule.x, cellule.y) === CASE_ROUTE) {
        this.departAutoroute = cellule;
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
      this.historiqueTrace = [
        {
          x: cellule.x,
          y: cellule.y,
          nouvellementPosee: false,
        },
      ];
      this.surChangementReseau();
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
        return;
      }
    }

    if (
      this.historiqueTrace.length >= 2 &&
      !this.grille.aOuvrageProvisoireEnCours()
    ) {
      const a = this.historiqueTrace[this.historiqueTrace.length - 2];
      const b = dernier;
      const c = cellule;

      const cEstDiagonaleDeA =
        Math.abs(c.x - a.x) === 1 && Math.abs(c.y - a.y) === 1;
      const bEstOrthogonaleDeA =
        Math.abs(b.x - a.x) + Math.abs(b.y - a.y) === 1;
      const cEstOrthogonaleDeB =
        Math.abs(c.x - b.x) + Math.abs(c.y - b.y) === 1;

      if (
        cEstDiagonaleDeA &&
        bEstOrthogonaleDeA &&
        cEstOrthogonaleDeB &&
        b.nouvellementPosee &&
        !this.grille.estCaseSortieObligatoire(b.x, b.y) &&
        this.grille.obtenirVoisinsConnectes(b.x, b.y).length === 1
      ) {
        const cEtaitDejaRoute = this.grille.estCaseRoutiere(c.x, c.y);
        this.grille.deconnecterCases(a.x, a.y, b.x, b.y);
        this.grille.supprimerRouteOuInfrastructure(b.x, b.y);

        if (this.grille.connecterCases(a.x, a.y, c.x, c.y)) {
          this.historiqueTrace.pop();
          this.historiqueTrace.push({
            x: c.x,
            y: c.y,
            nouvellementPosee: !cEtaitDejaRoute,
          });
          this.surChangementReseau();
          return;
        }

        this.grille.connecterCases(a.x, a.y, b.x, b.y);
      }
    }

    const dx = Math.abs(cellule.x - dernier.x);
    const dy = Math.abs(cellule.y - dernier.y);
    if (dx > 1 || dy > 1) {
      return;
    }

    const etaitDejaRoute = this.grille.estCaseRoutiere(cellule.x, cellule.y);
    if (
      this.grille.connecterCases(dernier.x, dernier.y, cellule.x, cellule.y)
    ) {
      this.historiqueTrace.push({
        x: cellule.x,
        y: cellule.y,
        nouvellementPosee: !etaitDejaRoute,
      });
      this.surChangementReseau();
    }
  }

  private reinitialiserGestes(): void {
    if (this.grille.annulerOuvrageProvisoire()) {
      this.surChangementReseau();
    }
    this.enTrainDeTracer = false;
    this.enTrainDeGommer = false;
    this.enTrainDeGlisserRondPoint = false;
    this.batimentEnReorientation = null;
    this.departAutoroute = null;
    this.historiqueTrace = [];
  }
}
