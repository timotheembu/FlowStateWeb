import {
  CARTES_DISPONIBLES,
  CASE_EAU,
  CASE_MAISON,
  CASE_MONTAGNE,
  CASE_ROUTE,
  CASE_USINE,
  CASE_VIDE,
  CONFIG_RENDU,
  CONFIG_ROUTES,
  DefinitionCarte,
  IdentifiantCarte,
  ParametresBassin,
  ParametresMassif,
  ParametresRiviereSinus,
  TAILLE_GRILLE,
  TypeCase,
} from '../config';

export interface CoordonneesGrille {
  readonly x: number;
  readonly y: number;
}

export interface AreteConnexion {
  readonly a: CoordonneesGrille;
  readonly b: CoordonneesGrille;
}

/**
 * Modèle pur de la grille 30x30 (aucun import PixiJS ni DOM).
 * Gère la matrice de terrains, le graphe de connexions explicites et le stock de routes.
 */
export class Grille {
  private readonly largeur: number;
  private readonly hauteur: number;
  private readonly cellules: TypeCase[][];
  private readonly carteId: IdentifiantCarte;
  private readonly connexions: Map<string, Set<string>>;
  private readonly sortiesBatiments: Map<string, string>;
  private stockRoutes: number;

  constructor(carteId: IdentifiantCarte) {
    this.largeur = TAILLE_GRILLE;
    this.hauteur = TAILLE_GRILLE;
    this.carteId = carteId;
    this.cellules = this.creerMatriceVide();
    this.connexions = new Map<string, Set<string>>();
    this.sortiesBatiments = new Map<string, string>();
    this.stockRoutes = CONFIG_ROUTES.stockInitialRoutes;
    this.genererTerrainPourCarte(carteId);
  }

  public obtenirLargeur(): number {
    return this.largeur;
  }

  public obtenirHauteur(): number {
    return this.hauteur;
  }

  public obtenirCarteId(): IdentifiantCarte {
    return this.carteId;
  }

  public obtenirStockRoutes(): number {
    return this.stockRoutes;
  }

  public estDansGrille(x: number, y: number): boolean {
    if (x < 0 || x >= this.largeur) {
      return false;
    }
    if (y < 0 || y >= this.hauteur) {
      return false;
    }
    return true;
  }

  public obtenirCase(x: number, y: number): TypeCase {
    if (!this.estDansGrille(x, y)) {
      return CASE_VIDE;
    }
    return this.cellules[y][x];
  }

  public definirCase(x: number, y: number, typeCase: TypeCase): void {
    if (!this.estDansGrille(x, y)) {
      return;
    }
    this.cellules[y][x] = typeCase;
  }

  public placerRoute(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    const typeActuel = this.obtenirCase(x, y);
    if (typeActuel === CASE_ROUTE) {
      return true;
    }
    if (typeActuel !== CASE_VIDE) {
      return false;
    }
    if (this.stockRoutes <= 0) {
      return false;
    }
    this.definirCase(x, y, CASE_ROUTE);
    this.stockRoutes -= 1;
    return true;
  }

  public enregistrerBatiment(
    x: number,
    y: number,
    typeBatiment: typeof CASE_MAISON | typeof CASE_USINE,
    sortieX: number,
    sortieY: number,
  ): boolean {
    if (!this.estDansGrille(x, y) || !this.estDansGrille(sortieX, sortieY)) {
      return false;
    }
    if (!this.sontAdjacentes(x, y, sortieX, sortieY)) {
      return false;
    }
    const typeCaseBatiment = this.obtenirCase(x, y);
    if (typeCaseBatiment !== CASE_VIDE) {
      return false;
    }
    const typeCaseSortie = this.obtenirCase(sortieX, sortieY);
    if (typeCaseSortie === CASE_EAU || typeCaseSortie === CASE_MONTAGNE) {
      return false;
    }

    this.definirCase(x, y, typeBatiment);
    if (typeCaseSortie === CASE_VIDE) {
      this.definirCase(sortieX, sortieY, CASE_ROUTE);
    }

    const cleBatiment = this.cleCellule(x, y);
    const cleSortie = this.cleCellule(sortieX, sortieY);
    this.sortiesBatiments.set(cleBatiment, cleSortie);

    return this.connecterCases(x, y, sortieX, sortieY);
  }

  public connecterCases(ax: number, ay: number, bx: number, by: number): boolean {
    if (!this.estDansGrille(ax, ay) || !this.estDansGrille(bx, by)) {
      return false;
    }
    if (!this.sontAdjacentes(ax, ay, bx, by)) {
      return false;
    }

    const typeA = this.obtenirCase(ax, ay);
    const typeB = this.obtenirCase(bx, by);

    if (
      typeA === CASE_EAU ||
      typeA === CASE_MONTAGNE ||
      typeB === CASE_EAU ||
      typeB === CASE_MONTAGNE
    ) {
      return false;
    }

    if (!this.respecteRegleSortieBatiment(ax, ay, bx, by, typeA)) {
      return false;
    }
    if (!this.respecteRegleSortieBatiment(bx, by, ax, ay, typeB)) {
      return false;
    }

    if (typeA === CASE_VIDE) {
      if (!this.placerRoute(ax, ay)) {
        return false;
      }
    }
    if (typeB === CASE_VIDE) {
      if (!this.placerRoute(bx, by)) {
        return false;
      }
    }

    const cleA = this.cleCellule(ax, ay);
    const cleB = this.cleCellule(bx, by);

    this.ajouterLienGraphe(cleA, cleB);
    this.ajouterLienGraphe(cleB, cleA);
    return true;
  }

  public deconnecterCases(ax: number, ay: number, bx: number, by: number): void {
    const cleA = this.cleCellule(ax, ay);
    const cleB = this.cleCellule(bx, by);

    const voisinsA = this.connexions.get(cleA);
    if (voisinsA !== undefined) {
      voisinsA.delete(cleB);
    }

    const voisinsB = this.connexions.get(cleB);
    if (voisinsB !== undefined) {
      voisinsB.delete(cleA);
    }
  }

  public sontConnectees(ax: number, ay: number, bx: number, by: number): boolean {
    const cleA = this.cleCellule(ax, ay);
    const cleB = this.cleCellule(bx, by);
    const voisinsA = this.connexions.get(cleA);
    if (voisinsA === undefined) {
      return false;
    }
    return voisinsA.has(cleB);
  }

  public obtenirVoisinsConnectes(x: number, y: number): CoordonneesGrille[] {
    const cle = this.cleCellule(x, y);
    const voisins = this.connexions.get(cle);
    if (voisins === undefined) {
      return [];
    }

    const resultat: CoordonneesGrille[] = [];
    for (const cleVoisin of voisins) {
      resultat.push(this.decoderCle(cleVoisin));
    }
    return resultat;
  }

  public obtenirToutesLesAretes(): AreteConnexion[] {
    const aretes: AreteConnexion[] = [];
    for (const [cleA, voisins] of this.connexions.entries()) {
      for (const cleB of voisins) {
        if (cleA < cleB) {
          aretes.push({
            a: this.decoderCle(cleA),
            b: this.decoderCle(cleB),
          });
        }
      }
    }
    return aretes;
  }

  private respecteRegleSortieBatiment(
    x: number,
    y: number,
    autreX: number,
    autreY: number,
    typeCellule: TypeCase,
  ): boolean {
    if (typeCellule !== CASE_MAISON && typeCellule !== CASE_USINE) {
      return true;
    }

    const cleBatiment = this.cleCellule(x, y);
    const cleAutre = this.cleCellule(autreX, autreY);
    const sortieAttendue = this.sortiesBatiments.get(cleBatiment);
    if (sortieAttendue !== cleAutre) {
      return false;
    }

    const connexionsExistantes = this.connexions.get(cleBatiment);
    if (connexionsExistantes !== undefined && connexionsExistantes.size >= 1) {
      return connexionsExistantes.has(cleAutre);
    }
    return true;
  }

  private sontAdjacentes(ax: number, ay: number, bx: number, by: number): boolean {
    const dx = Math.abs(ax - bx);
    const dy = Math.abs(ay - by);
    if (dx === 0 && dy === 0) {
      return false;
    }
    if (dx <= 1 && dy <= 1) {
      return true;
    }
    return false;
  }

  private ajouterLienGraphe(source: string, cible: string): void {
    let voisins = this.connexions.get(source);
    if (voisins === undefined) {
      voisins = new Set<string>();
      this.connexions.set(source, voisins);
    }
    voisins.add(cible);
  }

  private cleCellule(x: number, y: number): string {
    return `${x},${y}`;
  }

  private decoderCle(cle: string): CoordonneesGrille {
    const parties = cle.split(',');
    return {
      x: Number(parties[0]),
      y: Number(parties[1]),
    };
  }

  private creerMatriceVide(): TypeCase[][] {
    const matrice: TypeCase[][] = [];
    for (let y = 0; y < this.hauteur; y += 1) {
      const ligne: TypeCase[] = [];
      for (let x = 0; x < this.largeur; x += 1) {
        ligne.push(CASE_VIDE);
      }
      matrice.push(ligne);
    }
    return matrice;
  }

  private genererTerrainPourCarte(carteId: IdentifiantCarte): void {
    const definition: DefinitionCarte = CARTES_DISPONIBLES[carteId];

    for (const riviere of definition.rivieres) {
      this.tracerRiviereSinus(riviere);
    }

    for (const bassin of definition.bassins) {
      this.tracerBassin(bassin);
    }

    for (const massif of definition.massifs) {
      this.tracerMassif(massif);
    }
  }

  private tracerRiviereSinus(parametres: ParametresRiviereSinus): void {
    const pas = CONFIG_RENDU.facteurPasRiviere;
    for (let t = parametres.debut; t <= parametres.fin; t += pas) {
      const decalage =
        Math.sin(t * parametres.frequence + parametres.phase) * parametres.amplitude;
      const centre = parametres.positionBase + decalage;

      if (parametres.axe === 'horizontal') {
        const xArrondi = Math.round(t);
        const yMin = Math.floor(centre - parametres.demiLargeur);
        const yMax = Math.ceil(centre + parametres.demiLargeur);
        for (let y = yMin; y <= yMax; y += 1) {
          if (Math.abs(y - centre) <= parametres.demiLargeur) {
            this.definirCase(xArrondi, y, CASE_EAU);
          }
        }
      } else {
        const yArrondi = Math.round(t);
        const xMin = Math.floor(centre - parametres.demiLargeur);
        const xMax = Math.ceil(centre + parametres.demiLargeur);
        for (let x = xMin; x <= xMax; x += 1) {
          if (Math.abs(x - centre) <= parametres.demiLargeur) {
            this.definirCase(x, yArrondi, CASE_EAU);
          }
        }
      }
    }
  }

  private tracerBassin(bassin: ParametresBassin): void {
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        const dx = (x - bassin.centreX) / bassin.rayonX;
        const dy = (y - bassin.centreY) / bassin.rayonY;
        const distanceNormalisee = dx * dx + dy * dy;
        if (distanceNormalisee <= 1) {
          this.definirCase(x, y, CASE_EAU);
        }
      }
    }
  }

  private tracerMassif(massif: ParametresMassif): void {
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        if (this.obtenirCase(x, y) === CASE_EAU) {
          continue;
        }
        const dx = (x - massif.centreX) / massif.rayonX;
        const dy = (y - massif.centreY) / massif.rayonY;
        const angle = Math.atan2(dy, dx);
        const modulation =
          1 +
          Math.sin(angle * CONFIG_RENDU.facteurHarmoniqueMassif + massif.phase) *
            massif.facteurOndulation;
        const distanceNormalisee = Math.sqrt(dx * dx + dy * dy);
        if (distanceNormalisee <= modulation) {
          this.definirCase(x, y, CASE_MONTAGNE);
        }
      }
    }
  }
}
