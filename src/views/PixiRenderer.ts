import { Application, Container, Graphics, Text } from 'pixi.js';
import {
  CASE_EAU,
  CASE_MONTAGNE,
  CONFIG_ALERTE_USINE,
  CONFIG_ANIMATION_DEFAITE,
  CONFIG_CAMERA,
  CONFIG_CONTROLES,
  CONFIG_ENTITES,
  CONFIG_INFRASTRUCTURES,
  CONFIG_MODE_DALTONIEN,
  CONFIG_ONDE_APPARITION,
  CONFIG_PARKING_USINE,
  CONFIG_RENDU,
  CONFIG_RENDU_ENTITES,
  CONFIG_RENDU_INFRASTRUCTURES,
  CONFIG_ROUTES,
  COULEURS_RESEAU,
  CouleurReseau,
  NIVEAU_USINE_AGRANDIE,
  PALETTE_NUIT,
  SYMBOLES_DALTONIEN,
  TAILLE_CASE_PX,
  THEMES_VISUELS,
  ThemeVisuel,
  TypeCase,
} from '../config';
import { Maison, Usine, Voiture } from '../models/Entity';
import {
  AreteConnexion,
  CoordonneesGrille,
  Grille,
  calculerPointControleBezierAutoroute,
} from '../models/Grid';

export interface ApercuRondPoint {
  readonly x: number;
  readonly y: number;
  readonly valide: boolean;
}

export interface ApercuFeu {
  readonly x: number;
  readonly y: number;
  readonly valide: boolean;
}

export interface ApercuAutoroute {
  readonly depart: CoordonneesGrille;
  readonly arrivee: CoordonneesGrille | null;
  readonly valide: boolean;
}

export interface OndeApparitionRendu {
  readonly x: number;
  readonly y: number;
  readonly couleur: CouleurReseau;
  readonly tempsEcouleSec: number;
}

export type ExtremitePoigneeAutoroute = 'DEPART' | 'ARRIVEE' | 'BADGE';

export interface PoigneeAutorouteDetectee {
  readonly idAutoroute: string;
  readonly extremite: ExtremitePoigneeAutoroute;
}

interface GeometrieBezierAutoroute {
  readonly ax: number;
  readonly ay: number;
  readonly cx: number;
  readonly cy: number;
  readonly bx: number;
  readonly by: number;
  readonly distance: number;
  readonly milieuX: number;
  readonly milieuY: number;
}

interface VecteurDirection {
  readonly dx: number;
  readonly dy: number;
}

interface EtatAnimationDefaite {
  readonly departCentreMondeX: number;
  readonly departCentreMondeY: number;
  readonly departZoom: number;
  readonly cibleMondeX: number;
  readonly cibleMondeY: number;
  readonly cibleZoom: number;
  readonly surTerminee: () => void;
  tempsEcouleSec: number;
  terminee: boolean;
}

const DIRECTIONS_RACCORD: readonly VecteurDirection[] = [
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: 1, dy: 1 },
  { dx: -1, dy: 1 },
];

/**
 * Moteur de rendu WebGL (PixiJS v8) avec anticrénelage,
 * reliefs organiques, rubans d'asphalte lisses, bâtiments, voitures et caméra zoomable.
 */
export class PixiRenderer {
  private readonly application: Application;
  private readonly conteneurMonde: Container;
  private calqueGrille: Graphics;
  private readonly calquePontsTunnels: Graphics;
  private readonly calqueRoutes: Graphics;
  private readonly calqueRondsPoints: Graphics;
  private readonly calqueBatiments: Graphics;
  private readonly calqueVoitures: Container;
  private readonly calqueToitsMaisons: Graphics;
  private readonly calqueToitsUsines: Graphics;
  private readonly calqueDemandes: Graphics;
  private readonly calqueFeux: Graphics;
  private readonly calqueAutoroutes: Container;
  private readonly calqueVoituresAutoroutes: Container;
  private readonly calqueBadgesAutoroutes: Container;
  private readonly calqueOndesApparition: Graphics;
  private readonly calqueAlertesUsines: Graphics;
  private readonly calqueHachuresEdition: Graphics;
  private readonly calqueApercuEdition: Graphics;
  private readonly graphiquesVoitures: Map<string, Graphics>;
  private readonly calqueVignettage: Graphics;
  private theme: ThemeVisuel;
  private modeNuitActif: boolean;
  private modeDaltonienActif: boolean;
  private grille: Grille;
  private modeEdition: boolean;
  private apercuRondPoint: ApercuRondPoint | null;
  private apercuFeu: ApercuFeu | null;
  private apercuAutoroute: ApercuAutoroute | null;
  private idAutorouteEnDeplacement: string | null;
  private zoomActuel: number;
  private zoomMinAutorise: number;
  private facteurZoomExpansion: number;
  private centreQuartierCible: CoordonneesGrille | null;
  private progressionExpansion: number;
  private enCoursDeDeplacement: boolean;
  private dernierPointeurX: number;
  private dernierPointeurY: number;
  private tempsAnimationSec: number;
  private animationDefaite: EtatAnimationDefaite | null;

  constructor(grille: Grille, themeId: keyof typeof THEMES_VISUELS) {
    this.application = new Application();
    this.conteneurMonde = new Container();
    this.calqueGrille = new Graphics();
    this.calquePontsTunnels = new Graphics();
    this.calqueRoutes = new Graphics();
    this.calqueRondsPoints = new Graphics();
    this.calqueBatiments = new Graphics();
    this.calqueVoitures = new Container();
    this.calqueToitsMaisons = new Graphics();
    this.calqueToitsUsines = new Graphics();
    this.calqueDemandes = new Graphics();
    this.calqueFeux = new Graphics();
    this.calqueAutoroutes = new Container();
    this.calqueVoituresAutoroutes = new Container();
    this.calqueBadgesAutoroutes = new Container();
    this.calqueOndesApparition = new Graphics();
    this.calqueAlertesUsines = new Graphics();
    this.calqueHachuresEdition = new Graphics();
    this.calqueApercuEdition = new Graphics();
    this.graphiquesVoitures = new Map<string, Graphics>();
    this.calqueVignettage = new Graphics();
    this.grille = grille;
    this.theme = THEMES_VISUELS[themeId];
    this.modeNuitActif = false;
    this.modeDaltonienActif = false;
    this.modeEdition = CONFIG_CONTROLES.modeEditionInitial;
    this.apercuRondPoint = null;
    this.apercuFeu = null;
    this.apercuAutoroute = null;
    this.idAutorouteEnDeplacement = null;
    this.zoomActuel = CONFIG_CAMERA.zoomInitial;
    this.zoomMinAutorise = CONFIG_CAMERA.zoomMin;
    this.facteurZoomExpansion = 1;
    this.centreQuartierCible = null;
    this.progressionExpansion = 1;
    this.enCoursDeDeplacement = false;
    this.dernierPointeurX = 0;
    this.dernierPointeurY = 0;
    this.tempsAnimationSec = 0;
    this.animationDefaite = null;
  }

  public async initialiser(conteneurHtml: HTMLElement): Promise<void> {
    await this.application.init({
      resizeTo: conteneurHtml,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
      backgroundColor: this.obtenirThemeEffectif().fondTerrain,
    });

    conteneurHtml.appendChild(this.application.canvas);
    this.application.stage.addChild(this.conteneurMonde);
    this.application.stage.addChild(this.calqueVignettage);

    this.dessinerScene();
    this.centrerCamera();
    this.dessinerVignettage();
    this.attacherEvenementsCamera();
  }

  public obtenirCanvas(): HTMLCanvasElement {
    return this.application.canvas;
  }

  public definirModeEdition(actif: boolean): void {
    this.modeEdition = actif;
    this.calqueGrille.visible = actif;
    this.calqueHachuresEdition.visible = actif;
    if (actif) {
      this.dessinerGrilleEtHachuresEdition();
    } else {
      this.effacerTousLesApercus();
    }
  }

  public definirApercuRondPoint(apercu: ApercuRondPoint | null): void {
    this.apercuRondPoint = apercu;
    this.dessinerApercusEdition();
  }

  public definirApercuFeu(apercu: ApercuFeu | null): void {
    this.apercuFeu = apercu;
    this.dessinerApercusEdition();
  }

  public definirApercuAutoroute(apercu: ApercuAutoroute | null): void {
    this.apercuAutoroute = apercu;
    this.dessinerApercusEdition();
  }

  public definirAutorouteEnDeplacement(idAutoroute: string | null): void {
    if (this.idAutorouteEnDeplacement === idAutoroute) {
      return;
    }
    this.idAutorouteEnDeplacement = idAutoroute;
    this.dessinerAutoroutes();
  }

  public effacerTousLesApercus(): void {
    this.apercuRondPoint = null;
    this.apercuFeu = null;
    this.apercuAutoroute = null;
    if (this.idAutorouteEnDeplacement !== null) {
      this.idAutorouteEnDeplacement = null;
      this.dessinerAutoroutes();
    }
    this.calqueApercuEdition.clear();
  }

  public definirModeNuit(actif: boolean): void {
    if (this.modeNuitActif === actif) {
      return;
    }
    this.modeNuitActif = actif;
    if (this.application.renderer !== undefined) {
      this.application.renderer.background.color =
        this.obtenirThemeEffectif().fondTerrain;
    }
    this.dessinerScene();
    this.dessinerVignettage();
  }

  public definirModeDaltonien(actif: boolean): void {
    if (this.modeDaltonienActif === actif) {
      return;
    }
    this.modeDaltonienActif = actif;
    this.graphiquesVoitures.clear();
    this.calqueVoitures.removeChildren();
    this.calqueVoituresAutoroutes.removeChildren();
  }

  private obtenirThemeEffectif(): ThemeVisuel {
    if (!this.modeNuitActif) {
      return this.theme;
    }
    return {
      ...this.theme,
      fondExterieur: PALETTE_NUIT.fondExterieur,
      fondExterieurCss: PALETTE_NUIT.fondExterieurCss,
      fondTerrain: PALETTE_NUIT.fondTerrain,
      ligneGrille: PALETTE_NUIT.ligneGrille,
      alphaLigneGrille: PALETTE_NUIT.alphaLigneGrille,
      eau: PALETTE_NUIT.eau,
      eauProfonde: PALETTE_NUIT.eauProfonde,
      montagne: PALETTE_NUIT.montagne,
      montagneSommet: PALETTE_NUIT.montagneSommet,
      ombrePortee: PALETTE_NUIT.ombrePortee,
      alphaOmbrePortee: PALETTE_NUIT.alphaOmbrePortee,
      vignettageCouleur: PALETTE_NUIT.vignettageCouleur,
      alphaVignettage: PALETTE_NUIT.alphaVignettage,
    };
  }

  private obtenirCouleurAsphalte(): number {
    if (this.modeNuitActif) {
      return PALETTE_NUIT.asphalteRoute;
    }
    return CONFIG_ROUTES.couleurAsphalte;
  }

  private obtenirCouleurBordureRoute(): number {
    if (this.modeNuitActif) {
      return PALETTE_NUIT.bordureRoute;
    }
    return CONFIG_ROUTES.couleurAsphalteBordure;
  }

  private obtenirCouleurContourRoute(): number {
    if (this.modeNuitActif) {
      return PALETTE_NUIT.contourRoute;
    }
    return CONFIG_ROUTES.couleurContourVectoriel;
  }

  private obtenirCouleurIlotRondPoint(): number {
    if (this.modeNuitActif) {
      return PALETTE_NUIT.ilotRondPoint;
    }
    return CONFIG_RENDU_INFRASTRUCTURES.couleurIlotRondPoint;
  }

  public changerCarteEtTheme(
    nouvelleGrille: Grille,
    nouveauThemeId: keyof typeof THEMES_VISUELS,
  ): void {
    this.grille = nouvelleGrille;
    this.theme = THEMES_VISUELS[nouveauThemeId];
    this.application.renderer.background.color =
      this.obtenirThemeEffectif().fondTerrain;
    this.annulerAnimationDefaite();
    this.graphiquesVoitures.clear();
    this.calqueVoitures.removeChildren();
    this.calqueVoituresAutoroutes.removeChildren();
    this.calqueOndesApparition.clear();
    this.calqueAlertesUsines.clear();
    this.dessinerScene();
    this.centrerCamera();
    this.dessinerVignettage();
  }

  public demarrerAnimationDefaite(
    usine: Usine,
    surTerminee: () => void,
  ): void {
    const centreUsine = this.obtenirCentreVisuelUsinePx(usine);
    const largeurEcran = this.application.screen.width;
    const hauteurEcran = this.application.screen.height;
    const centreEcranX = largeurEcran / CONFIG_RENDU.diviseurDemiCase;
    const centreEcranY = hauteurEcran / CONFIG_RENDU.diviseurDemiCase;

    const departCentreMondeX =
      (centreEcranX - this.conteneurMonde.position.x) / this.zoomActuel +
      this.conteneurMonde.pivot.x;
    const departCentreMondeY =
      (centreEcranY - this.conteneurMonde.position.y) / this.zoomActuel +
      this.conteneurMonde.pivot.y;
    const cibleZoom = Math.min(
      CONFIG_CAMERA.zoomMax,
      Math.max(this.zoomActuel, CONFIG_ANIMATION_DEFAITE.zoomCible),
    );

    this.enCoursDeDeplacement = false;
    this.animationDefaite = {
      departCentreMondeX,
      departCentreMondeY,
      departZoom: this.zoomActuel,
      cibleMondeX: centreUsine.x,
      cibleMondeY: centreUsine.y,
      cibleZoom,
      surTerminee,
      tempsEcouleSec: 0,
      terminee: false,
    };
  }

  public annulerAnimationDefaite(): void {
    this.animationDefaite = null;
    this.calqueAlertesUsines.clear();
  }

  public definirFacteurZoomExpansion(
    facteur: number,
    centreQuartier?: CoordonneesGrille,
    progressionExpansion?: number,
  ): void {
    this.facteurZoomExpansion = facteur;
    if (centreQuartier !== undefined) {
      this.centreQuartierCible = centreQuartier;
    }
    if (progressionExpansion !== undefined) {
      this.progressionExpansion = progressionExpansion;
    }
    this.centrerCamera();
  }

  private convertirEcranVersMondePx(
    clientX: number,
    clientY: number,
  ): { x: number; y: number } {
    const rect = this.application.canvas.getBoundingClientRect();
    const ecranX = clientX - rect.left;
    const ecranY = clientY - rect.top;

    const mondeX =
      (ecranX - this.conteneurMonde.position.x) / this.zoomActuel +
      this.conteneurMonde.pivot.x;
    const mondeY =
      (ecranY - this.conteneurMonde.position.y) / this.zoomActuel +
      this.conteneurMonde.pivot.y;

    return { x: mondeX, y: mondeY };
  }

  public detecterPoigneeAutoroute(
    clientX: number,
    clientY: number,
  ): PoigneeAutorouteDetectee | null {
    const autoroutes = this.grille.obtenirToutesLesAutoroutes();
    if (autoroutes.length === 0) {
      return null;
    }

    const monde = this.convertirEcranVersMondePx(clientX, clientY);
    const rayonExtremite = CONFIG_CONTROLES.rayonDetectionExtremiteAutoroutePx;
    const rayonBadge = CONFIG_CONTROLES.rayonDetectionBadgeAutoroutePx;

    for (let i = autoroutes.length - 1; i >= 0; i -= 1) {
      const auto = autoroutes[i];
      const geom = this.calculerGeometrieBezierAutoroute(
        auto.depart,
        auto.arrivee,
      );

      if (Math.hypot(monde.x - geom.milieuX, monde.y - geom.milieuY) <= rayonBadge) {
        return { idAutoroute: auto.id, extremite: 'BADGE' };
      }
      if (Math.hypot(monde.x - geom.ax, monde.y - geom.ay) <= rayonExtremite) {
        return { idAutoroute: auto.id, extremite: 'DEPART' };
      }
      if (Math.hypot(monde.x - geom.bx, monde.y - geom.by) <= rayonExtremite) {
        return { idAutoroute: auto.id, extremite: 'ARRIVEE' };
      }
    }

    return null;
  }

  public convertirEcranVersGrille(
    clientX: number,
    clientY: number,
  ): CoordonneesGrille | null {
    const monde = this.convertirEcranVersMondePx(clientX, clientY);

    const col = Math.floor(monde.x / TAILLE_CASE_PX);
    const lig = Math.floor(monde.y / TAILLE_CASE_PX);

    if (!this.grille.estDansGrille(col, lig)) {
      return null;
    }
    return { x: col, y: lig };
  }

  public convertirGrilleVersEcran(
    col: number,
    lig: number,
  ): { x: number; y: number } {
    const rect = this.application.canvas.getBoundingClientRect();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const mondeX = col * TAILLE_CASE_PX + demiCase;
    const mondeY = lig * TAILLE_CASE_PX + demiCase;

    const ecranX =
      (mondeX - this.conteneurMonde.pivot.x) * this.zoomActuel +
      this.conteneurMonde.position.x +
      rect.left;
    const ecranY =
      (mondeY - this.conteneurMonde.pivot.y) * this.zoomActuel +
      this.conteneurMonde.position.y +
      rect.top;

    return { x: ecranX, y: ecranY };
  }

  public convertirEcranVersGrilleAvecRayon(
    clientX: number,
    clientY: number,
    rayonDemiCase: number,
  ): CoordonneesGrille | null {
    const rect = this.application.canvas.getBoundingClientRect();
    const ecranX = clientX - rect.left;
    const ecranY = clientY - rect.top;

    const mondeX =
      (ecranX - this.conteneurMonde.position.x) / this.zoomActuel +
      this.conteneurMonde.pivot.x;
    const mondeY =
      (ecranY - this.conteneurMonde.position.y) / this.zoomActuel +
      this.conteneurMonde.pivot.y;

    const col = Math.floor(mondeX / TAILLE_CASE_PX);
    const lig = Math.floor(mondeY / TAILLE_CASE_PX);

    if (!this.grille.estDansGrille(col, lig)) {
      return null;
    }

    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const centreX = col * TAILLE_CASE_PX + demiCase;
    const centreY = lig * TAILLE_CASE_PX + demiCase;
    const distanceNormalisee =
      Math.hypot(mondeX - centreX, mondeY - centreY) / demiCase;

    if (distanceNormalisee > rayonDemiCase) {
      return null;
    }

    return { x: col, y: lig };
  }

  public ajouterBoucle(rappel: (dtSecondes: number) => void): void {
    this.application.ticker.add((ticker) => {
      const dtSecondes = ticker.deltaMS / CONFIG_RENDU.msParSeconde;
      this.tempsAnimationSec += dtSecondes;
      this.mettreAJourAnimationDefaite(dtSecondes);
      rappel(dtSecondes);
    });
  }

  public rafraichirReseau(
    maisons: readonly Maison[],
    usines: readonly Usine[],
  ): void {
    this.dessinerGrilleEtHachuresEdition();
    this.dessinerPontsEtTunnels();
    this.dessinerReseauRoutierUnifie(maisons, usines);
    this.dessinerBatiments(maisons, usines);
    this.dessinerFeux();
    this.dessinerAutoroutes();
    this.dessinerDemandes(usines);
    this.dessinerApercusEdition();
  }

  public mettreAJourEntites(
    usines: readonly Usine[],
    voitures: readonly Voiture[],
    ondesApparition?: readonly OndeApparitionRendu[],
  ): void {
    this.dessinerDemandes(usines);
    this.dessinerFeux();
    this.mettreAJourVoitures(voitures);
    this.dessinerOndesApparition(ondesApparition ?? []);
    this.dessinerAlertesSaturationUsines(usines);
  }

  private dessinerScene(): void {
    this.conteneurMonde.removeChildren();

    const largeurMonde = this.grille.obtenirLargeur() * TAILLE_CASE_PX;
    const hauteurMonde = this.grille.obtenirHauteur() * TAILLE_CASE_PX;
    const margeDecorPx =
      CONFIG_RENDU.margeDecorExterieurCases * TAILLE_CASE_PX;

    const plateau = new Graphics();
    plateau
      .rect(
        -margeDecorPx,
        -margeDecorPx,
        largeurMonde + margeDecorPx * CONFIG_RENDU.diviseurDemiCase,
        hauteurMonde + margeDecorPx * CONFIG_RENDU.diviseurDemiCase,
      )
      .fill({ color: this.obtenirThemeEffectif().fondTerrain });

    this.conteneurMonde.addChild(plateau);

    this.calqueGrille = new Graphics();
    this.calqueGrille.visible = this.modeEdition;
    this.conteneurMonde.addChild(this.calqueGrille);

    const calqueEau = this.creerCalqueEau();
    this.conteneurMonde.addChild(calqueEau);

    const calqueMontagnes = this.creerCalqueMontagnes();
    this.conteneurMonde.addChild(calqueMontagnes);

    this.conteneurMonde.addChild(this.calquePontsTunnels);
    this.conteneurMonde.addChild(this.calqueRoutes);
    this.conteneurMonde.addChild(this.calqueRondsPoints);
    this.conteneurMonde.addChild(this.calqueBatiments);
    this.conteneurMonde.addChild(this.calqueVoitures);
    this.conteneurMonde.addChild(this.calqueToitsMaisons);
    this.conteneurMonde.addChild(this.calqueToitsUsines);
    this.conteneurMonde.addChild(this.calqueDemandes);
    this.conteneurMonde.addChild(this.calqueFeux);
    this.conteneurMonde.addChild(this.calqueAutoroutes);
    this.conteneurMonde.addChild(this.calqueVoituresAutoroutes);
    this.conteneurMonde.addChild(this.calqueBadgesAutoroutes);
    this.conteneurMonde.addChild(this.calqueOndesApparition);
    this.conteneurMonde.addChild(this.calqueAlertesUsines);

    this.calqueHachuresEdition.visible = this.modeEdition;
    this.conteneurMonde.addChild(this.calqueHachuresEdition);
    this.conteneurMonde.addChild(this.calqueApercuEdition);

    this.dessinerGrilleEtHachuresEdition();

    this.conteneurMonde.pivot.set(
      largeurMonde / CONFIG_RENDU.diviseurDemiCase,
      hauteurMonde / CONFIG_RENDU.diviseurDemiCase,
    );
  }

  private dessinerReseauRoutierUnifie(
    maisons: readonly Maison[],
    usines: readonly Usine[],
  ): void {
    this.calqueRoutes.clear();
    this.calqueRondsPoints.clear();

    const toutesLesAretes = this.grille.obtenirToutesLesAretes();
    const aretes: AreteConnexion[] = [];
    const aretesFantomes: AreteConnexion[] = [];
    for (const arete of toutesLesAretes) {
      if (
        this.grille.estAreteEnSuppression(
          arete.a.x,
          arete.a.y,
          arete.b.x,
          arete.b.y,
        )
      ) {
        aretesFantomes.push(arete);
      } else {
        aretes.push(arete);
      }
    }
    const rondsPoints = this.grille.obtenirTousLesRondsPoints();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    const segmentsJonctions: Array<{
      ax: number;
      ay: number;
      bx: number;
      by: number;
      largeurContour: number;
      largeurBordure: number;
      largeurAsphalte: number;
    }> = [];

    for (const maison of maisons) {
      const cx = maison.x * TAILLE_CASE_PX + demiCase;
      const cy = maison.y * TAILLE_CASE_PX + demiCase;
      const sx = maison.caseSortie.x * TAILLE_CASE_PX + demiCase;
      const sy = maison.caseSortie.y * TAILLE_CASE_PX + demiCase;
      segmentsJonctions.push({
        ax: cx,
        ay: cy,
        bx: sx,
        by: sy,
        largeurContour: CONFIG_RENDU_ENTITES.largeurContourAlleeMaisonPx,
        largeurBordure:
          CONFIG_RENDU_ENTITES.largeurAlleeMaisonPx +
          CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
        largeurAsphalte: CONFIG_RENDU_ENTITES.largeurAlleeMaisonPx,
      });
    }

    for (const usine of usines) {
      if (usine.estSecondaireDouble) {
        continue;
      }
      const ax = usine.caseAncrageSortie.x * TAILLE_CASE_PX + demiCase;
      const ay = usine.caseAncrageSortie.y * TAILLE_CASE_PX + demiCase;
      const sx = usine.caseSortie.x * TAILLE_CASE_PX + demiCase;
      const sy = usine.caseSortie.y * TAILLE_CASE_PX + demiCase;
      segmentsJonctions.push({
        ax,
        ay,
        bx: sx,
        by: sy,
        largeurContour: CONFIG_ROUTES.largeurContourExterieurPx,
        largeurBordure: CONFIG_ROUTES.largeurBordureClairePx,
        largeurAsphalte: CONFIG_ROUTES.largeurChausseePx,
      });
    }

    // PASSE 1 : Ombres portées unifiées (routes, jonctions et ronds-points)
    const ox = CONFIG_ROUTES.decalageOmbreRouteX;
    const oy = CONFIG_ROUTES.decalageOmbreRouteY;

    if (aretes.length > 0 || segmentsJonctions.length > 0) {
      for (const arete of aretes) {
        const ax = arete.a.x * TAILLE_CASE_PX + demiCase + ox;
        const ay = arete.a.y * TAILLE_CASE_PX + demiCase + oy;
        const bx = arete.b.x * TAILLE_CASE_PX + demiCase + ox;
        const by = arete.b.y * TAILLE_CASE_PX + demiCase + oy;
        this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
      }
      for (const seg of segmentsJonctions) {
        this.calqueRoutes
          .moveTo(seg.ax + ox, seg.ay + oy)
          .lineTo(seg.bx + ox, seg.by + oy);
      }
      this.calqueRoutes.stroke({
        color: this.obtenirThemeEffectif().ombrePortee,
        width: CONFIG_ROUTES.largeurContourExterieurPx,
        alpha: CONFIG_ROUTES.alphaOmbreRoute,
        cap: 'round',
        join: 'round',
      });
    }

    for (const rp of rondsPoints) {
      const cx = rp.x * TAILLE_CASE_PX + demiCase + ox;
      const cy = rp.y * TAILLE_CASE_PX + demiCase + oy;
      this.calqueRoutes
        .circle(
          cx,
          cy,
          CONFIG_RENDU_INFRASTRUCTURES.rayonExterieurContourRondPointPx,
        )
        .fill({
          color: this.obtenirThemeEffectif().ombrePortee,
          alpha: CONFIG_ROUTES.alphaOmbreRoute,
        });
    }

    // PASSE 2 : Contours vectoriels sombres et bordures claires
    const couleurContourRoute = this.obtenirCouleurContourRoute();
    const couleurBordureRoute = this.obtenirCouleurBordureRoute();
    const couleurAsphalte = this.obtenirCouleurAsphalte();

    if (aretes.length > 0) {
      for (const arete of aretes) {
        const ax = arete.a.x * TAILLE_CASE_PX + demiCase;
        const ay = arete.a.y * TAILLE_CASE_PX + demiCase;
        const bx = arete.b.x * TAILLE_CASE_PX + demiCase;
        const by = arete.b.y * TAILLE_CASE_PX + demiCase;
        this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
      }
      this.calqueRoutes.stroke({
        color: couleurContourRoute,
        width: CONFIG_ROUTES.largeurContourExterieurPx,
        cap: 'round',
        join: 'round',
      });
    }

    for (const seg of segmentsJonctions) {
      this.calqueRoutes
        .moveTo(seg.ax, seg.ay)
        .lineTo(seg.bx, seg.by)
        .stroke({
          color: couleurContourRoute,
          width: seg.largeurContour,
          cap: 'round',
        });
    }

    for (const rp of rondsPoints) {
      const cx = rp.x * TAILLE_CASE_PX + demiCase;
      const cy = rp.y * TAILLE_CASE_PX + demiCase;
      this.calqueRoutes
        .circle(
          cx,
          cy,
          CONFIG_RENDU_INFRASTRUCTURES.rayonExterieurContourRondPointPx,
        )
        .fill({ color: couleurContourRoute });
    }

    if (aretes.length > 0) {
      for (const arete of aretes) {
        const ax = arete.a.x * TAILLE_CASE_PX + demiCase;
        const ay = arete.a.y * TAILLE_CASE_PX + demiCase;
        const bx = arete.b.x * TAILLE_CASE_PX + demiCase;
        const by = arete.b.y * TAILLE_CASE_PX + demiCase;
        this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
      }
      this.calqueRoutes.stroke({
        color: couleurBordureRoute,
        width: CONFIG_ROUTES.largeurBordureClairePx,
        cap: 'round',
        join: 'round',
      });
    }

    for (const seg of segmentsJonctions) {
      this.calqueRoutes
        .moveTo(seg.ax, seg.ay)
        .lineTo(seg.bx, seg.by)
        .stroke({
          color: couleurBordureRoute,
          width: seg.largeurBordure,
          cap: 'round',
        });
    }

    for (const rp of rondsPoints) {
      const cx = rp.x * TAILLE_CASE_PX + demiCase;
      const cy = rp.y * TAILLE_CASE_PX + demiCase;
      this.calqueRoutes
        .circle(
          cx,
          cy,
          CONFIG_RENDU_INFRASTRUCTURES.rayonBordureClaireRondPointPx,
        )
        .fill({ color: couleurBordureRoute });
    }

    // PASSE 3 : Remplissage asphalte continu par-dessus tous les contours internes
    if (aretes.length > 0) {
      for (const arete of aretes) {
        const ax = arete.a.x * TAILLE_CASE_PX + demiCase;
        const ay = arete.a.y * TAILLE_CASE_PX + demiCase;
        const bx = arete.b.x * TAILLE_CASE_PX + demiCase;
        const by = arete.b.y * TAILLE_CASE_PX + demiCase;
        this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
      }
      this.calqueRoutes.stroke({
        color: couleurAsphalte,
        width: CONFIG_ROUTES.largeurChausseePx,
        cap: 'round',
        join: 'round',
      });
    }

    for (const seg of segmentsJonctions) {
      this.calqueRoutes
        .moveTo(seg.ax, seg.ay)
        .lineTo(seg.bx, seg.by)
        .stroke({
          color: couleurAsphalte,
          width: seg.largeurAsphalte,
          cap: 'round',
        });
    }

    for (const rp of rondsPoints) {
      const cx = rp.x * TAILLE_CASE_PX + demiCase;
      const cy = rp.y * TAILLE_CASE_PX + demiCase;
      this.calqueRoutes
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonRondPointPx)
        .fill({ color: couleurAsphalte });

      this.calqueRoutes
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonIlotRondPointPx)
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurAnneauInterneIlot })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurBordureIlotRondPoint,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurRambardePx,
        });

      this.calqueRoutes
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonCoeurIlotRondPointPx)
        .fill({ color: this.obtenirCouleurIlotRondPoint() });
    }

    if (aretesFantomes.length > 0) {
      for (const arete of aretesFantomes) {
        const ax = arete.a.x * TAILLE_CASE_PX + demiCase;
        const ay = arete.a.y * TAILLE_CASE_PX + demiCase;
        const bx = arete.b.x * TAILLE_CASE_PX + demiCase;
        const by = arete.b.y * TAILLE_CASE_PX + demiCase;
        this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
      }
      this.calqueRoutes.stroke({
        color: couleurContourRoute,
        width: CONFIG_ROUTES.largeurContourExterieurPx,
        alpha: CONFIG_ROUTES.alphaRouteFantome,
        cap: 'round',
        join: 'round',
      });

      for (const arete of aretesFantomes) {
        const ax = arete.a.x * TAILLE_CASE_PX + demiCase;
        const ay = arete.a.y * TAILLE_CASE_PX + demiCase;
        const bx = arete.b.x * TAILLE_CASE_PX + demiCase;
        const by = arete.b.y * TAILLE_CASE_PX + demiCase;
        this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
      }
      this.calqueRoutes.stroke({
        color: couleurAsphalte,
        width: CONFIG_ROUTES.largeurChausseePx,
        alpha: CONFIG_ROUTES.alphaRouteFantome,
        cap: 'round',
        join: 'round',
      });

      for (const arete of aretesFantomes) {
        const ax = arete.a.x * TAILLE_CASE_PX + demiCase;
        const ay = arete.a.y * TAILLE_CASE_PX + demiCase;
        const bx = arete.b.x * TAILLE_CASE_PX + demiCase;
        const by = arete.b.y * TAILLE_CASE_PX + demiCase;
        this.tracerSegmentPointilles(
          this.calqueRoutes,
          ax,
          ay,
          bx,
          by,
          CONFIG_ROUTES.longueurTiretFantomePx,
          CONFIG_ROUTES.espacementTiretFantomePx,
        );
      }
      this.calqueRoutes.stroke({
        color: CONFIG_ROUTES.couleurTiretsFantome,
        width: CONFIG_ROUTES.epaisseurTiretFantomePx,
        alpha: CONFIG_ROUTES.alphaTiretsFantome,
        cap: 'round',
      });
    }
  }

  private tracerSegmentPointilles(
    gfx: Graphics,
    ax: number,
    ay: number,
    bx: number,
    by: number,
    longueurTiretPx: number,
    espacementTiretPx: number,
  ): void {
    const dx = bx - ax;
    const dy = by - ay;
    const longueurTotale = Math.hypot(dx, dy);
    if (longueurTotale <= CONFIG_ENTITES.seuilDistanceNulle) {
      return;
    }
    const dirX = dx / longueurTotale;
    const dirY = dy / longueurTotale;
    const pas = longueurTiretPx + espacementTiretPx;

    for (let dist = 0; dist < longueurTotale; dist += pas) {
      const fin = Math.min(longueurTotale, dist + longueurTiretPx);
      gfx
        .moveTo(ax + dirX * dist, ay + dirY * dist)
        .lineTo(ax + dirX * fin, ay + dirY * fin);
    }
  }

  private dessinerApercusEdition(): void {
    this.calqueApercuEdition.clear();
    if (!this.modeEdition) {
      return;
    }

    if (this.apercuRondPoint !== null) {
      this.dessinerApercuRondPoint(this.apercuRondPoint);
    }
    if (this.apercuFeu !== null) {
      this.dessinerApercuFeu(this.apercuFeu);
    }
    if (this.apercuAutoroute !== null) {
      this.dessinerApercuAutoroute(this.apercuAutoroute);
    }
  }

  private dessinerApercuRondPoint(apercu: ApercuRondPoint): void {
    const { x, y, valide } = apercu;
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const cx = x * TAILLE_CASE_PX + demiCase;
    const cy = y * TAILLE_CASE_PX + demiCase;

    let couleurApercu: number =
      CONFIG_RENDU_INFRASTRUCTURES.couleurApercuInvalide;
    if (valide) {
      couleurApercu = CONFIG_RENDU_INFRASTRUCTURES.couleurApercuValide;
    }

    const rayonEmprise = CONFIG_INFRASTRUCTURES.rayonEmpriseRondPointCases;
    const tailleBlocCases =
      rayonEmprise * CONFIG_RENDU.diviseurDemiCase + 1;
    const xBloc = (x - rayonEmprise) * TAILLE_CASE_PX;
    const yBloc = (y - rayonEmprise) * TAILLE_CASE_PX;
    const tailleBlocPx = tailleBlocCases * TAILLE_CASE_PX;

    this.calqueApercuEdition
      .roundRect(
        xBloc,
        yBloc,
        tailleBlocPx,
        tailleBlocPx,
        CONFIG_RENDU_ENTITES.rayonUsinePx,
      )
      .fill({
        color: couleurApercu,
        alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaFondApercuRondPoint,
      })
      .stroke({
        color: couleurApercu,
        width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurBordureApercuPx,
      });

    for (let dy = -rayonEmprise; dy <= rayonEmprise; dy += 1) {
      for (let dx = -rayonEmprise; dx <= rayonEmprise; dx += 1) {
        if (dx === 0 && dy === 0) {
          continue;
        }
        const nx = x + dx;
        const ny = y + dy;
        if (this.grille.estCaseRoutiere(nx, ny)) {
          const vx = nx * TAILLE_CASE_PX + demiCase;
          const vy = ny * TAILLE_CASE_PX + demiCase;
          this.calqueApercuEdition
            .moveTo(cx, cy)
            .lineTo(vx, vy)
            .stroke({
              color: couleurApercu,
              width: CONFIG_ROUTES.largeurChausseePx,
              alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaAnneauApercuRondPoint,
              cap: 'round',
            });
        }
      }
    }

    this.calqueApercuEdition
      .circle(
        cx,
        cy,
        CONFIG_RENDU_INFRASTRUCTURES.rayonExterieurContourRondPointPx,
      )
      .fill({
        color: couleurApercu,
        alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaAnneauApercuRondPoint,
      })
      .stroke({
        color: CONFIG_ROUTES.couleurContourVectoriel,
        width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurBordureApercuPx,
      });

    this.calqueApercuEdition
      .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonIlotRondPointPx)
      .fill({
        color: CONFIG_RENDU_INFRASTRUCTURES.couleurIlotRondPoint,
      })
      .stroke({
        color: CONFIG_ROUTES.couleurContourVectoriel,
        width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurRambardePx,
      });
  }

  private dessinerApercuFeu(apercu: ApercuFeu): void {
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const cx = apercu.x * TAILLE_CASE_PX + demiCase;
    const cy = apercu.y * TAILLE_CASE_PX + demiCase;

    let couleurApercu: number =
      CONFIG_RENDU_INFRASTRUCTURES.couleurApercuInvalide;
    if (apercu.valide) {
      couleurApercu = CONFIG_RENDU_INFRASTRUCTURES.couleurApercuValide;
    }

    this.calqueApercuEdition
      .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonHaloApercuFeuPx)
      .fill({
        color: couleurApercu,
        alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaFondApercuFeu,
      })
      .stroke({
        color: couleurApercu,
        width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurBordureApercuPx,
      });

    this.calqueApercuEdition
      .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonBoitierFeuPx)
      .fill({
        color: CONFIG_RENDU_INFRASTRUCTURES.couleurBoitierFeu,
        alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaApercuFeu,
      })
      .stroke({
        color: couleurApercu,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    const d = CONFIG_RENDU_INFRASTRUCTURES.decalagePastilleFeuPx;
    const r = CONFIG_RENDU_INFRASTRUCTURES.rayonPastilleFeuPx;
    let couleurH: number = CONFIG_RENDU_INFRASTRUCTURES.couleurApercuInvalide;
    let couleurV: number = CONFIG_RENDU_INFRASTRUCTURES.couleurApercuInvalide;
    if (apercu.valide) {
      couleurH = CONFIG_RENDU_INFRASTRUCTURES.couleurFeuVert;
      couleurV = CONFIG_RENDU_INFRASTRUCTURES.couleurFeuRouge;
    }

    this.calqueApercuEdition
      .circle(cx - d, cy, r)
      .fill({ color: couleurH, alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaApercuFeu });
    this.calqueApercuEdition
      .circle(cx + d, cy, r)
      .fill({ color: couleurH, alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaApercuFeu });
    this.calqueApercuEdition
      .circle(cx, cy - d, r)
      .fill({ color: couleurV, alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaApercuFeu });
    this.calqueApercuEdition
      .circle(cx, cy + d, r)
      .fill({ color: couleurV, alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaApercuFeu });
  }

  private dessinerApercuAutoroute(apercu: ApercuAutoroute): void {
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const ax = apercu.depart.x * TAILLE_CASE_PX + demiCase;
    const ay = apercu.depart.y * TAILLE_CASE_PX + demiCase;

    let couleurApercu: number =
      CONFIG_RENDU_INFRASTRUCTURES.couleurApercuInvalide;
    if (apercu.valide) {
      couleurApercu = CONFIG_RENDU_INFRASTRUCTURES.couleurApercuValide;
    }

    if (apercu.arrivee !== null) {
      const geom = this.calculerGeometrieBezierAutoroute(
        apercu.depart,
        apercu.arrivee,
      );

      this.calqueApercuEdition
        .moveTo(geom.ax, geom.ay)
        .quadraticCurveTo(geom.cx, geom.cy, geom.bx, geom.by)
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurContourAutoroute,
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurContourAutoroutePx,
          alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaApercuAutoroute,
          cap: 'round',
        });

      this.calqueApercuEdition
        .moveTo(geom.ax, geom.ay)
        .quadraticCurveTo(geom.cx, geom.cy, geom.bx, geom.by)
        .stroke({
          color: couleurApercu,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurArcheApercuAutoroutePx,
          alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaApercuAutoroute,
          cap: 'round',
        });

      this.calqueApercuEdition
        .circle(
          geom.bx,
          geom.by,
          CONFIG_RENDU_INFRASTRUCTURES.rayonAncreApercuAutoroutePx,
        )
        .fill({
          color: couleurApercu,
          alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaFondApercuFeu,
        })
        .stroke({
          color: couleurApercu,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurBordureApercuPx,
        });
    }

    this.calqueApercuEdition
      .circle(
        ax,
        ay,
        CONFIG_RENDU_INFRASTRUCTURES.rayonAncreApercuAutoroutePx,
      )
      .fill({
        color: couleurApercu,
        alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaFondApercuFeu,
      })
      .stroke({
        color: couleurApercu,
        width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurBordureApercuPx,
      });
  }

  private calculerGeometrieBezierAutoroute(
    depart: CoordonneesGrille,
    arrivee: CoordonneesGrille,
  ): GeometrieBezierAutoroute {
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const ax = depart.x * TAILLE_CASE_PX + demiCase;
    const ay = depart.y * TAILLE_CASE_PX + demiCase;
    const bx = arrivee.x * TAILLE_CASE_PX + demiCase;
    const by = arrivee.y * TAILLE_CASE_PX + demiCase;

    const controleGrille = calculerPointControleBezierAutoroute(depart, arrivee);
    const distance = controleGrille.distanceCases * TAILLE_CASE_PX;
    const cx = controleGrille.x * TAILLE_CASE_PX + demiCase;
    const cy = controleGrille.y * TAILLE_CASE_PX + demiCase;

    const milieuX =
      CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * ax +
      CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier * cx +
      CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * bx;
    const milieuY =
      CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * ay +
      CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier * cy +
      CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * by;

    return { ax, ay, cx, cy, bx, by, distance, milieuX, milieuY };
  }

  private dessinerPontsEtTunnels(): void {
    this.calquePontsTunnels.clear();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    const ponts = this.grille.obtenirTousLesPonts();
    for (const pont of ponts) {
      const cx = pont.x * TAILLE_CASE_PX + demiCase;
      const cy = pont.y * TAILLE_CASE_PX + demiCase;
      const demiLargeur =
        CONFIG_RENDU_INFRASTRUCTURES.largeurPontPx /
        CONFIG_RENDU.diviseurDemiCase;
      const largPile = CONFIG_RENDU_INFRASTRUCTURES.largeurPilePontPx;
      const depPile = CONFIG_RENDU_INFRASTRUCTURES.depassementPilePontPx;
      const estFantome = this.grille.estCaseEnSuppression(pont.x, pont.y);
      let alphaOuvrage = 1;
      if (estFantome) {
        alphaOuvrage = CONFIG_ROUTES.alphaRouteFantome;
      }

      this.calquePontsTunnels
        .roundRect(
          cx - largPile / CONFIG_RENDU.diviseurDemiCase,
          cy - demiLargeur - depPile,
          largPile,
          CONFIG_RENDU_INFRASTRUCTURES.largeurPontPx +
            depPile * CONFIG_RENDU.diviseurDemiCase,
          CONFIG_RENDU_ENTITES.rayonPareBrisePx,
        )
        .fill({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurPilePont,
          alpha: alphaOuvrage,
        })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurRambardePont,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurRambardePx,
          alpha: alphaOuvrage,
        });

      this.calquePontsTunnels
        .roundRect(
          cx - demiLargeur,
          cy - demiLargeur,
          CONFIG_RENDU_INFRASTRUCTURES.largeurPontPx,
          CONFIG_RENDU_INFRASTRUCTURES.largeurPontPx,
          CONFIG_RENDU_ENTITES.rayonMaisonPx,
        )
        .fill({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurTablierPont,
          alpha: alphaOuvrage,
        })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurRambardePont,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurRambardePx,
          alpha: alphaOuvrage,
        });

      if (estFantome) {
        const gauche = cx - demiLargeur;
        const droite = cx + demiLargeur;
        const haut = cy - demiLargeur;
        const bas = cy + demiLargeur;
        this.tracerSegmentPointilles(
          this.calquePontsTunnels,
          gauche,
          haut,
          droite,
          haut,
          CONFIG_ROUTES.longueurTiretFantomePx,
          CONFIG_ROUTES.espacementTiretFantomePx,
        );
        this.tracerSegmentPointilles(
          this.calquePontsTunnels,
          gauche,
          bas,
          droite,
          bas,
          CONFIG_ROUTES.longueurTiretFantomePx,
          CONFIG_ROUTES.espacementTiretFantomePx,
        );
        this.calquePontsTunnels.stroke({
          color: CONFIG_ROUTES.couleurTiretsFantome,
          width: CONFIG_ROUTES.epaisseurTiretFantomePx,
          alpha: CONFIG_ROUTES.alphaTiretsFantome,
          cap: 'round',
        });
      }
    }

    const tunnels = this.grille.obtenirTousLesTunnels();
    for (const tunnel of tunnels) {
      const cx = tunnel.x * TAILLE_CASE_PX + demiCase;
      const cy = tunnel.y * TAILLE_CASE_PX + demiCase;
      const rExt = CONFIG_RENDU_INFRASTRUCTURES.rayonTunnelPx;
      const rInt = CONFIG_RENDU_INFRASTRUCTURES.rayonEntreeTunnelPx;
      const estFantome = this.grille.estCaseEnSuppression(tunnel.x, tunnel.y);
      let alphaOuvrage = 1;
      if (estFantome) {
        alphaOuvrage = CONFIG_ROUTES.alphaRouteFantome;
      }

      this.calquePontsTunnels
        .roundRect(
          cx - rExt,
          cy - rExt,
          rExt * CONFIG_RENDU.diviseurDemiCase,
          rExt * CONFIG_RENDU.diviseurDemiCase,
          rExt,
        )
        .fill({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurPortailTunnel,
          alpha: alphaOuvrage,
        })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurEntreeTunnel,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurContourTunnelPx,
          alpha: alphaOuvrage,
        });

      this.calquePontsTunnels.circle(cx, cy, rInt).fill({
        color: CONFIG_RENDU_INFRASTRUCTURES.couleurEntreeTunnel,
        alpha: alphaOuvrage,
      });

      if (estFantome) {
        this.tracerSegmentPointilles(
          this.calquePontsTunnels,
          cx - rExt,
          cy - rExt,
          cx + rExt,
          cy - rExt,
          CONFIG_ROUTES.longueurTiretFantomePx,
          CONFIG_ROUTES.espacementTiretFantomePx,
        );
        this.tracerSegmentPointilles(
          this.calquePontsTunnels,
          cx - rExt,
          cy + rExt,
          cx + rExt,
          cy + rExt,
          CONFIG_ROUTES.longueurTiretFantomePx,
          CONFIG_ROUTES.espacementTiretFantomePx,
        );
        this.calquePontsTunnels.stroke({
          color: CONFIG_ROUTES.couleurTiretsFantome,
          width: CONFIG_ROUTES.epaisseurTiretFantomePx,
          alpha: CONFIG_ROUTES.alphaTiretsFantome,
          cap: 'round',
        });
      }
    }
  }

  private dessinerFeux(): void {
    this.calqueFeux.clear();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const feux = this.grille.obtenirTousLesFeux();

    for (const feu of feux) {
      const cx = feu.x * TAILLE_CASE_PX + demiCase;
      const cy = feu.y * TAILLE_CASE_PX + demiCase;

      this.calqueFeux
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonBoitierFeuPx)
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurBoitierFeu })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurContourBoitierFeu,
          width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
        });

      let couleurH: number;
      let couleurV: number;
      if (feu.axeVert === 'HORIZONTAL') {
        couleurH = CONFIG_RENDU_INFRASTRUCTURES.couleurFeuVert;
        couleurV = CONFIG_RENDU_INFRASTRUCTURES.couleurFeuRouge;
      } else {
        couleurH = CONFIG_RENDU_INFRASTRUCTURES.couleurFeuRouge;
        couleurV = CONFIG_RENDU_INFRASTRUCTURES.couleurFeuVert;
      }

      const d = CONFIG_RENDU_INFRASTRUCTURES.decalagePastilleFeuPx;
      const r = CONFIG_RENDU_INFRASTRUCTURES.rayonPastilleFeuPx;

      this.calqueFeux.circle(cx - d, cy, r).fill({ color: couleurH });
      this.calqueFeux.circle(cx + d, cy, r).fill({ color: couleurH });
      this.calqueFeux.circle(cx, cy - d, r).fill({ color: couleurV });
      this.calqueFeux.circle(cx, cy + d, r).fill({ color: couleurV });
    }
  }

  private dessinerAutoroutes(): void {
    this.calqueAutoroutes.removeChildren();
    this.calqueBadgesAutoroutes.removeChildren();
    const autoroutes = this.grille.obtenirToutesLesAutoroutes();
    if (autoroutes.length === 0) {
      return;
    }

    const gfxOmbres = new Graphics();
    gfxOmbres.alpha = CONFIG_RENDU_INFRASTRUCTURES.opaciteOmbreAutoroute;
    this.calqueAutoroutes.addChild(gfxOmbres);

    const gfxCorps = new Graphics();
    gfxCorps.alpha = CONFIG_RENDU_INFRASTRUCTURES.opaciteAutoroute;
    this.calqueAutoroutes.addChild(gfxCorps);

    const gfxBadges = new Graphics();
    this.calqueBadgesAutoroutes.addChild(gfxBadges);

    const ox = CONFIG_RENDU_INFRASTRUCTURES.decalageOmbreAutorouteX;
    const oy = CONFIG_RENDU_INFRASTRUCTURES.decalageOmbreAutorouteY;

    for (const auto of autoroutes) {
      if (auto.id === this.idAutorouteEnDeplacement) {
        continue;
      }

      const geom = this.calculerGeometrieBezierAutoroute(
        auto.depart,
        auto.arrivee,
      );

      gfxOmbres
        .moveTo(geom.ax + ox, geom.ay + oy)
        .quadraticCurveTo(
          geom.cx + ox,
          geom.cy + oy,
          geom.bx + ox,
          geom.by + oy,
        )
        .stroke({
          color: this.obtenirThemeEffectif().ombrePortee,
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurContourAutoroutePx,
          cap: 'round',
        });

      this.dessinerPilesAutoroute(
        gfxCorps,
        geom.ax,
        geom.ay,
        geom.cx,
        geom.cy,
        geom.bx,
        geom.by,
        geom.distance,
      );

      gfxCorps
        .moveTo(geom.ax, geom.ay)
        .quadraticCurveTo(geom.cx, geom.cy, geom.bx, geom.by)
        .stroke({
          color: this.obtenirCouleurContourRoute(),
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurContourAutoroutePx,
          cap: 'round',
        });

      gfxCorps
        .moveTo(geom.ax, geom.ay)
        .quadraticCurveTo(geom.cx, geom.cy, geom.bx, geom.by)
        .stroke({
          color: this.obtenirCouleurBordureRoute(),
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurBordureClaireAutoroutePx,
          cap: 'round',
        });

      gfxCorps
        .moveTo(geom.ax, geom.ay)
        .quadraticCurveTo(geom.cx, geom.cy, geom.bx, geom.by)
        .stroke({
          color: this.obtenirCouleurAsphalte(),
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurAutoroutePx,
          cap: 'round',
        });

      gfxBadges
        .circle(
          geom.milieuX,
          geom.milieuY,
          CONFIG_RENDU_INFRASTRUCTURES.rayonBadgeAutoroutePx,
        )
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurBadgeAutoroute })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurBordureBadgeAutoroute,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurBordureBadgeAutoroutePx,
        });

      const etiquette = new Text({
        text: String(auto.numero),
        style: {
          fill: CONFIG_RENDU_INFRASTRUCTURES.couleurTexteBadgeAutoroute,
          fontSize: CONFIG_RENDU_INFRASTRUCTURES.taillePoliceBadgeAutoroutePx,
          fontWeight: 'bold',
          fontFamily: 'Inter, Segoe UI, sans-serif',
        },
      });
      etiquette.anchor.set(
        CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier,
      );
      etiquette.position.set(geom.milieuX, geom.milieuY);
      this.calqueBadgesAutoroutes.addChild(etiquette);
    }
  }

  private evaluerPointBezierQuadratique(
    ax: number,
    ay: number,
    cx: number,
    cy: number,
    bx: number,
    by: number,
    t: number,
  ): { x: number; y: number; tx: number; ty: number } {
    const unMoinsT = 1 - t;
    const x =
      unMoinsT * unMoinsT * ax +
      CONFIG_RENDU.diviseurDemiCase * unMoinsT * t * cx +
      t * t * bx;
    const y =
      unMoinsT * unMoinsT * ay +
      CONFIG_RENDU.diviseurDemiCase * unMoinsT * t * cy +
      t * t * by;
    const dx =
      CONFIG_RENDU.diviseurDemiCase * unMoinsT * (cx - ax) +
      CONFIG_RENDU.diviseurDemiCase * t * (bx - cx);
    const dy =
      CONFIG_RENDU.diviseurDemiCase * unMoinsT * (cy - ay) +
      CONFIG_RENDU.diviseurDemiCase * t * (by - cy);
    const norme = Math.hypot(dx, dy);
    let tx = 1;
    let ty = 0;
    if (norme > 0) {
      tx = dx / norme;
      ty = dy / norme;
    }
    return { x, y, tx, ty };
  }

  private dessinerPilesAutoroute(
    gfx: Graphics,
    ax: number,
    ay: number,
    cx: number,
    cy: number,
    bx: number,
    by: number,
    distance: number,
  ): void {
    const nbPiles = Math.max(
      CONFIG_RENDU.diviseurDemiCase,
      Math.floor(
        distance / CONFIG_RENDU_INFRASTRUCTURES.espacementPilesAutoroutePx,
      ),
    );
    const portee = CONFIG_RENDU_INFRASTRUCTURES.porteeLatPileAutoroutePx;
    const demiBase =
      CONFIG_RENDU_INFRASTRUCTURES.largeurBasePileAutoroutePx /
      CONFIG_RENDU.diviseurDemiCase;
    const demiSommet =
      CONFIG_RENDU_INFRASTRUCTURES.largeurSommetPileAutoroutePx /
      CONFIG_RENDU.diviseurDemiCase;

    for (let i = 1; i < nbPiles; i += 1) {
      const t = i / nbPiles;
      const pt = this.evaluerPointBezierQuadratique(ax, ay, cx, cy, bx, by, t);
      const nx = -pt.ty;
      const ny = pt.tx;

      const signes: readonly number[] = [-1, 1];
      for (const s of signes) {
        const bx1 = pt.x - pt.tx * demiBase;
        const by1 = pt.y - pt.ty * demiBase;
        const bx2 = pt.x + pt.tx * demiBase;
        const by2 = pt.y + pt.ty * demiBase;
        const sx2 = pt.x + nx * portee * s + pt.tx * demiSommet;
        const sy2 = pt.y + ny * portee * s + pt.ty * demiSommet;
        const sx1 = pt.x + nx * portee * s - pt.tx * demiSommet;
        const sy1 = pt.y + ny * portee * s - pt.ty * demiSommet;

        gfx
          .poly([bx1, by1, bx2, by2, sx2, sy2, sx1, sy1])
          .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurPileAutoroute })
          .stroke({
            color: CONFIG_RENDU_INFRASTRUCTURES.couleurContourAutoroute,
            width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
          });
      }
    }
  }

  private dessinerBatiments(
    maisons: readonly Maison[],
    usines: readonly Usine[],
  ): void {
    this.calqueBatiments.clear();
    this.calqueToitsMaisons.clear();
    this.calqueToitsUsines.clear();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    for (const maison of maisons) {
      this.dessinerMaisonVectorielle(maison, demiCase);
    }

    for (const usine of usines) {
      if (usine.estSecondaireDouble) {
        continue;
      }
      this.dessinerUsineVectorielle(usine, demiCase);
    }
  }

  private dessinerSymboleDaltonien(
    gfx: Graphics,
    couleur: CouleurReseau,
    cx: number,
    cy: number,
    rayon: number,
  ): void {
    const symbole = SYMBOLES_DALTONIEN[couleur];
    if (symbole === 'CERCLE') {
      gfx.circle(cx, cy, rayon);
    } else if (symbole === 'TRIANGLE') {
      const hHaut = rayon * CONFIG_MODE_DALTONIEN.facteurHauteurTriangleHaut;
      const hBas = rayon * CONFIG_MODE_DALTONIEN.facteurHauteurTriangleBas;
      const demiBase = rayon * CONFIG_MODE_DALTONIEN.facteurLargeurTriangle;
      gfx.poly([
        cx,
        cy - hHaut,
        cx + demiBase,
        cy + hBas,
        cx - demiBase,
        cy + hBas,
      ]);
    } else if (symbole === 'CARRE') {
      gfx.rect(
        cx - rayon,
        cy - rayon,
        rayon * CONFIG_RENDU.diviseurDemiCase,
        rayon * CONFIG_RENDU.diviseurDemiCase,
      );
    } else if (symbole === 'LOSANGE') {
      gfx.poly([cx, cy - rayon, cx + rayon, cy, cx, cy + rayon, cx - rayon, cy]);
    } else {
      const demiEp = rayon * CONFIG_MODE_DALTONIEN.facteurEpaisseurCroix;
      gfx.poly([
        cx - demiEp,
        cy - rayon,
        cx + demiEp,
        cy - rayon,
        cx + demiEp,
        cy - demiEp,
        cx + rayon,
        cy - demiEp,
        cx + rayon,
        cy + demiEp,
        cx + demiEp,
        cy + demiEp,
        cx + demiEp,
        cy + rayon,
        cx - demiEp,
        cy + rayon,
        cx - demiEp,
        cy + demiEp,
        cx - rayon,
        cy + demiEp,
        cx - rayon,
        cy - demiEp,
        cx - demiEp,
        cy - demiEp,
      ]);
    }

    gfx
      .fill({ color: CONFIG_MODE_DALTONIEN.couleurSymbole })
      .stroke({
        color: CONFIG_MODE_DALTONIEN.couleurContourSymbole,
        width: CONFIG_MODE_DALTONIEN.epaisseurContourSymbolePx,
        join: 'round',
      });
  }

  private projeterPointLocal(
    cx: number,
    cy: number,
    cosAngle: number,
    sinAngle: number,
    lx: number,
    ly: number,
  ): { x: number; y: number } {
    return {
      x: cx + lx * cosAngle - ly * sinAngle,
      y: cy + lx * sinAngle + ly * cosAngle,
    };
  }

  private projeterPolygoneLocal(
    cx: number,
    cy: number,
    cosAngle: number,
    sinAngle: number,
    sommets: readonly { readonly x: number; readonly y: number }[],
  ): number[] {
    const coordonnees: number[] = [];
    for (const s of sommets) {
      const p = this.projeterPointLocal(cx, cy, cosAngle, sinAngle, s.x, s.y);
      coordonnees.push(p.x, p.y);
    }
    return coordonnees;
  }

  private dessinerMaisonVectorielle(maison: Maison, demiCase: number): void {
    const cx = maison.x * TAILLE_CASE_PX + demiCase;
    const cy = maison.y * TAILLE_CASE_PX + demiCase;

    const taille = CONFIG_RENDU_ENTITES.tailleMaisonPx;
    const demiTaille = taille / CONFIG_RENDU_ENTITES.diviseurMoitie;
    const palette = COULEURS_RESEAU[maison.couleur];
    const angle = Math.atan2(
      maison.caseSortie.y - maison.y,
      maison.caseSortie.x - maison.x,
    );
    const cosAngle = Math.cos(angle);
    const sinAngle = Math.sin(angle);

    const contourLocal = [
      { x: -demiTaille, y: -demiTaille },
      { x: demiTaille, y: -demiTaille },
      { x: demiTaille, y: demiTaille },
      { x: -demiTaille, y: demiTaille },
    ];

    const polyOmbre = this.projeterPolygoneLocal(
      cx + CONFIG_RENDU_ENTITES.decalageOmbreEntiteX,
      cy + CONFIG_RENDU_ENTITES.decalageOmbreEntiteY,
      cosAngle,
      sinAngle,
      contourLocal,
    );
    this.calqueBatiments.poly(polyOmbre).fill({
      color: this.obtenirThemeEffectif().ombrePortee,
      alpha: CONFIG_RENDU_ENTITES.alphaOmbreEntite,
    });

    const debutParvis = CONFIG_RENDU_ENTITES.debutParvisGaragePx;
    const finParvis = CONFIG_RENDU_ENTITES.finParvisGaragePx;
    const demiLargeurParvis = CONFIG_RENDU_ENTITES.demiLargeurParvisGaragePx;
    const polyParvisGarage = this.projeterPolygoneLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      [
        { x: debutParvis, y: -demiLargeurParvis },
        { x: finParvis, y: -demiLargeurParvis },
        { x: finParvis, y: demiLargeurParvis },
        { x: debutParvis, y: demiLargeurParvis },
      ],
    );
    this.calqueBatiments
      .poly(polyParvisGarage)
      .fill({ color: this.obtenirCouleurAsphalte() })
      .stroke({
        color: this.obtenirCouleurContourRoute(),
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
        join: 'round',
      });

    const pSeparateurDebut = this.projeterPointLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      debutParvis,
      0,
    );
    const pSeparateurFin = this.projeterPointLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      finParvis,
      0,
    );
    this.calqueBatiments
      .moveTo(pSeparateurDebut.x, pSeparateurDebut.y)
      .lineTo(pSeparateurFin.x, pSeparateurFin.y)
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurMarquageParking,
        width: CONFIG_RENDU_ENTITES.epaisseurLigneSeparationGaragePx,
        alpha: CONFIG_RENDU_ENTITES.alphaLigneSeparationGarage,
        cap: 'round',
      });

    const polyCorps = this.projeterPolygoneLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      contourLocal,
    );
    this.calqueToitsMaisons
      .poly(polyCorps)
      .fill({ color: palette.principal })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
        join: 'round',
      });

    const polyPanClair = this.projeterPolygoneLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      [
        { x: -demiTaille, y: 0 },
        { x: 0, y: -demiTaille },
        { x: demiTaille, y: -demiTaille },
        { x: demiTaille, y: 0 },
      ],
    );
    this.calqueToitsMaisons.poly(polyPanClair).fill({ color: palette.clair });

    const polyPanFonce = this.projeterPolygoneLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      [
        { x: -demiTaille, y: 0 },
        { x: demiTaille, y: 0 },
        { x: demiTaille, y: demiTaille },
        { x: 0, y: demiTaille },
      ],
    );
    this.calqueToitsMaisons.poly(polyPanFonce).fill({ color: palette.fonce });

    const pArriereCentre = this.projeterPointLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      -demiTaille,
      0,
    );
    const pAvantCentre = this.projeterPointLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      demiTaille,
      0,
    );
    const pArriereHaut = this.projeterPointLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      -demiTaille,
      -demiTaille,
    );
    const pArriereBas = this.projeterPointLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      -demiTaille,
      demiTaille,
    );

    this.calqueToitsMaisons
      .moveTo(pArriereCentre.x, pArriereCentre.y)
      .lineTo(pAvantCentre.x, pAvantCentre.y)
      .moveTo(pArriereHaut.x, pArriereHaut.y)
      .lineTo(cx, cy)
      .lineTo(pArriereBas.x, pArriereBas.y)
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
        join: 'round',
      });

    const tailleLucarne = CONFIG_RENDU_ENTITES.tailleLucarneMaisonPx;
    const decLucarne = CONFIG_RENDU_ENTITES.decalageLucarneMaisonPx;
    const lx0 = decLucarne - tailleLucarne;
    const ly0 = -decLucarne;
    const polyLucarne = this.projeterPolygoneLocal(
      cx,
      cy,
      cosAngle,
      sinAngle,
      [
        { x: lx0, y: ly0 },
        { x: lx0 + tailleLucarne, y: ly0 },
        { x: lx0 + tailleLucarne, y: ly0 + tailleLucarne },
        { x: lx0, y: ly0 + tailleLucarne },
      ],
    );
    this.calqueToitsMaisons
      .poly(polyLucarne)
      .fill({ color: palette.principal })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
        join: 'round',
      });

    this.calqueToitsMaisons.poly(polyCorps).stroke({
      color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
      width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
      join: 'round',
    });

    if (this.modeDaltonienActif) {
      this.dessinerSymboleDaltonien(
        this.calqueToitsMaisons,
        maison.couleur,
        cx,
        cy,
        CONFIG_MODE_DALTONIEN.rayonSymboleMaisonPx,
      );
    }
  }

  private dessinerUsineVectorielle(usine: Usine, demiCase: number): void {
    const marge = CONFIG_RENDU_ENTITES.margeExterieureUsinePx;
    const estNiveau2Principal = usine.niveau >= NIVEAU_USINE_AGRANDIE;
    const estAgrandieVisuelle =
      usine.usinePartenaire === null && estNiveau2Principal;

    let extensionX = 0;
    let extensionHauteur = 0;
    if (estAgrandieVisuelle) {
      extensionX = CONFIG_RENDU_ENTITES.extensionLargeurVisuelleNiveau2Px;
      extensionHauteur = CONFIG_RENDU_ENTITES.extensionHauteurVisuelleNiveau2Px;
    }

    const x0 = usine.x * TAILLE_CASE_PX + marge - extensionX;
    const y0 = usine.y * TAILLE_CASE_PX + marge;
    const largeur =
      usine.largeurCases * TAILLE_CASE_PX -
      marge * CONFIG_RENDU_ENTITES.diviseurMoitie +
      extensionX * CONFIG_RENDU_ENTITES.diviseurMoitie;
    const hauteur =
      usine.hauteurCases * TAILLE_CASE_PX -
      marge * CONFIG_RENDU_ENTITES.diviseurMoitie +
      extensionHauteur;
    const rayon = CONFIG_RENDU_ENTITES.rayonUsinePx;

    this.calqueBatiments
      .roundRect(
        x0 + CONFIG_RENDU_ENTITES.decalageOmbreEntiteX,
        y0 + CONFIG_RENDU_ENTITES.decalageOmbreEntiteY,
        largeur,
        hauteur,
        rayon,
      )
      .fill({
        color: this.obtenirThemeEffectif().ombrePortee,
        alpha: CONFIG_RENDU_ENTITES.alphaOmbreEntite,
      });

    this.calqueBatiments
      .roundRect(x0, y0, largeur, hauteur, rayon)
      .fill({ color: this.obtenirCouleurAsphalte() })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
      });

    const palettePrincipale = COULEURS_RESEAU[usine.couleur];
    if (estNiveau2Principal) {
      const margeInterne = CONFIG_RENDU_ENTITES.margeBordureInterneParkingNiv2Px;
      this.calqueBatiments
        .roundRect(
          x0 + margeInterne,
          y0 + margeInterne,
          largeur - margeInterne * CONFIG_RENDU_ENTITES.diviseurMoitie,
          hauteur - margeInterne * CONFIG_RENDU_ENTITES.diviseurMoitie,
          rayon,
        )
        .stroke({
          color: CONFIG_RENDU_ENTITES.couleurBordureParkingUsine,
          width: CONFIG_RENDU_ENTITES.epaisseurBordureAccesNiveau2Px,
        });

      const hauteurBandeAcces = CONFIG_RENDU_ENTITES.hauteurBandeAccesNiveau2Px;
      this.calqueBatiments
        .roundRect(
          x0 + margeInterne,
          y0 + hauteur - hauteurBandeAcces - margeInterne,
          largeur - margeInterne * CONFIG_RENDU_ENTITES.diviseurMoitie,
          hauteurBandeAcces,
          hauteurBandeAcces / CONFIG_RENDU_ENTITES.diviseurMoitie,
        )
        .fill({ color: palettePrincipale.principal });
    }

    this.dessinerOuvertureAccesParking(usine, x0, y0, largeur, hauteur, demiCase);

    let places = CONFIG_PARKING_USINE.placesSimpleDepuisOrigineCases;
    let demiLargeurPlaceCases: number =
      CONFIG_PARKING_USINE.demiLargeurPlaceCases;
    if (usine.usinePartenaire !== null) {
      places = CONFIG_PARKING_USINE.placesDoubleDepuisOrigineCases;
    } else if (estNiveau2Principal) {
      places = CONFIG_PARKING_USINE.placesSimpleNiveau2DepuisOrigineCases;
      demiLargeurPlaceCases =
        CONFIG_PARKING_USINE.demiLargeurPlaceNiveau2Cases;
    }

    const demiLargeurPlacePx = demiLargeurPlaceCases * TAILLE_CASE_PX;
    const yBas = y0 + hauteur - CONFIG_PARKING_USINE.margeParkingBasPx;
    const yHaut = yBas - CONFIG_PARKING_USINE.hauteurLigneParkingPx;

    for (let i = 0; i < places.length; i += 1) {
      const centrePlaceX =
        (usine.x + places[i].decalageX) * TAILLE_CASE_PX + demiCase;
      const bordGaucheX = centrePlaceX - demiLargeurPlacePx;
      const bordDroitX = centrePlaceX + demiLargeurPlacePx;
      this.calqueBatiments
        .moveTo(bordGaucheX, yHaut)
        .lineTo(bordGaucheX, yBas);

      if (estNiveau2Principal) {
        this.calqueBatiments
          .moveTo(bordGaucheX, yHaut)
          .lineTo(bordDroitX, yHaut);
      }

      if (i === places.length - 1) {
        this.calqueBatiments
          .moveTo(bordDroitX, yHaut)
          .lineTo(bordDroitX, yBas);
      }
    }
    this.calqueBatiments.stroke({
      color: CONFIG_RENDU_ENTITES.couleurMarquageParking,
      width: CONFIG_RENDU_ENTITES.epaisseurMarquageParking,
      alpha: CONFIG_RENDU_ENTITES.alphaMarquageParking,
      cap: 'round',
    });

    const xHach = x0 + CONFIG_PARKING_USINE.margeParkingBasPx;
    const largHach = CONFIG_RENDU_ENTITES.largeurZoneHachureePx;
    const hautHach = CONFIG_RENDU_ENTITES.hauteurZoneHachureePx;
    this.calqueBatiments
      .rect(xHach, yBas - hautHach, largHach, hautHach)
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurHachuresParking,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });
    const nbHach = CONFIG_RENDU_ENTITES.nbLignesHachuresParking;
    for (let h = 1; h <= nbHach; h += 1) {
      const yh = yBas - (hautHach * h) / (nbHach + 1);
      this.calqueBatiments
        .moveTo(xHach, yh)
        .lineTo(xHach + largHach, yh - largHach / CONFIG_RENDU_ENTITES.diviseurTiers);
    }
    this.calqueBatiments.stroke({
      color: CONFIG_RENDU_ENTITES.couleurHachuresParking,
      width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
    });

    if (usine.usinePartenaire === null) {
      let hauteurToit = CONFIG_RENDU_ENTITES.hauteurToitUsinePx;
      if (estNiveau2Principal) {
        hauteurToit += CONFIG_RENDU_ENTITES.surplusHauteurToitNiveau2Px;
        this.dessinerBlocToitUsineNiveau2(
          x0,
          y0,
          largeur,
          hauteurToit,
          rayon,
          palettePrincipale.principal,
          palettePrincipale.fonce,
          palettePrincipale.clair,
          true,
        );
      } else {
        this.dessinerBlocToitUsineIndustrielle(
          x0,
          y0,
          largeur,
          hauteurToit,
          rayon,
          palettePrincipale.principal,
          palettePrincipale.fonce,
          palettePrincipale.clair,
        );
      }

      if (this.modeDaltonienActif) {
        this.dessinerSymboleDaltonien(
          this.calqueToitsUsines,
          usine.couleur,
          x0 + CONFIG_MODE_DALTONIEN.decalageSymboleUsineXPx,
          y0 + CONFIG_MODE_DALTONIEN.decalageSymboleUsineYPx,
          CONFIG_MODE_DALTONIEN.rayonSymboleUsinePx,
        );
      }
    } else {
      const ecart = CONFIG_RENDU_ENTITES.ecartToitsDoubleUsinePx;
      const largeurDemiToit =
        (largeur - ecart) / CONFIG_RENDU_ENTITES.diviseurMoitie;
      const palettePartenaire =
        COULEURS_RESEAU[usine.usinePartenaire.couleur];
      const estNiveau2Partenaire =
        usine.usinePartenaire.niveau >= NIVEAU_USINE_AGRANDIE;

      let hauteurToitPrincipal = CONFIG_RENDU_ENTITES.hauteurToitUsinePx;
      if (estNiveau2Principal) {
        hauteurToitPrincipal += CONFIG_RENDU_ENTITES.surplusHauteurToitNiveau2Px;
        this.dessinerBlocToitUsineNiveau2(
          x0,
          y0,
          largeurDemiToit,
          hauteurToitPrincipal,
          rayon,
          palettePrincipale.principal,
          palettePrincipale.fonce,
          palettePrincipale.clair,
          false,
        );
      } else {
        this.dessinerBlocToitUsineIndustrielle(
          x0,
          y0,
          largeurDemiToit,
          hauteurToitPrincipal,
          rayon,
          palettePrincipale.principal,
          palettePrincipale.fonce,
          palettePrincipale.clair,
        );
      }

      let hauteurToitPartenaire = CONFIG_RENDU_ENTITES.hauteurToitUsinePx;
      if (estNiveau2Partenaire) {
        hauteurToitPartenaire += CONFIG_RENDU_ENTITES.surplusHauteurToitNiveau2Px;
        this.dessinerBlocToitUsineNiveau2(
          x0 + largeurDemiToit + ecart,
          y0,
          largeurDemiToit,
          hauteurToitPartenaire,
          rayon,
          palettePartenaire.principal,
          palettePartenaire.fonce,
          palettePartenaire.clair,
          false,
        );
      } else {
        this.dessinerBlocToitUsineIndustrielle(
          x0 + largeurDemiToit + ecart,
          y0,
          largeurDemiToit,
          hauteurToitPartenaire,
          rayon,
          palettePartenaire.principal,
          palettePartenaire.fonce,
          palettePartenaire.clair,
        );
      }

      if (this.modeDaltonienActif) {
        this.dessinerSymboleDaltonien(
          this.calqueToitsUsines,
          usine.couleur,
          x0 + CONFIG_MODE_DALTONIEN.decalageSymboleUsineXPx,
          y0 + CONFIG_MODE_DALTONIEN.decalageSymboleUsineYPx,
          CONFIG_MODE_DALTONIEN.rayonSymboleUsinePx,
        );
        this.dessinerSymboleDaltonien(
          this.calqueToitsUsines,
          usine.usinePartenaire.couleur,
          x0 +
            largeurDemiToit +
            ecart +
            CONFIG_MODE_DALTONIEN.decalageSymboleUsineXPx,
          y0 + CONFIG_MODE_DALTONIEN.decalageSymboleUsineYPx,
          CONFIG_MODE_DALTONIEN.rayonSymboleUsinePx,
        );
      }
    }
  }

  private dessinerOuvertureAccesParking(
    usine: Usine,
    x0: number,
    y0: number,
    largeur: number,
    hauteur: number,
    demiCase: number,
  ): void {
    const dx = usine.caseSortie.x - usine.caseAncrageSortie.x;
    const dy = usine.caseSortie.y - usine.caseAncrageSortie.y;
    if (dx === 0 && dy === 0) {
      return;
    }

    const ax = usine.caseAncrageSortie.x * TAILLE_CASE_PX + demiCase;
    const ay = usine.caseAncrageSortie.y * TAILLE_CASE_PX + demiCase;

    let bordX = ax;
    let bordY = y0 + hauteur;
    if (dy < 0) {
      bordY = y0;
    } else if (dx < 0) {
      bordX = x0;
      bordY = ay;
    } else if (dx > 0) {
      bordX = x0 + largeur;
      bordY = ay;
    }

    const angle = Math.atan2(dy, dx);
    const cosAngle = Math.cos(angle);
    const sinAngle = Math.sin(angle);
    const demiProfondeur =
      CONFIG_RENDU_ENTITES.profondeurOuvertureAccesParkingPx /
      CONFIG_RENDU_ENTITES.diviseurMoitie;
    const demiLargeurAsphalte =
      CONFIG_ROUTES.largeurChausseePx / CONFIG_RENDU_ENTITES.diviseurMoitie;

    const polyOuverture = this.projeterPolygoneLocal(
      bordX,
      bordY,
      cosAngle,
      sinAngle,
      [
        { x: -demiProfondeur, y: -demiLargeurAsphalte },
        { x: demiProfondeur, y: -demiLargeurAsphalte },
        { x: demiProfondeur, y: demiLargeurAsphalte },
        { x: -demiProfondeur, y: demiLargeurAsphalte },
      ],
    );
    this.calqueBatiments
      .poly(polyOuverture)
      .fill({ color: this.obtenirCouleurAsphalte() });
  }

  private dessinerChemineeUsine(
    chemX: number,
    chemY: number,
    couleurFoncee: number,
    couleurClaire: number,
  ): void {
    this.calqueToitsUsines
      .circle(chemX, chemY, CONFIG_RENDU_ENTITES.rayonBaseChemineePx)
      .fill({ color: couleurFoncee })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    this.calqueToitsUsines
      .circle(chemX, chemY - 2, CONFIG_RENDU_ENTITES.rayonSommetChemineePx)
      .fill({ color: couleurClaire })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    this.calqueToitsUsines
      .circle(chemX, chemY - 2, CONFIG_RENDU_ENTITES.rayonBoucheChemineePx)
      .fill({ color: CONFIG_RENDU_ENTITES.couleurContourVectoriel });
  }

  private dessinerBlocToitUsineIndustrielle(
    x0: number,
    y0: number,
    largeur: number,
    hauteurToit: number,
    rayon: number,
    couleurPrincipale: number,
    couleurFoncee: number,
    couleurClaire: number,
    estNiveau2 = false,
  ): void {
    const largExtGauche =
      largeur * CONFIG_RENDU_ENTITES.ratioLargeurExtensionGaucheUsine;
    const hautExtGauche = CONFIG_RENDU_ENTITES.hauteurExtensionGaucheUsinePx;

    if (estNiveau2) {
      const largMod2 =
        largeur * CONFIG_RENDU_ENTITES.ratioLargeurModuleSecondaireNiveau2;
      const xMod2 = x0 + largeur - largMod2;
      this.calqueToitsUsines
        .roundRect(
          xMod2,
          y0 +
            hauteurToit -
            CONFIG_RENDU_ENTITES.hauteurModuleSecondaireNiveau2Px /
              CONFIG_RENDU_ENTITES.diviseurMoitie,
          largMod2,
          CONFIG_RENDU_ENTITES.hauteurModuleSecondaireNiveau2Px,
          rayon / CONFIG_RENDU_ENTITES.diviseurMoitie,
        )
        .fill({ color: couleurFoncee })
        .stroke({
          color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
          width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
        });
    }

    this.calqueToitsUsines
      .roundRect(x0, y0, largeur, hauteurToit, rayon)
      .fill({ color: couleurPrincipale })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
      });

    this.calqueToitsUsines
      .roundRect(
        x0,
        y0 + hauteurToit - rayon,
        largExtGauche,
        hautExtGauche,
        rayon / CONFIG_RENDU_ENTITES.diviseurMoitie,
      )
      .fill({ color: couleurFoncee })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
      });

    const nbDents = CONFIG_RENDU_ENTITES.nbDentsShedUsine;
    const largDent = largeur / (nbDents + 1);
    const profDent = CONFIG_RENDU_ENTITES.profondeurDentShedPx;

    for (let i = 0; i < nbDents; i += 1) {
      const dx = x0 + i * largDent;
      let couleurPan = couleurPrincipale;
      if (i % CONFIG_RENDU.diviseurDemiCase === 0) {
        couleurPan = couleurClaire;
      }
      this.calqueToitsUsines
        .poly([
          dx,
          y0,
          dx + largDent,
          y0 + profDent,
          dx + largDent,
          y0 + hauteurToit - CONFIG_RENDU_ENTITES.margeFenetreBasToitPx,
          dx,
          y0 + hauteurToit - CONFIG_RENDU_ENTITES.margeFenetreBasToitPx,
        ])
        .fill({ color: couleurPan })
        .stroke({
          color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
          width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
        });
    }

    const largFen = CONFIG_RENDU_ENTITES.largeurFenetreUsinePx;
    const hautFen = CONFIG_RENDU_ENTITES.hauteurFenetreUsinePx;
    const espFen = CONFIG_RENDU_ENTITES.espacementFenetreUsinePx;
    const yFen =
      y0 + hauteurToit - CONFIG_RENDU_ENTITES.margeFenetreBasToitPx + 1;

    for (let f = 0; f < CONFIG_RENDU_ENTITES.nbDentsShedUsine; f += 1) {
      const xf = x0 + rayon + f * espFen;
      if (xf + largFen < x0 + largeur - rayon) {
        this.calqueToitsUsines
          .rect(xf, yFen, largFen, hautFen)
          .fill({ color: couleurFoncee })
          .stroke({
            color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
            width: CONFIG_RENDU.epaisseurLigneGrille,
          });
      }
    }

    if (estNiveau2) {
      this.calqueToitsUsines
        .roundRect(
          x0 + CONFIG_RENDU_ENTITES.margeBandeauNiveau2Px,
          y0 + CONFIG_RENDU_ENTITES.margeBandeauNiveau2Px,
          largeur -
            CONFIG_RENDU_ENTITES.margeBandeauNiveau2Px *
              CONFIG_RENDU_ENTITES.diviseurMoitie,
          CONFIG_RENDU_ENTITES.hauteurBandeauNiveau2Px,
          CONFIG_RENDU_ENTITES.hauteurBandeauNiveau2Px /
            CONFIG_RENDU_ENTITES.diviseurMoitie,
        )
        .fill({ color: couleurClaire });

      const chem2X =
        x0 + largeur * CONFIG_RENDU_ENTITES.decalageSecondeChemineeXFacteur;
      const chem2Y =
        y0 + hauteurToit * CONFIG_RENDU_ENTITES.decalageChemineeYFacteur;
      this.dessinerChemineeUsine(chem2X, chem2Y, couleurFoncee, couleurClaire);
    }

    const chemX = x0 + largeur * CONFIG_RENDU_ENTITES.decalageChemineeXFacteur;
    const chemY =
      y0 + hauteurToit * CONFIG_RENDU_ENTITES.decalageChemineeYFacteur;
    this.dessinerChemineeUsine(chemX, chemY, couleurFoncee, couleurClaire);
  }

  private dessinerBlocToitUsineNiveau2(
    x0: number,
    y0: number,
    largeur: number,
    hauteurToit: number,
    rayon: number,
    couleurPrincipale: number,
    couleurFoncee: number,
    couleurClaire: number,
    avecAileEnL: boolean,
  ): void {
    const demi = CONFIG_RENDU_ENTITES.diviseurMoitie;
    const largAile = largeur * CONFIG_RENDU_ENTITES.ratioLargeurAileDroiteL;
    const xAile = x0 + largeur - largAile;

    if (avecAileEnL) {
      const hautAile =
        hauteurToit + CONFIG_RENDU_ENTITES.hauteurAileDroiteLNiveau2Px;
      this.calqueToitsUsines
        .roundRect(xAile, y0, largAile, hautAile, rayon)
        .fill({ color: couleurFoncee })
        .stroke({
          color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
          width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
        });
    }

    this.calqueToitsUsines
      .roundRect(x0, y0, largeur, hauteurToit, rayon)
      .fill({ color: couleurPrincipale })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
      });

    const margeTerrasse = CONFIG_RENDU_ENTITES.margeTerrasseHauteNiv2Px;
    const largTerrasseHaute =
      largeur * CONFIG_RENDU_ENTITES.ratioLargeurTerrasseHauteNiv2;
    const hautTerrasseBasse = CONFIG_RENDU_ENTITES.hauteurTerrasseBasseNiv2Px;

    this.calqueToitsUsines
      .roundRect(
        x0 + margeTerrasse,
        y0 + hauteurToit - hautTerrasseBasse - margeTerrasse,
        largeur - margeTerrasse * demi,
        hautTerrasseBasse,
        rayon / demi,
      )
      .fill({ color: couleurFoncee })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    this.calqueToitsUsines
      .roundRect(
        x0 + margeTerrasse,
        y0 + margeTerrasse,
        largTerrasseHaute - margeTerrasse,
        hauteurToit - hautTerrasseBasse - margeTerrasse * demi,
        rayon / demi,
      )
      .fill({ color: couleurClaire })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    const largPuits = CONFIG_RENDU_ENTITES.largeurPuitsLumiereNiv2Px;
    const hautPuits = CONFIG_RENDU_ENTITES.hauteurPuitsLumiereNiv2Px;
    const inclinaison =
      CONFIG_RENDU_ENTITES.decalageInclinaisonPuitsLumierePx;
    const yPuits =
      y0 +
      hauteurToit -
      CONFIG_RENDU_ENTITES.margeBasPuitsLumiereNiv2Px -
      hautPuits;

    for (let p = 0; p < CONFIG_RENDU_ENTITES.nbPuitsLumiereNiveau2; p += 1) {
      const xp =
        x0 +
        margeTerrasse * demi +
        p * CONFIG_RENDU_ENTITES.espacementPuitsLumiereNiv2Px;
      if (xp + largPuits + inclinaison <= x0 + largTerrasseHaute) {
        this.calqueToitsUsines
          .poly([
            xp + inclinaison,
            yPuits,
            xp + largPuits + inclinaison,
            yPuits,
            xp + largPuits,
            yPuits + hautPuits,
            xp,
            yPuits + hautPuits,
          ])
          .fill({
            color: CONFIG_RENDU_ENTITES.couleurPuitsLumiereNiv2,
            alpha: CONFIG_RENDU_ENTITES.alphaPuitsLumiereNiv2,
          })
          .stroke({
            color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
            width: CONFIG_RENDU.epaisseurLigneGrille,
          });
      }
    }

    const tailleCaisson = CONFIG_RENDU_ENTITES.tailleCaissonVentilationNiv2Px;
    const margeVent = CONFIG_RENDU_ENTITES.margeCaissonVentilationNiv2Px;
    let xVent = x0 + largeur - tailleCaisson - margeVent;
    let yVent = y0 + hauteurToit - tailleCaisson - margeVent;
    if (avecAileEnL) {
      xVent = xAile + (largAile - tailleCaisson) / demi;
      yVent = y0 + hauteurToit + margeVent;
    }

    this.calqueToitsUsines
      .roundRect(xVent, yVent, tailleCaisson, tailleCaisson, rayon / demi)
      .fill({ color: couleurPrincipale })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    const centreVentX = xVent + tailleCaisson / demi;
    const centreVentY = yVent + tailleCaisson / demi;
    const rayonHelice = CONFIG_RENDU_ENTITES.rayonHeliceVentilationNiv2Px;
    this.calqueToitsUsines
      .circle(centreVentX, centreVentY, rayonHelice)
      .fill({ color: couleurClaire })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU.epaisseurLigneGrille,
      });
    this.calqueToitsUsines
      .moveTo(centreVentX - rayonHelice, centreVentY)
      .lineTo(centreVentX + rayonHelice, centreVentY)
      .moveTo(centreVentX, centreVentY - rayonHelice)
      .lineTo(centreVentX, centreVentY + rayonHelice)
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU.epaisseurLigneGrille,
      });

    const ecartChem = CONFIG_RENDU_ENTITES.ecartDoubleChemineeNiv2Px;
    const margeEmbase = CONFIG_RENDU_ENTITES.margeEmbaseChemineesNiv2Px;
    let chem1X = x0 + largeur * CONFIG_RENDU_ENTITES.decalageChemineeXFacteur;
    let chem2X = chem1X + ecartChem / demi;
    if (avecAileEnL) {
      chem2X =
        x0 +
        largeur -
        margeVent -
        CONFIG_RENDU_ENTITES.rayonBaseChemineePx;
      chem1X = chem2X - ecartChem;
    } else {
      chem1X = x0 + largTerrasseHaute + margeEmbase;
      chem2X = Math.min(
        x0 + largeur - margeEmbase - CONFIG_RENDU_ENTITES.rayonBaseChemineePx,
        chem1X + ecartChem / demi,
      );
    }
    const chemY =
      y0 + hauteurToit * CONFIG_RENDU_ENTITES.decalageChemineeYFacteur;

    const rBase = CONFIG_RENDU_ENTITES.rayonBaseChemineePx;
    const epLisere = CONFIG_RENDU_ENTITES.epaisseurLisereChemineeNiv2Px;
    this.calqueToitsUsines
      .roundRect(
        chem1X - rBase - margeEmbase,
        chemY - rBase - margeEmbase,
        chem2X - chem1X + (rBase + margeEmbase) * demi,
        (rBase + margeEmbase) * demi,
        rayon / demi,
      )
      .fill({ color: couleurFoncee })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    for (const cx of [chem1X, chem2X]) {
      this.calqueToitsUsines
        .circle(cx, chemY, rBase + epLisere)
        .fill({ color: couleurClaire });
      this.dessinerChemineeUsine(cx, chemY, couleurFoncee, couleurClaire);
    }
  }

  private dessinerDemandes(usines: readonly Usine[]): void {
    this.calqueDemandes.clear();
    const marge = CONFIG_RENDU_ENTITES.margeExterieureUsinePx;

    for (const usine of usines) {
      const nbDemandes = usine.obtenirDemandesEnAttente();
      if (nbDemandes <= 0) {
        continue;
      }

      const origine = usine.obtenirOrigineComplexe();
      const x0 = origine.x * TAILLE_CASE_PX + marge;
      const y0 = origine.y * TAILLE_CASE_PX + marge;
      const largeurTotale =
        usine.largeurCases * TAILLE_CASE_PX -
        marge * CONFIG_RENDU_ENTITES.diviseurMoitie;

      let centreToitX: number;
      if (usine.usinePartenaire === null) {
        centreToitX = x0 + largeurTotale / CONFIG_RENDU_ENTITES.diviseurMoitie;
      } else {
        const ecart = CONFIG_RENDU_ENTITES.ecartToitsDoubleUsinePx;
        const largeurDemiToit =
          (largeurTotale - ecart) / CONFIG_RENDU_ENTITES.diviseurMoitie;
        if (!usine.estSecondaireDouble) {
          centreToitX =
            x0 + largeurDemiToit / CONFIG_RENDU_ENTITES.diviseurMoitie;
        } else {
          centreToitX =
            x0 +
            largeurDemiToit +
            ecart +
            largeurDemiToit / CONFIG_RENDU_ENTITES.diviseurMoitie;
        }
      }

      let margePastillesHaut: number = CONFIG_RENDU_ENTITES.margePastillesHautPx;
      let espacement: number = CONFIG_RENDU_ENTITES.espacementPastillesPx;
      if (usine.niveau >= NIVEAU_USINE_AGRANDIE) {
        margePastillesHaut = CONFIG_RENDU_ENTITES.margePastillesHautNiveau2Px;
        espacement = CONFIG_RENDU_ENTITES.espacementPastillesNiveau2Px;
      }
      const departY = y0 + margePastillesHaut;
      const nbParLigne = CONFIG_RENDU_ENTITES.nbColonnesPastillesUsine;

      for (let i = 0; i < nbDemandes; i += 1) {
        const colonne = i % nbParLigne;
        const ligne = Math.floor(i / nbParLigne);
        const decalageX =
          (colonne - (nbParLigne - 1) / CONFIG_RENDU_ENTITES.diviseurMoitie) *
          espacement;
        const decalageY = ligne * espacement;

        this.calqueDemandes.circle(
          centreToitX + decalageX,
          departY + decalageY,
          CONFIG_RENDU_ENTITES.rayonPastilleDemandePx,
        );
      }
    }

    this.calqueDemandes.fill({
      color: CONFIG_RENDU_ENTITES.couleurMarquageParking,
    });
  }

  private mettreAJourVoitures(voitures: readonly Voiture[]): void {
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    for (const voiture of voitures) {
      const gfx = this.obtenirOuCreerGraphiqueVoiture(voiture);
      if (!voiture.estVisible()) {
        gfx.visible = false;
        continue;
      }

      let conteneurCible: Container;
      if (voiture.surAutoroute) {
        conteneurCible = this.calqueVoituresAutoroutes;
      } else {
        conteneurCible = this.calqueVoitures;
      }
      if (gfx.parent !== conteneurCible) {
        conteneurCible.addChild(gfx);
      }

      gfx.visible = true;
      if (voiture.estAuGarage()) {
        const posGarage = voiture.maisonOrigine.obtenirPositionPlaceGarage(
          voiture.indicePlaceGarage,
        );
        const angleGarage = voiture.obtenirAngleAuGarage();
        const px = posGarage.x * TAILLE_CASE_PX + demiCase;
        const py = posGarage.y * TAILLE_CASE_PX + demiCase;
        gfx.position.set(px, py);
        gfx.rotation = angleGarage;
        continue;
      }

      let decalageX = 0;
      let decalageY = 0;

      const facteurDeport = voiture.obtenirFacteurDeportVoieDroite();
      if (facteurDeport > 0) {
        const droiteX = -Math.sin(voiture.angleActuel);
        const droiteY = Math.cos(voiture.angleActuel);
        decalageX =
          droiteX * CONFIG_ROUTES.decalageVoieDroitePx * facteurDeport;
        decalageY =
          droiteY * CONFIG_ROUTES.decalageVoieDroitePx * facteurDeport;
      }

      const px = voiture.x * TAILLE_CASE_PX + demiCase + decalageX;
      const py = voiture.y * TAILLE_CASE_PX + demiCase + decalageY;

      gfx.position.set(px, py);
      gfx.rotation = voiture.angleActuel;
    }
  }

  private obtenirOuCreerGraphiqueVoiture(voiture: Voiture): Graphics {
    const existant = this.graphiquesVoitures.get(voiture.id);
    if (existant !== undefined) {
      return existant;
    }

    const gfx = new Graphics();
    const L = CONFIG_RENDU_ENTITES.longueurVoiturePx;
    const l = CONFIG_RENDU_ENTITES.largeurVoiturePx;
    const demiL = L / CONFIG_RENDU_ENTITES.diviseurMoitie;
    const demil = l / CONFIG_RENDU_ENTITES.diviseurMoitie;
    const palette = COULEURS_RESEAU[voiture.couleur];

    gfx
      .roundRect(
        -demiL + CONFIG_RENDU_ENTITES.decalageOmbreEntiteX,
        -demil + CONFIG_RENDU_ENTITES.decalageOmbreEntiteY,
        L,
        l,
        CONFIG_RENDU_ENTITES.rayonVoiturePx,
      )
      .fill({
        color: this.obtenirThemeEffectif().ombrePortee,
        alpha: CONFIG_RENDU_ENTITES.alphaOmbreEntite,
      });

    gfx
      .roundRect(-demiL, -demil, L, l, CONFIG_RENDU_ENTITES.rayonVoiturePx)
      .fill({ color: palette.principal })
      .stroke({
        color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
        width: CONFIG_RENDU_ENTITES.epaisseurContourVoiturePx,
      });

    gfx
      .roundRect(
        CONFIG_RENDU_ENTITES.decalagePareBriseX -
          CONFIG_RENDU_ENTITES.largeurPareBrisePx /
            CONFIG_RENDU_ENTITES.diviseurMoitie,
        -CONFIG_RENDU_ENTITES.hauteurPareBrisePx /
          CONFIG_RENDU_ENTITES.diviseurMoitie,
        CONFIG_RENDU_ENTITES.largeurPareBrisePx,
        CONFIG_RENDU_ENTITES.hauteurPareBrisePx,
        CONFIG_RENDU_ENTITES.rayonPareBrisePx,
      )
      .fill({
        color: CONFIG_RENDU_ENTITES.couleurPareBriseVoiture,
        alpha: CONFIG_RENDU_ENTITES.alphaPareBriseVoiture,
      });

    gfx
      .roundRect(
        CONFIG_RENDU_ENTITES.decalageLunetteArriereX -
          CONFIG_RENDU_ENTITES.largeurLunetteArrierePx /
            CONFIG_RENDU_ENTITES.diviseurMoitie,
        -CONFIG_RENDU_ENTITES.hauteurLunetteArrierePx /
          CONFIG_RENDU_ENTITES.diviseurMoitie,
        CONFIG_RENDU_ENTITES.largeurLunetteArrierePx,
        CONFIG_RENDU_ENTITES.hauteurLunetteArrierePx,
        CONFIG_RENDU_ENTITES.rayonPareBrisePx,
      )
      .fill({
        color: CONFIG_RENDU_ENTITES.couleurPareBriseVoiture,
        alpha: CONFIG_RENDU_ENTITES.alphaPareBriseVoiture,
      });

    if (this.modeDaltonienActif) {
      this.dessinerSymboleDaltonien(
        gfx,
        voiture.couleur,
        0,
        0,
        CONFIG_MODE_DALTONIEN.rayonSymboleVoiturePx,
      );
    }

    this.calqueVoitures.addChild(gfx);
    this.graphiquesVoitures.set(voiture.id, gfx);
    return gfx;
  }

  private dessinerOndesApparition(
    ondes: readonly OndeApparitionRendu[],
  ): void {
    this.calqueOndesApparition.clear();
    if (ondes.length === 0) {
      return;
    }

    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const duree = CONFIG_ONDE_APPARITION.dureeSec;
    const rayonMin = CONFIG_ONDE_APPARITION.rayonMinCases;
    const rayonMax = CONFIG_ONDE_APPARITION.rayonMaxCases;
    const decalages: readonly number[] = [
      0,
      CONFIG_ONDE_APPARITION.decalageSecondAnneau,
    ];

    for (const onde of ondes) {
      const cx = onde.x * TAILLE_CASE_PX + demiCase;
      const cy = onde.y * TAILLE_CASE_PX + demiCase;
      const couleur = COULEURS_RESEAU[onde.couleur].principal;
      const avancementGlobal = onde.tempsEcouleSec / duree;

      for (const decalage of decalages) {
        const progression = (avancementGlobal - decalage) / (1 - decalage);
        if (progression <= 0 || progression >= 1) {
          continue;
        }
        const reste = 1 - progression;
        const progressionDouce = 1 - reste * reste;
        const rayonPx =
          (rayonMin + (rayonMax - rayonMin) * progressionDouce) *
          TAILLE_CASE_PX;
        const alpha = CONFIG_ONDE_APPARITION.alphaInitial * reste;
        const epaisseur =
          CONFIG_ONDE_APPARITION.epaisseurAnneauPx *
          (1 - progression * CONFIG_ONDE_APPARITION.facteurAffinementEpaisseur);

        this.calqueOndesApparition.circle(cx, cy, rayonPx).stroke({
          color: couleur,
          width: epaisseur,
          alpha,
        });
      }
    }
  }

  private obtenirCentreVisuelUsinePx(usine: Usine): {
    x: number;
    y: number;
    topY: number;
  } {
    const marge = CONFIG_RENDU_ENTITES.margeExterieureUsinePx;
    const origine = usine.obtenirOrigineComplexe();
    const x0 = origine.x * TAILLE_CASE_PX + marge;
    const y0 = origine.y * TAILLE_CASE_PX + marge;
    const largeurTotale =
      usine.largeurCases * TAILLE_CASE_PX -
      marge * CONFIG_RENDU_ENTITES.diviseurMoitie;
    const hauteurTotale =
      usine.hauteurCases * TAILLE_CASE_PX -
      marge * CONFIG_RENDU_ENTITES.diviseurMoitie;

    let centreX: number;
    if (usine.usinePartenaire === null) {
      centreX = x0 + largeurTotale / CONFIG_RENDU_ENTITES.diviseurMoitie;
    } else {
      const ecart = CONFIG_RENDU_ENTITES.ecartToitsDoubleUsinePx;
      const largeurDemiToit =
        (largeurTotale - ecart) / CONFIG_RENDU_ENTITES.diviseurMoitie;
      if (!usine.estSecondaireDouble) {
        centreX = x0 + largeurDemiToit / CONFIG_RENDU_ENTITES.diviseurMoitie;
      } else {
        centreX =
          x0 +
          largeurDemiToit +
          ecart +
          largeurDemiToit / CONFIG_RENDU_ENTITES.diviseurMoitie;
      }
    }

    return {
      x: centreX,
      y: y0 + hauteurTotale / CONFIG_RENDU_ENTITES.diviseurMoitie,
      topY: y0,
    };
  }

  private dessinerAlertesSaturationUsines(usines: readonly Usine[]): void {
    this.calqueAlertesUsines.clear();

    for (const usine of usines) {
      const nbDemandes = usine.obtenirDemandesEnAttente();
      const seuilAlerte = usine.obtenirSeuilAlerteSaturation();
      if (nbDemandes < seuilAlerte) {
        continue;
      }

      const niveau = nbDemandes - seuilAlerte;
      const vitesse =
        CONFIG_ALERTE_USINE.vitessePulsationBaseRadSec +
        niveau * CONFIG_ALERTE_USINE.pasAccelerationPulsationParDemande;
      const pulse =
        CONFIG_ALERTE_USINE.facteurDemiOndeSinus +
        CONFIG_ALERTE_USINE.facteurDemiOndeSinus *
          Math.sin(this.tempsAnimationSec * vitesse);

      let couleurAlerte: number = CONFIG_ALERTE_USINE.couleurAlerteOrange;
      if (nbDemandes >= usine.obtenirSeuilCritiqueSaturation()) {
        couleurAlerte = CONFIG_ALERTE_USINE.couleurAlerteCritique;
      }

      const centre = this.obtenirCentreVisuelUsinePx(usine);
      const badgeX = centre.x;
      const badgeY =
        centre.topY - CONFIG_ALERTE_USINE.decalageYBadgeAuDessusUsinePx;

      const rayonHalo = Math.min(
        CONFIG_ALERTE_USINE.rayonHaloMaxPx,
        CONFIG_ALERTE_USINE.rayonHaloMinPx +
          niveau * CONFIG_ALERTE_USINE.pasRayonHaloParDemandePx +
          pulse * CONFIG_ALERTE_USINE.pasRayonHaloParDemandePx,
      );
      const alphaHalo = Math.min(
        1,
        CONFIG_ALERTE_USINE.alphaHaloBase +
          niveau * CONFIG_ALERTE_USINE.pasAlphaHaloParDemande,
      );

      this.calqueAlertesUsines
        .circle(badgeX, badgeY, rayonHalo)
        .fill({ color: couleurAlerte, alpha: alphaHalo * pulse })
        .stroke({
          color: couleurAlerte,
          width: CONFIG_ALERTE_USINE.epaisseurHaloPx,
          alpha: alphaHalo,
        });

      const rayonBadge =
        CONFIG_ALERTE_USINE.rayonBadgeAlertePx *
        (1 + CONFIG_ALERTE_USINE.amplitudePulsationBadge * pulse);

      this.calqueAlertesUsines
        .circle(badgeX, badgeY, rayonBadge)
        .fill({ color: couleurAlerte })
        .stroke({
          color: CONFIG_RENDU_ENTITES.couleurContourVectoriel,
          width: CONFIG_RENDU_ENTITES.epaisseurContourVectorielPx,
        });

      this.calqueAlertesUsines
        .roundRect(
          badgeX - CONFIG_ALERTE_USINE.demiLargeurBarreExclamationPx,
          badgeY + CONFIG_ALERTE_USINE.decalageYBarreExclamationPx,
          CONFIG_ALERTE_USINE.demiLargeurBarreExclamationPx *
            CONFIG_RENDU_ENTITES.diviseurMoitie,
          CONFIG_ALERTE_USINE.hauteurBarreExclamationPx,
          CONFIG_ALERTE_USINE.demiLargeurBarreExclamationPx,
        )
        .fill({ color: CONFIG_ALERTE_USINE.couleurPointExclamation });

      this.calqueAlertesUsines
        .circle(
          badgeX,
          badgeY + CONFIG_ALERTE_USINE.decalageYPointExclamationPx,
          CONFIG_ALERTE_USINE.rayonPointExclamationPx,
        )
        .fill({ color: CONFIG_ALERTE_USINE.couleurPointExclamation });
    }

    if (this.animationDefaite !== null) {
      const pulse =
        CONFIG_ALERTE_USINE.facteurDemiOndeSinus +
        CONFIG_ALERTE_USINE.facteurDemiOndeSinus *
          Math.sin(
            this.tempsAnimationSec *
              CONFIG_ANIMATION_DEFAITE.vitessePulsationAnneauRadSec,
          );
      const rayonCases =
        CONFIG_ANIMATION_DEFAITE.rayonAnneauMinCases +
        (CONFIG_ANIMATION_DEFAITE.rayonAnneauMaxCases -
          CONFIG_ANIMATION_DEFAITE.rayonAnneauMinCases) *
          pulse;
      this.calqueAlertesUsines
        .circle(
          this.animationDefaite.cibleMondeX,
          this.animationDefaite.cibleMondeY,
          rayonCases * TAILLE_CASE_PX,
        )
        .stroke({
          color: CONFIG_ANIMATION_DEFAITE.couleurAnneau,
          width: CONFIG_ANIMATION_DEFAITE.epaisseurAnneauPx,
          alpha: CONFIG_ANIMATION_DEFAITE.alphaAnneauBase,
        });
    }
  }

  private mettreAJourAnimationDefaite(dtSecondes: number): void {
    if (this.animationDefaite === null) {
      return;
    }

    this.animationDefaite.tempsEcouleSec += dtSecondes;
    const t = Math.min(
      1,
      this.animationDefaite.tempsEcouleSec / CONFIG_ANIMATION_DEFAITE.dureeSec,
    );

    let progression: number;
    if (t < CONFIG_ANIMATION_DEFAITE.seuilMoitieCourbeEase) {
      progression = CONFIG_ANIMATION_DEFAITE.facteurCubiqueEase * t * t * t;
    } else {
      const inv =
        -CONFIG_ANIMATION_DEFAITE.facteurFinCubiqueEase * t +
        CONFIG_ANIMATION_DEFAITE.facteurFinCubiqueEase;
      progression =
        1 -
        Math.pow(inv, CONFIG_ANIMATION_DEFAITE.puissanceCubiqueEase) /
          CONFIG_ANIMATION_DEFAITE.diviseurCubiqueEase;
    }

    const centreX =
      this.animationDefaite.departCentreMondeX +
      (this.animationDefaite.cibleMondeX -
        this.animationDefaite.departCentreMondeX) *
        progression;
    const centreY =
      this.animationDefaite.departCentreMondeY +
      (this.animationDefaite.cibleMondeY -
        this.animationDefaite.departCentreMondeY) *
        progression;
    this.zoomActuel =
      this.animationDefaite.departZoom +
      (this.animationDefaite.cibleZoom - this.animationDefaite.departZoom) *
        progression;

    const largeurEcran = this.application.screen.width;
    const hauteurEcran = this.application.screen.height;
    this.conteneurMonde.pivot.set(centreX, centreY);
    this.conteneurMonde.scale.set(this.zoomActuel);
    this.conteneurMonde.position.set(
      largeurEcran / CONFIG_RENDU.diviseurDemiCase,
      hauteurEcran / CONFIG_RENDU.diviseurDemiCase,
    );
    this.bornerPositionCamera();

    if (t >= 1 && !this.animationDefaite.terminee) {
      this.animationDefaite.terminee = true;
      this.animationDefaite.surTerminee();
    }
  }

  private dessinerGrilleEtHachuresEdition(): void {
    this.calqueGrille.clear();
    this.calqueHachuresEdition.clear();

    const zone = this.grille.obtenirZoneJouable();
    const zoneMinXPx = zone.minX * TAILLE_CASE_PX;
    const zoneMaxXPx = (zone.maxX + 1) * TAILLE_CASE_PX;
    const zoneMinYPx = zone.minY * TAILLE_CASE_PX;
    const zoneMaxYPx = (zone.maxY + 1) * TAILLE_CASE_PX;

    for (let x = zone.minX; x <= zone.maxX + 1; x += 1) {
      const posX = x * TAILLE_CASE_PX;
      this.calqueGrille.moveTo(posX, zoneMinYPx).lineTo(posX, zoneMaxYPx);
    }

    for (let y = zone.minY; y <= zone.maxY + 1; y += 1) {
      const posY = y * TAILLE_CASE_PX;
      this.calqueGrille.moveTo(zoneMinXPx, posY).lineTo(zoneMaxXPx, posY);
    }

    const themeEffectif = this.obtenirThemeEffectif();
    this.calqueGrille.stroke({
      color: themeEffectif.ligneGrille,
      width: CONFIG_RENDU.epaisseurLigneGrille,
      alpha: themeEffectif.alphaLigneGrille,
    });

    const largeurMonde = this.grille.obtenirLargeur() * TAILLE_CASE_PX;
    const hauteurMonde = this.grille.obtenirHauteur() * TAILLE_CASE_PX;
    const margeDecorPx =
      CONFIG_RENDU.margeDecorExterieurCases * TAILLE_CASE_PX;
    const decorMinX = -margeDecorPx;
    const decorMaxX = largeurMonde + margeDecorPx;
    const decorMinY = -margeDecorPx;
    const decorMaxY = hauteurMonde + margeDecorPx;

    const bandesExterieures: ReadonlyArray<{
      readonly x0: number;
      readonly y0: number;
      readonly x1: number;
      readonly y1: number;
    }> = [
      { x0: decorMinX, y0: decorMinY, x1: decorMaxX, y1: zoneMinYPx },
      { x0: decorMinX, y0: zoneMaxYPx, x1: decorMaxX, y1: decorMaxY },
      { x0: decorMinX, y0: zoneMinYPx, x1: zoneMinXPx, y1: zoneMaxYPx },
      { x0: zoneMaxXPx, y0: zoneMinYPx, x1: decorMaxX, y1: zoneMaxYPx },
    ];

    for (const bande of bandesExterieures) {
      if (bande.x1 <= bande.x0 || bande.y1 <= bande.y0) {
        continue;
      }
      this.calqueHachuresEdition
        .rect(
          bande.x0,
          bande.y0,
          bande.x1 - bande.x0,
          bande.y1 - bande.y0,
        )
        .fill({
          color: CONFIG_RENDU.couleurHachuresEdition,
          alpha: CONFIG_RENDU.alphaVoileHorsLimites,
        });
    }

    let aDesHachures = false;
    for (const bande of bandesExterieures) {
      if (bande.x1 <= bande.x0 || bande.y1 <= bande.y0) {
        continue;
      }
      if (
        this.dessinerHachuresDansRectangle(
          this.calqueHachuresEdition,
          bande.x0,
          bande.y0,
          bande.x1,
          bande.y1,
        )
      ) {
        aDesHachures = true;
      }
    }

    if (aDesHachures) {
      this.calqueHachuresEdition.stroke({
        color: CONFIG_RENDU.couleurHachuresEdition,
        width: CONFIG_RENDU.epaisseurHachuresEditionPx,
        alpha: CONFIG_RENDU.alphaHachuresEdition,
      });
    }

    this.calqueHachuresEdition
      .rect(
        zoneMinXPx,
        zoneMinYPx,
        zoneMaxXPx - zoneMinXPx,
        zoneMaxYPx - zoneMinYPx,
      )
      .stroke({
        color: CONFIG_RENDU.couleurHachuresEdition,
        width: CONFIG_RENDU.epaisseurBordureZoneJouablePx,
        alpha: CONFIG_RENDU.alphaBordureZoneJouable,
      });
  }

  private dessinerHachuresDansRectangle(
    gfx: Graphics,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
  ): boolean {
    const pas = CONFIG_RENDU.espacementHachuresEditionPx * Math.SQRT2;
    const cMin = x0 + y0;
    const cMax = x1 + y1;
    const depart = Math.ceil(cMin / pas) * pas;
    let trace = false;

    for (let c = depart; c <= cMax; c += pas) {
      const segMinX = Math.max(x0, c - y1);
      const segMaxX = Math.min(x1, c - y0);
      if (segMaxX > segMinX) {
        const yDepart = c - segMinX;
        const yArrivee = c - segMaxX;
        gfx.moveTo(segMinX, yDepart).lineTo(segMaxX, yArrivee);
        trace = true;
      }
    }

    return trace;
  }

  private creerCalqueEau(): Graphics {
    const graphiques = new Graphics();
    const rayonExterieur = TAILLE_CASE_PX * CONFIG_RENDU.echelleRayonEau;
    const rayonInterieur =
      rayonExterieur * CONFIG_RENDU.echelleBordureProfondeEau;
    const themeEffectif = this.obtenirThemeEffectif();

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_EAU,
      rayonExterieur,
      themeEffectif.eauProfonde,
      1,
      0,
      0,
    );
    this.dessinerTerrainOrganique(
      graphiques,
      CASE_EAU,
      rayonInterieur,
      themeEffectif.eau,
      1,
      0,
      0,
    );

    return graphiques;
  }

  private creerCalqueMontagnes(): Graphics {
    const graphiques = new Graphics();
    const rayonBase = TAILLE_CASE_PX * CONFIG_RENDU.echelleRayonMontagne;
    const rayonContour = rayonBase * CONFIG_RENDU.echelleContourMontagne;
    const rayonSommet = rayonBase * CONFIG_RENDU.echelleSommetMontagne;
    const themeEffectif = this.obtenirThemeEffectif();

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_MONTAGNE,
      rayonContour,
      themeEffectif.ombrePortee,
      themeEffectif.alphaOmbrePortee,
      CONFIG_RENDU.decalageOmbreX,
      CONFIG_RENDU.decalageOmbreY,
    );

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_MONTAGNE,
      rayonContour,
      CONFIG_RENDU_ENTITES.couleurContourVectoriel,
      1,
      0,
      0,
    );

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_MONTAGNE,
      rayonBase,
      themeEffectif.montagne,
      1,
      0,
      0,
    );

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_MONTAGNE,
      rayonSommet,
      themeEffectif.montagneSommet,
      1,
      0,
      0,
    );

    return graphiques;
  }

  private dessinerTerrainOrganique(
    graphiques: Graphics,
    typeCible: TypeCase,
    rayon: number,
    couleur: number,
    alpha: number,
    decalageX: number,
    decalageY: number,
  ): void {
    const largeur = this.grille.obtenirLargeur();
    const hauteur = this.grille.obtenirHauteur();
    const marge = CONFIG_RENDU.margeDecorExterieurCases;
    const minX = -marge;
    const maxX = largeur + marge - 1;
    const minY = -marge;
    const maxY = hauteur + marge - 1;
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (this.grille.obtenirTypeTerrainDecor(x, y) !== typeCible) {
          continue;
        }
        const cx = x * TAILLE_CASE_PX + demiCase + decalageX;
        const cy = y * TAILLE_CASE_PX + demiCase + decalageY;
        graphiques.circle(cx, cy, rayon);
      }
    }
    graphiques.fill({ color: couleur, alpha });

    let possedeLiaison = false;
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        if (this.grille.obtenirTypeTerrainDecor(x, y) !== typeCible) {
          continue;
        }
        const cx1 = x * TAILLE_CASE_PX + demiCase + decalageX;
        const cy1 = y * TAILLE_CASE_PX + demiCase + decalageY;

        for (const dir of DIRECTIONS_RACCORD) {
          const nx = x + dir.dx;
          const ny = y + dir.dy;
          if (this.grille.obtenirTypeTerrainDecor(nx, ny) === typeCible) {
            const cx2 = nx * TAILLE_CASE_PX + demiCase + decalageX;
            const cy2 = ny * TAILLE_CASE_PX + demiCase + decalageY;
            graphiques.moveTo(cx1, cy1).lineTo(cx2, cy2);
            possedeLiaison = true;
          }
        }
      }
    }

    if (possedeLiaison) {
      graphiques.stroke({
        color: couleur,
        width: rayon * CONFIG_RENDU.diviseurDemiCase,
        alpha,
        cap: 'round',
        join: 'round',
      });
    }
  }

  private centrerCamera(): void {
    const largeurEcran = this.application.screen.width;
    const hauteurEcran = this.application.screen.height;
    const largeurMonde = this.grille.obtenirLargeur() * TAILLE_CASE_PX;
    const hauteurMonde = this.grille.obtenirHauteur() * TAILLE_CASE_PX;
    const margeDecorPx =
      CONFIG_RENDU.margeDecorExterieurCases * TAILLE_CASE_PX;
    const largeurDecorEtendu =
      largeurMonde + margeDecorPx * CONFIG_RENDU.diviseurDemiCase;
    const hauteurDecorEtendu =
      hauteurMonde + margeDecorPx * CONFIG_RENDU.diviseurDemiCase;

    const centreGrilleX = largeurMonde / CONFIG_RENDU.diviseurDemiCase;
    const centreGrilleY = hauteurMonde / CONFIG_RENDU.diviseurDemiCase;

    if (this.centreQuartierCible !== null) {
      const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
      const qx = this.centreQuartierCible.x * TAILLE_CASE_PX + demiCase;
      const qy = this.centreQuartierCible.y * TAILLE_CASE_PX + demiCase;
      const pivotX = qx + (centreGrilleX - qx) * this.progressionExpansion;
      const pivotY = qy + (centreGrilleY - qy) * this.progressionExpansion;
      this.conteneurMonde.pivot.set(pivotX, pivotY);
    } else {
      this.conteneurMonde.pivot.set(centreGrilleX, centreGrilleY);
    }

    const echelleX = largeurEcran / largeurMonde;
    const echelleY = hauteurEcran / hauteurMonde;
    const zoomCouvertureMin = Math.max(
      largeurEcran / largeurDecorEtendu,
      hauteurEcran / hauteurDecorEtendu,
    );
    const zoomAdapte =
      Math.min(echelleX, echelleY) *
      CONFIG_CAMERA.facteurCadrageInitial *
      this.facteurZoomExpansion;

    this.zoomMinAutorise = Math.min(
      CONFIG_CAMERA.zoomMax,
      Math.max(CONFIG_CAMERA.zoomMin, zoomCouvertureMin, zoomAdapte),
    );
    this.zoomActuel = this.bornerZoom(zoomAdapte);
    this.conteneurMonde.scale.set(this.zoomActuel);
    this.conteneurMonde.position.set(
      largeurEcran / CONFIG_RENDU.diviseurDemiCase,
      hauteurEcran / CONFIG_RENDU.diviseurDemiCase,
    );
    this.bornerPositionCamera();
  }

  private bornerPositionCamera(): void {
    const largeurEcran = this.application.screen.width;
    const hauteurEcran = this.application.screen.height;
    const largeurMonde = this.grille.obtenirLargeur() * TAILLE_CASE_PX;
    const hauteurMonde = this.grille.obtenirHauteur() * TAILLE_CASE_PX;
    const margeDecorPx =
      CONFIG_RENDU.margeDecorExterieurCases * TAILLE_CASE_PX;

    const mondeMinX = -margeDecorPx;
    const mondeMaxX = largeurMonde + margeDecorPx;
    const mondeMinY = -margeDecorPx;
    const mondeMaxY = hauteurMonde + margeDecorPx;

    const pivotX = this.conteneurMonde.pivot.x;
    const pivotY = this.conteneurMonde.pivot.y;
    const echelle = this.zoomActuel;

    const minPosX = largeurEcran - (mondeMaxX - pivotX) * echelle;
    const maxPosX = (pivotX - mondeMinX) * echelle;
    const minPosY = hauteurEcran - (mondeMaxY - pivotY) * echelle;
    const maxPosY = (pivotY - mondeMinY) * echelle;

    if (minPosX <= maxPosX) {
      if (this.conteneurMonde.position.x < minPosX) {
        this.conteneurMonde.position.x = minPosX;
      } else if (this.conteneurMonde.position.x > maxPosX) {
        this.conteneurMonde.position.x = maxPosX;
      }
    } else {
      this.conteneurMonde.position.x =
        largeurEcran / CONFIG_RENDU.diviseurDemiCase;
    }

    if (minPosY <= maxPosY) {
      if (this.conteneurMonde.position.y < minPosY) {
        this.conteneurMonde.position.y = minPosY;
      } else if (this.conteneurMonde.position.y > maxPosY) {
        this.conteneurMonde.position.y = maxPosY;
      }
    } else {
      this.conteneurMonde.position.y =
        hauteurEcran / CONFIG_RENDU.diviseurDemiCase;
    }
  }

  private dessinerVignettage(): void {
    const largeur = this.application.screen.width;
    const hauteur = this.application.screen.height;
    const demiLargeur = largeur / CONFIG_RENDU.diviseurDemiCase;
    const demiHauteur = hauteur / CONFIG_RENDU.diviseurDemiCase;
    const diagonale = Math.hypot(demiLargeur, demiHauteur);
    const nbAnneaux = CONFIG_RENDU.nbAnneauxVignette;

    this.calqueVignettage.clear();

    const themeEffectif = this.obtenirThemeEffectif();

    for (let i = 0; i < nbAnneaux; i += 1) {
      const progression = i / (nbAnneaux - 1);
      const facteurRayon =
        CONFIG_RENDU.facteurRayonMinVignette +
        progression *
          (CONFIG_RENDU.facteurRayonMaxVignette - CONFIG_RENDU.facteurRayonMinVignette);
      const rayonInterne = diagonale * facteurRayon;
      const alphaAnneau =
        (themeEffectif.alphaVignettage / nbAnneaux) * (progression + 1);

      this.calqueVignettage
        .rect(0, 0, largeur, hauteur)
        .fill({ color: themeEffectif.vignettageCouleur, alpha: alphaAnneau })
        .circle(demiLargeur, demiHauteur, rayonInterne)
        .cut();
    }
  }

  private attacherEvenementsCamera(): void {
    const canvas = this.application.canvas;

    canvas.addEventListener(
      'wheel',
      (evenement: WheelEvent) => {
        evenement.preventDefault();
        if (this.animationDefaite !== null) {
          return;
        }
        const delta = -evenement.deltaY * CONFIG_CAMERA.sensibiliteZoomMolette;
        const nouveauZoom = this.bornerZoom(this.zoomActuel * (1 + delta));

        if (nouveauZoom === this.zoomActuel) {
          return;
        }

        const rect = canvas.getBoundingClientRect();
        const sourisX = evenement.clientX - rect.left;
        const sourisY = evenement.clientY - rect.top;

        const facteur = nouveauZoom / this.zoomActuel;
        const posX =
          sourisX - (sourisX - this.conteneurMonde.position.x) * facteur;
        const posY =
          sourisY - (sourisY - this.conteneurMonde.position.y) * facteur;

        this.zoomActuel = nouveauZoom;
        this.conteneurMonde.scale.set(this.zoomActuel);
        this.conteneurMonde.position.set(posX, posY);
        this.bornerPositionCamera();
      },
      { passive: false },
    );

    canvas.addEventListener('pointerdown', (evenement: PointerEvent) => {
      if (this.animationDefaite !== null) {
        return;
      }
      const autoriseGauche =
        !this.modeEdition &&
        evenement.button === CONFIG_CAMERA.boutonDeplacementPrincipal;
      const autoriseMilieu =
        evenement.button === CONFIG_CAMERA.boutonDeplacementAuxiliaire;

      if (autoriseGauche || autoriseMilieu) {
        this.enCoursDeDeplacement = true;
        this.dernierPointeurX = evenement.clientX;
        this.dernierPointeurY = evenement.clientY;
      }
    });

    window.addEventListener('pointermove', (evenement: PointerEvent) => {
      if (!this.enCoursDeDeplacement || this.animationDefaite !== null) {
        return;
      }
      const dx = evenement.clientX - this.dernierPointeurX;
      const dy = evenement.clientY - this.dernierPointeurY;
      this.dernierPointeurX = evenement.clientX;
      this.dernierPointeurY = evenement.clientY;

      this.conteneurMonde.position.x += dx;
      this.conteneurMonde.position.y += dy;
      this.bornerPositionCamera();
    });

    window.addEventListener('pointerup', () => {
      this.enCoursDeDeplacement = false;
    });

    window.addEventListener('resize', () => {
      this.centrerCamera();
      this.dessinerVignettage();
    });
  }

  private bornerZoom(zoom: number): number {
    if (zoom < this.zoomMinAutorise) {
      return this.zoomMinAutorise;
    }
    if (zoom > CONFIG_CAMERA.zoomMax) {
      return CONFIG_CAMERA.zoomMax;
    }
    return zoom;
  }
}
