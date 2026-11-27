import { Application, Container, Graphics } from 'pixi.js';
import {
  CASE_EAU,
  CASE_MONTAGNE,
  CONFIG_CAMERA,
  CONFIG_RENDU,
  TAILLE_CASE_PX,
  THEMES_VISUELS,
  ThemeVisuel,
  TypeCase,
} from '../config';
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
 * reliefs organiques sans effet d'escalier, ombres douces, vignettage et caméra zoomable.
 */
export class PixiRenderer {
  private readonly application: Application;
  private readonly conteneurMonde: Container;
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

    this.conteneurMonde.pivot.set(
      largeurMonde / CONFIG_RENDU.diviseurDemiCase,
      hauteurMonde / CONFIG_RENDU.diviseurDemiCase,
    );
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

  /**
   * Trace des formes continues et arrondies en reliant chaque case active
   * à ses voisines cardinales et diagonales pour supprimer tout effet d'escalier.
   */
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
