import { Application, Container, Graphics } from 'pixi.js';
import {
  CASE_EAU,
  CASE_MONTAGNE,
  CONFIG_CAMERA,
  CONFIG_PARKING_USINE,
  CONFIG_RENDU,
  CONFIG_RENDU_ENTITES,
  CONFIG_ROUTES,
  COULEURS_RESEAU,
  TAILLE_CASE_PX,
  THEMES_VISUELS,
  ThemeVisuel,
  TypeCase,
} from '../config';
import { Maison, Usine, Voiture } from '../models/Entity';
import { Grille } from '../models/Grid';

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
  private readonly calqueRoutes: Graphics;
  private readonly calqueBatiments: Graphics;
  private readonly calqueToitsUsines: Graphics;
  private readonly calqueDemandes: Graphics;
  private readonly calqueVoitures: Container;
  private readonly graphiquesVoitures: Map<string, Graphics>;
  private readonly calqueVignettage: Graphics;
  private readonly theme: ThemeVisuel;
  private readonly grille: Grille;
  private zoomActuel: number;
  private enCoursDeDeplacement: boolean;
  private dernierPointeurX: number;
  private dernierPointeurY: number;

  constructor(grille: Grille, themeId: keyof typeof THEMES_VISUELS) {
    this.application = new Application();
    this.conteneurMonde = new Container();
    this.calqueRoutes = new Graphics();
    this.calqueBatiments = new Graphics();
    this.calqueToitsUsines = new Graphics();
    this.calqueDemandes = new Graphics();
    this.calqueVoitures = new Container();
    this.graphiquesVoitures = new Map<string, Graphics>();
    this.calqueVignettage = new Graphics();
    this.grille = grille;
    this.theme = THEMES_VISUELS[themeId];
    this.zoomActuel = CONFIG_CAMERA.zoomInitial;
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

  public ajouterBoucle(rappel: (dtSecondes: number) => void): void {
    this.application.ticker.add((ticker) => {
      rappel(ticker.deltaMS / CONFIG_RENDU.msParSeconde);
    });
  }

  public rafraichirReseau(
    maisons: readonly Maison[],
    usines: readonly Usine[],
  ): void {
    this.dessinerRoutes();
    this.dessinerBatiments(maisons, usines);
    this.dessinerDemandes(usines);
  }

  public mettreAJourEntites(
    usines: readonly Usine[],
    voitures: readonly Voiture[],
  ): void {
    this.dessinerDemandes(usines);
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

    const calqueGrille = this.creerCalqueGrille(largeurMonde, hauteurMonde);
    this.conteneurMonde.addChild(calqueGrille);

    const calqueEau = this.creerCalqueEau();
    this.conteneurMonde.addChild(calqueEau);

    const calqueMontagnes = this.creerCalqueMontagnes();
    this.conteneurMonde.addChild(calqueMontagnes);

    this.conteneurMonde.addChild(this.calqueRoutes);
    this.conteneurMonde.addChild(this.calqueBatiments);
    this.conteneurMonde.addChild(this.calqueVoitures);
    this.conteneurMonde.addChild(this.calqueToitsUsines);
    this.conteneurMonde.addChild(this.calqueDemandes);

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
      const cx = usine.x * TAILLE_CASE_PX + demiCase;
      const cy = usine.y * TAILLE_CASE_PX + demiCase;
      const largeur = CONFIG_RENDU_ENTITES.largeurUsinePx;
      const hauteur = CONFIG_RENDU_ENTITES.hauteurUsinePx;
      const demiL = largeur / CONFIG_RENDU_ENTITES.diviseurMoitie;
      const demiH = hauteur / CONFIG_RENDU_ENTITES.diviseurMoitie;
      const rayon = CONFIG_RENDU_ENTITES.rayonUsinePx;
      const palette = COULEURS_RESEAU[usine.couleur];

      this.calqueBatiments
        .roundRect(
          cx - demiL + CONFIG_RENDU_ENTITES.decalageOmbreEntiteX,
          cy - demiH + CONFIG_RENDU_ENTITES.decalageOmbreEntiteY,
          largeur,
          hauteur,
          rayon,
        )
        .fill({
          color: this.theme.ombrePortee,
          alpha: CONFIG_RENDU_ENTITES.alphaOmbreEntite,
        });

      this.calqueBatiments
        .roundRect(cx - demiL, cy - demiH, largeur, hauteur, rayon)
        .fill({ color: CONFIG_RENDU_ENTITES.couleurParkingUsine });

      const places = CONFIG_PARKING_USINE.placesRelativeCases;
      const demiLargeurPlacePx =
        CONFIG_PARKING_USINE.demiLargeurPlaceCases * TAILLE_CASE_PX;
      const yBas = cy + demiH - CONFIG_PARKING_USINE.margeParkingBasPx;
      const yHaut = yBas - CONFIG_PARKING_USINE.hauteurLigneParkingPx;

      for (let i = 0; i < places.length; i += 1) {
        const centrePlaceX = cx + places[i].decalageX * TAILLE_CASE_PX;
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

      this.calqueToitsUsines
        .roundRect(
          cx - demiL,
          cy - demiH,
          largeur,
          CONFIG_RENDU_ENTITES.hauteurToitUsinePx,
          rayon,
        )
        .fill({ color: palette.principal });
    }
  }

  private dessinerDemandes(usines: readonly Usine[]): void {
    this.calqueDemandes.clear();
    const demiCase = TAILLE_CASE_PX / CONFIG_RENDU.diviseurDemiCase;

    for (const usine of usines) {
      const nbDemandes = usine.obtenirDemandesEnAttente();
      if (nbDemandes <= 0) {
        continue;
      }

      const cx = usine.x * TAILLE_CASE_PX + demiCase;
      const cy =
        usine.y * TAILLE_CASE_PX +
        demiCase -
        CONFIG_RENDU_ENTITES.hauteurUsinePx / CONFIG_RENDU_ENTITES.diviseurMoitie +
        CONFIG_RENDU_ENTITES.margePastillesHautPx;

      const nbParLigne = CONFIG_RENDU_ENTITES.nbColonnesPastillesUsine;
      const espacement = CONFIG_RENDU_ENTITES.espacementPastillesPx;

      for (let i = 0; i < nbDemandes; i += 1) {
        const colonne = i % nbParLigne;
        const ligne = Math.floor(i / nbParLigne);
        const decalageX = (colonne - (nbParLigne - 1) / CONFIG_RENDU_ENTITES.diviseurMoitie) * espacement;
        const decalageY = ligne * espacement;

        this.calqueDemandes.circle(
          cx + decalageX,
          cy + decalageY,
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

    const echelleX = largeurEcran / largeurMonde;
    const echelleY = hauteurEcran / hauteurMonde;
    const zoomAdapte =
      Math.min(echelleX, echelleY) * CONFIG_CAMERA.facteurCadrageInitial;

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
      if (
        evenement.button === CONFIG_CAMERA.boutonDeplacementPrincipal ||
        evenement.button === CONFIG_CAMERA.boutonDeplacementAuxiliaire
      ) {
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
    if (zoom < CONFIG_CAMERA.zoomMin) {
      return CONFIG_CAMERA.zoomMin;
    }
    if (zoom > CONFIG_CAMERA.zoomMax) {
      return CONFIG_CAMERA.zoomMax;
    }
    return zoom;
  }
}
