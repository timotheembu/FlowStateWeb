import { Application, Container, Graphics, Text } from 'pixi.js';
import {
  CASE_EAU,
  CASE_MONTAGNE,
  CONFIG_CAMERA,
  CONFIG_CONTROLES,
  CONFIG_PARKING_USINE,
  CONFIG_RENDU,
  CONFIG_RENDU_ENTITES,
  CONFIG_RENDU_INFRASTRUCTURES,
  CONFIG_ROUTES,
  COULEURS_RESEAU,
  TAILLE_CASE_PX,
  THEMES_VISUELS,
  ThemeVisuel,
  TypeCase,
} from '../config';
import { Maison, Usine, Voiture } from '../models/Entity';
import { CoordonneesGrille, Grille } from '../models/Grid';

interface VecteurDirection {
  readonly dx: number;
  readonly dy: number;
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
  private readonly calqueToitsUsines: Graphics;
  private readonly calqueDemandes: Graphics;
  private readonly calqueFeux: Graphics;
  private readonly calqueAutoroutes: Container;
  private readonly graphiquesVoitures: Map<string, Graphics>;
  private readonly calqueVignettage: Graphics;
  private theme: ThemeVisuel;
  private grille: Grille;
  private modeEdition: boolean;
  private zoomActuel: number;
  private zoomMinAutorise: number;
  private facteurZoomExpansion: number;
  private centreQuartierCible: CoordonneesGrille | null;
  private progressionExpansion: number;
  private enCoursDeDeplacement: boolean;
  private dernierPointeurX: number;
  private dernierPointeurY: number;

  constructor(grille: Grille, themeId: keyof typeof THEMES_VISUELS) {
    this.application = new Application();
    this.conteneurMonde = new Container();
    this.calqueGrille = new Graphics();
    this.calquePontsTunnels = new Graphics();
    this.calqueRoutes = new Graphics();
    this.calqueRondsPoints = new Graphics();
    this.calqueBatiments = new Graphics();
    this.calqueVoitures = new Container();
    this.calqueToitsUsines = new Graphics();
    this.calqueDemandes = new Graphics();
    this.calqueFeux = new Graphics();
    this.calqueAutoroutes = new Container();
    this.graphiquesVoitures = new Map<string, Graphics>();
    this.calqueVignettage = new Graphics();
    this.grille = grille;
    this.theme = THEMES_VISUELS[themeId];
    this.modeEdition = CONFIG_CONTROLES.modeEditionInitial;
    this.zoomActuel = CONFIG_CAMERA.zoomInitial;
    this.zoomMinAutorise = CONFIG_CAMERA.zoomMin;
    this.facteurZoomExpansion = 1;
    this.centreQuartierCible = null;
    this.progressionExpansion = 1;
    this.enCoursDeDeplacement = false;
    this.dernierPointeurX = 0;
    this.dernierPointeurY = 0;
  }

  public async initialiser(conteneurHtml: HTMLElement): Promise<void> {
    await this.application.init({
      resizeTo: conteneurHtml,
      antialias: true,
      autoDensity: true,
      resolution: window.devicePixelRatio || 1,
      backgroundColor: this.theme.fondExterieur,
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
  }

  public changerCarteEtTheme(
    nouvelleGrille: Grille,
    nouveauThemeId: keyof typeof THEMES_VISUELS,
  ): void {
    this.grille = nouvelleGrille;
    this.theme = THEMES_VISUELS[nouveauThemeId];
    this.application.renderer.background.color = this.theme.fondExterieur;
    this.graphiquesVoitures.clear();
    this.calqueVoitures.removeChildren();
    this.dessinerScene();
    this.centrerCamera();
    this.dessinerVignettage();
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

  public convertirEcranVersGrille(
    clientX: number,
    clientY: number,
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
    return { x: col, y: lig };
  }

  public ajouterBoucle(rappel: (dtSecondes: number) => void): void {
    this.application.ticker.add((ticker) => {
      rappel(ticker.deltaMS / CONFIG_RENDU.msParSeconde);
    });
  }

  public rafraichirReseau(
    maisons: readonly Maison[],
    usines: readonly Usine[],
  ): void {
    this.dessinerPontsEtTunnels();
    this.dessinerRoutes();
    this.dessinerRondsPoints();
    this.dessinerBatiments(maisons, usines);
    this.dessinerFeux();
    this.dessinerAutoroutes();
    this.dessinerDemandes(usines);
  }

  public mettreAJourEntites(
    usines: readonly Usine[],
    voitures: readonly Voiture[],
  ): void {
    this.dessinerDemandes(usines);
    this.dessinerFeux();
    this.mettreAJourVoitures(voitures);
  }

  private dessinerScene(): void {
    this.conteneurMonde.removeChildren();

    const largeurMonde = this.grille.obtenirLargeur() * TAILLE_CASE_PX;
    const hauteurMonde = this.grille.obtenirHauteur() * TAILLE_CASE_PX;

    const plateau = new Graphics();
    const marge = CONFIG_RENDU.margePlateauPx;
    const rayon = CONFIG_RENDU.rayonPlateauPx;

    plateau
      .roundRect(
        -marge + CONFIG_RENDU.decalageOmbreX,
        -marge + CONFIG_RENDU.decalageOmbreY,
        largeurMonde + marge * CONFIG_RENDU.diviseurDemiCase,
        hauteurMonde + marge * CONFIG_RENDU.diviseurDemiCase,
        rayon,
      )
      .fill({
        color: this.theme.ombrePortee,
        alpha: this.theme.alphaOmbrePortee,
      });

    plateau
      .roundRect(
        -marge,
        -marge,
        largeurMonde + marge * CONFIG_RENDU.diviseurDemiCase,
        hauteurMonde + marge * CONFIG_RENDU.diviseurDemiCase,
        rayon,
      )
      .fill({ color: this.theme.fondTerrain });

    this.conteneurMonde.addChild(plateau);

    this.calqueGrille = this.creerCalqueGrille(largeurMonde, hauteurMonde);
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
    this.conteneurMonde.addChild(this.calqueToitsUsines);
    this.conteneurMonde.addChild(this.calqueDemandes);
    this.conteneurMonde.addChild(this.calqueFeux);
    this.conteneurMonde.addChild(this.calqueAutoroutes);

    this.conteneurMonde.pivot.set(
      largeurMonde / CONFIG_RENDU.diviseurDemiCase,
      hauteurMonde / CONFIG_RENDU.diviseurDemiCase,
    );
  }

  private dessinerRoutes(): void {
    this.calqueRoutes.clear();

    const aretes = this.grille.obtenirToutesLesAretes();
    if (aretes.length === 0) {
      return;
    }

    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    for (const arete of aretes) {
      const ax = arete.a.x * TAILLE_CASE_PX + demiCase + CONFIG_ROUTES.decalageOmbreRouteX;
      const ay = arete.a.y * TAILLE_CASE_PX + demiCase + CONFIG_ROUTES.decalageOmbreRouteY;
      const bx = arete.b.x * TAILLE_CASE_PX + demiCase + CONFIG_ROUTES.decalageOmbreRouteX;
      const by = arete.b.y * TAILLE_CASE_PX + demiCase + CONFIG_ROUTES.decalageOmbreRouteY;
      this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
    }
    this.calqueRoutes.stroke({
      color: this.theme.ombrePortee,
      width: CONFIG_ROUTES.largeurChausseePx,
      alpha: CONFIG_ROUTES.alphaOmbreRoute,
      cap: 'round',
      join: 'round',
    });

    for (const arete of aretes) {
      const ax = arete.a.x * TAILLE_CASE_PX + demiCase;
      const ay = arete.a.y * TAILLE_CASE_PX + demiCase;
      const bx = arete.b.x * TAILLE_CASE_PX + demiCase;
      const by = arete.b.y * TAILLE_CASE_PX + demiCase;
      this.calqueRoutes.moveTo(ax, ay).lineTo(bx, by);
    }
    this.calqueRoutes.stroke({
      color: CONFIG_ROUTES.couleurAsphalte,
      width: CONFIG_ROUTES.largeurChausseePx,
      cap: 'round',
      join: 'round',
    });
  }

  private dessinerPontsEtTunnels(): void {
    this.calquePontsTunnels.clear();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    const ponts = this.grille.obtenirTousLesPonts();
    for (const pont of ponts) {
      const cx = pont.x * TAILLE_CASE_PX + demiCase;
      const cy = pont.y * TAILLE_CASE_PX + demiCase;
      const demiLargeur =
        CONFIG_RENDU_INFRASTRUCTURES.largeurPontPx / CONFIG_RENDU.diviseurDemiCase;

      this.calquePontsTunnels
        .roundRect(
          cx - demiLargeur,
          cy - demiLargeur,
          CONFIG_RENDU_INFRASTRUCTURES.largeurPontPx,
          CONFIG_RENDU_INFRASTRUCTURES.largeurPontPx,
          CONFIG_RENDU_ENTITES.rayonMaisonPx,
        )
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurTablierPont })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurRambardePont,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurRambardePx,
        });
    }

    const tunnels = this.grille.obtenirTousLesTunnels();
    for (const tunnel of tunnels) {
      const cx = tunnel.x * TAILLE_CASE_PX + demiCase;
      const cy = tunnel.y * TAILLE_CASE_PX + demiCase;

      this.calquePontsTunnels
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonTunnelPx)
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurPortailTunnel });
      this.calquePontsTunnels
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonEntreeTunnelPx)
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurEntreeTunnel });
    }
  }

  private dessinerRondsPoints(): void {
    this.calqueRondsPoints.clear();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const rondsPoints = this.grille.obtenirTousLesRondsPoints();

    for (const rp of rondsPoints) {
      const cx = rp.x * TAILLE_CASE_PX + demiCase;
      const cy = rp.y * TAILLE_CASE_PX + demiCase;

      this.calqueRondsPoints
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonRondPointPx)
        .fill({ color: CONFIG_ROUTES.couleurAsphalte });

      this.calqueRondsPoints
        .circle(cx, cy, CONFIG_RENDU_INFRASTRUCTURES.rayonIlotRondPointPx)
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurIlotRondPoint })
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurBordureIlotRondPoint,
          width: CONFIG_RENDU_INFRASTRUCTURES.epaisseurRambardePx,
        });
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
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurBoitierFeu });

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
    const autoroutes = this.grille.obtenirToutesLesAutoroutes();
    if (autoroutes.length === 0) {
      return;
    }

    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;
    const gfx = new Graphics();
    this.calqueAutoroutes.addChild(gfx);

    for (const auto of autoroutes) {
      const ax = auto.depart.x * TAILLE_CASE_PX + demiCase;
      const ay = auto.depart.y * TAILLE_CASE_PX + demiCase;
      const bx = auto.arrivee.x * TAILLE_CASE_PX + demiCase;
      const by = auto.arrivee.y * TAILLE_CASE_PX + demiCase;

      const distance = Math.hypot(bx - ax, by - ay);
      const hauteurArche = Math.min(
        CONFIG_RENDU_INFRASTRUCTURES.hauteurArcheAutoroutePx,
        distance * CONFIG_RENDU_INFRASTRUCTURES.facteurHauteurArcheDistance,
      );
      const cx = (ax + bx) * CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier;
      const cy =
        (ay + by) * CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier -
        hauteurArche;

      const ox = CONFIG_RENDU_INFRASTRUCTURES.decalageOmbreAutorouteX;
      const oy = CONFIG_RENDU_INFRASTRUCTURES.decalageOmbreAutorouteY;

      gfx
        .moveTo(ax + ox, ay + oy)
        .quadraticCurveTo(cx + ox, cy + oy, bx + ox, by + oy)
        .stroke({
          color: this.theme.ombrePortee,
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurBordureAutoroutePx,
          alpha: CONFIG_RENDU_INFRASTRUCTURES.alphaOmbreAutoroute,
          cap: 'round',
        });

      gfx
        .moveTo(ax, ay)
        .quadraticCurveTo(cx, cy, bx, by)
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurBordureAutoroute,
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurBordureAutoroutePx,
          cap: 'round',
        });

      gfx
        .moveTo(ax, ay)
        .quadraticCurveTo(cx, cy, bx, by)
        .stroke({
          color: CONFIG_RENDU_INFRASTRUCTURES.couleurAutoroute,
          width: CONFIG_RENDU_INFRASTRUCTURES.largeurAutoroutePx,
          cap: 'round',
        });

      const milieuX =
        CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * ax +
        CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier * cx +
        CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * bx;
      const milieuY =
        CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * ay +
        CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier * cy +
        CONFIG_RENDU_INFRASTRUCTURES.facteurSommetArcheBezier * by;

      gfx
        .circle(
          milieuX,
          milieuY,
          CONFIG_RENDU_INFRASTRUCTURES.rayonBadgeAutoroutePx,
        )
        .fill({ color: CONFIG_RENDU_INFRASTRUCTURES.couleurBadgeAutoroute });

      const etiquette = new Text({
        text: String(auto.numero),
        style: {
          fill: CONFIG_RENDU_INFRASTRUCTURES.couleurTexteBadgeAutoroute,
          fontSize: CONFIG_RENDU_INFRASTRUCTURES.taillePoliceBadgeAutoroutePx,
          fontWeight: 'bold',
          fontFamily: 'sans-serif',
        },
      });
      etiquette.anchor.set(CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier);
      etiquette.position.set(milieuX, milieuY);
      this.calqueAutoroutes.addChild(etiquette);
    }
  }

  private dessinerBatiments(
    maisons: readonly Maison[],
    usines: readonly Usine[],
  ): void {
    this.calqueBatiments.clear();
    this.calqueToitsUsines.clear();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    for (const maison of maisons) {
      const cx = maison.x * TAILLE_CASE_PX + demiCase;
      const cy = maison.y * TAILLE_CASE_PX + demiCase;
      const sx = maison.caseSortie.x * TAILLE_CASE_PX + demiCase;
      const sy = maison.caseSortie.y * TAILLE_CASE_PX + demiCase;

      const alleeX = cx + (sx - cx) * CONFIG_RENDU_ENTITES.decalageAlleeFacteur;
      const alleeY = cy + (sy - cy) * CONFIG_RENDU_ENTITES.decalageAlleeFacteur;

      this.calqueBatiments
        .moveTo(cx, cy)
        .lineTo(alleeX, alleeY)
        .stroke({
          color: CONFIG_ROUTES.couleurAsphalte,
          width: CONFIG_RENDU_ENTITES.largeurAlleeMaisonPx,
          cap: 'round',
        });

      const taille = CONFIG_RENDU_ENTITES.tailleMaisonPx;
      const demiTaille = taille / CONFIG_RENDU_ENTITES.diviseurMoitie;
      const rayon = CONFIG_RENDU_ENTITES.rayonMaisonPx;
      const palette = COULEURS_RESEAU[maison.couleur];

      this.calqueBatiments
        .roundRect(
          cx - demiTaille + CONFIG_RENDU_ENTITES.decalageOmbreEntiteX,
          cy - demiTaille + CONFIG_RENDU_ENTITES.decalageOmbreEntiteY,
          taille,
          taille,
          rayon,
        )
        .fill({
          color: this.theme.ombrePortee,
          alpha: CONFIG_RENDU_ENTITES.alphaOmbreEntite,
        });

      this.calqueBatiments
        .roundRect(cx - demiTaille, cy - demiTaille, taille, taille, rayon)
        .fill({ color: palette.principal });

      const tailleToit = taille / CONFIG_RENDU_ENTITES.diviseurMoitie;
      const demiToit = tailleToit / CONFIG_RENDU_ENTITES.diviseurMoitie;
      this.calqueBatiments
        .roundRect(
          cx - demiToit,
          cy - demiToit,
          tailleToit,
          tailleToit,
          rayon / CONFIG_RENDU_ENTITES.diviseurMoitie,
        )
        .fill({ color: CONFIG_RENDU_ENTITES.couleurCorpsMaison });
    }

    for (const usine of usines) {
      if (usine.estSecondaireDouble) {
        continue;
      }

      const marge = CONFIG_RENDU_ENTITES.margeExterieureUsinePx;
      const x0 = usine.x * TAILLE_CASE_PX + marge;
      const y0 = usine.y * TAILLE_CASE_PX + marge;
      const largeur =
        usine.largeurCases * TAILLE_CASE_PX -
        marge * CONFIG_RENDU_ENTITES.diviseurMoitie;
      const hauteur =
        usine.hauteurCases * TAILLE_CASE_PX -
        marge * CONFIG_RENDU_ENTITES.diviseurMoitie;
      const rayon = CONFIG_RENDU_ENTITES.rayonUsinePx;

      const ax = usine.caseAncrageSortie.x * TAILLE_CASE_PX + demiCase;
      const ay = usine.caseAncrageSortie.y * TAILLE_CASE_PX + demiCase;
      const sx = usine.caseSortie.x * TAILLE_CASE_PX + demiCase;
      const sy = usine.caseSortie.y * TAILLE_CASE_PX + demiCase;

      this.calqueBatiments
        .moveTo(ax, ay)
        .lineTo(sx, sy)
        .stroke({
          color: CONFIG_ROUTES.couleurAsphalte,
          width: CONFIG_ROUTES.largeurChausseePx,
          cap: 'round',
        });

      this.calqueBatiments
        .roundRect(
          x0 + CONFIG_RENDU_ENTITES.decalageOmbreEntiteX,
          y0 + CONFIG_RENDU_ENTITES.decalageOmbreEntiteY,
          largeur,
          hauteur,
          rayon,
        )
        .fill({
          color: this.theme.ombrePortee,
          alpha: CONFIG_RENDU_ENTITES.alphaOmbreEntite,
        });

      this.calqueBatiments
        .roundRect(x0, y0, largeur, hauteur, rayon)
        .fill({ color: CONFIG_RENDU_ENTITES.couleurParkingUsine });

      let places = CONFIG_PARKING_USINE.placesSimpleDepuisOrigineCases;
      if (usine.usinePartenaire !== null) {
        places = CONFIG_PARKING_USINE.placesDoubleDepuisOrigineCases;
      }

      const demiLargeurPlacePx =
        CONFIG_PARKING_USINE.demiLargeurPlaceCases * TAILLE_CASE_PX;
      const yBas = y0 + hauteur - CONFIG_PARKING_USINE.margeParkingBasPx;
      const yHaut = yBas - CONFIG_PARKING_USINE.hauteurLigneParkingPx;

      for (let i = 0; i < places.length; i += 1) {
        const centrePlaceX =
          (usine.x + places[i].decalageX) * TAILLE_CASE_PX + demiCase;
        const bordGaucheX = centrePlaceX - demiLargeurPlacePx;
        this.calqueBatiments.moveTo(bordGaucheX, yHaut).lineTo(bordGaucheX, yBas);

        if (i === places.length - 1) {
          const bordDroitX = centrePlaceX + demiLargeurPlacePx;
          this.calqueBatiments.moveTo(bordDroitX, yHaut).lineTo(bordDroitX, yBas);
        }
      }
      this.calqueBatiments.stroke({
        color: CONFIG_RENDU_ENTITES.couleurMarquageParking,
        width: CONFIG_RENDU_ENTITES.epaisseurMarquageParking,
        alpha: CONFIG_RENDU_ENTITES.alphaMarquageParking,
        cap: 'round',
      });

      const palettePrincipale = COULEURS_RESEAU[usine.couleur];
      if (usine.usinePartenaire === null) {
        this.calqueToitsUsines
          .roundRect(
            x0,
            y0,
            largeur,
            CONFIG_RENDU_ENTITES.hauteurToitUsinePx,
            rayon,
          )
          .fill({ color: palettePrincipale.principal });
      } else {
        const ecart = CONFIG_RENDU_ENTITES.ecartToitsDoubleUsinePx;
        const largeurDemiToit =
          (largeur - ecart) / CONFIG_RENDU_ENTITES.diviseurMoitie;
        const palettePartenaire =
          COULEURS_RESEAU[usine.usinePartenaire.couleur];

        this.calqueToitsUsines
          .roundRect(
            x0,
            y0,
            largeurDemiToit,
            CONFIG_RENDU_ENTITES.hauteurToitUsinePx,
            rayon,
          )
          .fill({ color: palettePrincipale.principal });

        this.calqueToitsUsines
          .roundRect(
            x0 + largeurDemiToit + ecart,
            y0,
            largeurDemiToit,
            CONFIG_RENDU_ENTITES.hauteurToitUsinePx,
            rayon,
          )
          .fill({ color: palettePartenaire.principal });
      }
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

      const departY = y0 + CONFIG_RENDU_ENTITES.margePastillesHautPx;
      const nbParLigne = CONFIG_RENDU_ENTITES.nbColonnesPastillesUsine;
      const espacement = CONFIG_RENDU_ENTITES.espacementPastillesPx;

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

      gfx.visible = true;
      let decalageX = 0;
      let decalageY = 0;

      if (voiture.estSurVoieRoutiere()) {
        const droiteX = -voiture.dirY;
        const droiteY = voiture.dirX;
        decalageX = droiteX * CONFIG_ROUTES.decalageVoieDroitePx;
        decalageY = droiteY * CONFIG_ROUTES.decalageVoieDroitePx;
      }

      const px = voiture.x * TAILLE_CASE_PX + demiCase + decalageX;
      const py = voiture.y * TAILLE_CASE_PX + demiCase + decalageY;

      gfx.position.set(px, py);
      gfx.rotation = Math.atan2(voiture.dirY, voiture.dirX);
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
        color: this.theme.ombrePortee,
        alpha: CONFIG_RENDU_ENTITES.alphaOmbreEntite,
      });

    gfx
      .roundRect(-demiL, -demil, L, l, CONFIG_RENDU_ENTITES.rayonVoiturePx)
      .fill({ color: palette.principal });

    gfx
      .roundRect(
        CONFIG_RENDU_ENTITES.decalagePareBriseX -
          CONFIG_RENDU_ENTITES.largeurPareBrisePx / CONFIG_RENDU_ENTITES.diviseurMoitie,
        -CONFIG_RENDU_ENTITES.hauteurPareBrisePx / CONFIG_RENDU_ENTITES.diviseurMoitie,
        CONFIG_RENDU_ENTITES.largeurPareBrisePx,
        CONFIG_RENDU_ENTITES.hauteurPareBrisePx,
        CONFIG_RENDU_ENTITES.rayonPareBrisePx,
      )
      .fill({
        color: CONFIG_RENDU_ENTITES.couleurPareBriseVoiture,
        alpha: CONFIG_RENDU_ENTITES.alphaPareBriseVoiture,
      });

    this.calqueVoitures.addChild(gfx);
    this.graphiquesVoitures.set(voiture.id, gfx);
    return gfx;
  }

  private creerCalqueGrille(largeurMonde: number, hauteurMonde: number): Graphics {
    const graphiques = new Graphics();
    const nbColonnes = this.grille.obtenirLargeur();
    const nbLignes = this.grille.obtenirHauteur();

    for (let x = 0; x <= nbColonnes; x += 1) {
      const posX = x * TAILLE_CASE_PX;
      graphiques.moveTo(posX, 0).lineTo(posX, hauteurMonde);
    }

    for (let y = 0; y <= nbLignes; y += 1) {
      const posY = y * TAILLE_CASE_PX;
      graphiques.moveTo(0, posY).lineTo(largeurMonde, posY);
    }

    graphiques.stroke({
      color: this.theme.ligneGrille,
      width: CONFIG_RENDU.epaisseurLigneGrille,
      alpha: this.theme.alphaLigneGrille,
    });

    return graphiques;
  }

  private creerCalqueEau(): Graphics {
    const graphiques = new Graphics();
    const rayonExterieur = TAILLE_CASE_PX * CONFIG_RENDU.echelleRayonEau;
    const rayonInterieur = rayonExterieur * CONFIG_RENDU.echelleBordureProfondeEau;

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_EAU,
      rayonExterieur,
      this.theme.eau,
      1,
      0,
      0,
    );
    this.dessinerTerrainOrganique(
      graphiques,
      CASE_EAU,
      rayonInterieur,
      this.theme.eauProfonde,
      1,
      0,
      0,
    );

    return graphiques;
  }

  private creerCalqueMontagnes(): Graphics {
    const graphiques = new Graphics();
    const rayonBase = TAILLE_CASE_PX * CONFIG_RENDU.echelleRayonMontagne;
    const rayonSommet = rayonBase * CONFIG_RENDU.echelleSommetMontagne;

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_MONTAGNE,
      rayonBase,
      this.theme.ombrePortee,
      this.theme.alphaOmbrePortee,
      CONFIG_RENDU.decalageOmbreX,
      CONFIG_RENDU.decalageOmbreY,
    );

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_MONTAGNE,
      rayonBase,
      this.theme.montagne,
      1,
      0,
      0,
    );

    this.dessinerTerrainOrganique(
      graphiques,
      CASE_MONTAGNE,
      rayonSommet,
      this.theme.montagneSommet,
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
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    for (let y = 0; y < hauteur; y += 1) {
      for (let x = 0; x < largeur; x += 1) {
        if (this.grille.obtenirCase(x, y) !== typeCible) {
          continue;
        }
        const cx = x * TAILLE_CASE_PX + demiCase + decalageX;
        const cy = y * TAILLE_CASE_PX + demiCase + decalageY;
        graphiques.circle(cx, cy, rayon);
      }
    }
    graphiques.fill({ color: couleur, alpha });

    let possedeLiaison = false;
    for (let y = 0; y < hauteur; y += 1) {
      for (let x = 0; x < largeur; x += 1) {
        if (this.grille.obtenirCase(x, y) !== typeCible) {
          continue;
        }
        const cx1 = x * TAILLE_CASE_PX + demiCase + decalageX;
        const cy1 = y * TAILLE_CASE_PX + demiCase + decalageY;

        for (const dir of DIRECTIONS_RACCORD) {
          const nx = x + dir.dx;
          const ny = y + dir.dy;
          if (this.grille.obtenirCase(nx, ny) === typeCible) {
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
    const zoomAdapte =
      Math.min(echelleX, echelleY) *
      CONFIG_CAMERA.facteurCadrageInitial *
      this.facteurZoomExpansion;

    this.zoomMinAutorise = Math.min(
      CONFIG_CAMERA.zoomMax,
      Math.max(CONFIG_CAMERA.zoomMin, zoomAdapte),
    );
    this.zoomActuel = this.bornerZoom(zoomAdapte);
    this.conteneurMonde.scale.set(this.zoomActuel);
    this.conteneurMonde.position.set(
      largeurEcran / CONFIG_RENDU.diviseurDemiCase,
      hauteurEcran / CONFIG_RENDU.diviseurDemiCase,
    );
  }

  private dessinerVignettage(): void {
    const largeur = this.application.screen.width;
    const hauteur = this.application.screen.height;
    const demiLargeur = largeur / CONFIG_RENDU.diviseurDemiCase;
    const demiHauteur = hauteur / CONFIG_RENDU.diviseurDemiCase;
    const diagonale = Math.hypot(demiLargeur, demiHauteur);
    const nbAnneaux = CONFIG_RENDU.nbAnneauxVignette;

    this.calqueVignettage.clear();

    for (let i = 0; i < nbAnneaux; i += 1) {
      const progression = i / (nbAnneaux - 1);
      const facteurRayon =
        CONFIG_RENDU.facteurRayonMinVignette +
        progression *
          (CONFIG_RENDU.facteurRayonMaxVignette - CONFIG_RENDU.facteurRayonMinVignette);
      const rayonInterne = diagonale * facteurRayon;
      const alphaAnneau =
        (this.theme.alphaVignettage / nbAnneaux) * (progression + 1);

      this.calqueVignettage
        .rect(0, 0, largeur, hauteur)
        .fill({ color: this.theme.vignettageCouleur, alpha: alphaAnneau })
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
      },
      { passive: false },
    );

    canvas.addEventListener('pointerdown', (evenement: PointerEvent) => {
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
      if (!this.enCoursDeDeplacement) {
        return;
      }
      const dx = evenement.clientX - this.dernierPointeurX;
      const dy = evenement.clientY - this.dernierPointeurY;
      this.dernierPointeurX = evenement.clientX;
      this.dernierPointeurY = evenement.clientY;

      this.conteneurMonde.position.x += dx;
      this.conteneurMonde.position.y += dy;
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
