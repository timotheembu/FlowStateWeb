import {
  CARTES_DISPONIBLES,
  CASE_EAU,
  CASE_MAISON,
  CASE_MONTAGNE,
  CASE_ROUTE,
  CASE_USINE,
  CASE_VIDE,
  CONFIG_INFRASTRUCTURES,
  CONFIG_RENDU,
  CONFIG_ROUTES,
  DefinitionCarte,
  IdentifiantCarte,
  ParametresBassin,
  ParametresMassif,
  ParametresRiviereSinus,
  TAILLE_GRILLE,
  TypeBonusHebdomadaire,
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

export type AxeFeu = 'HORIZONTAL' | 'VERTICAL';

export interface FeuCirculation {
  readonly x: number;
  readonly y: number;
  axeVert: AxeFeu;
  chrono: number;
}

export interface Autoroute {
  readonly id: string;
  readonly numero: number;
  readonly depart: CoordonneesGrille;
  readonly arrivee: CoordonneesGrille;
}

/**
 * Modèle pur de la grille 30x30 (aucun import PixiJS ni DOM).
 * Gère les terrains, connexions explicites, infrastructures spéciales et stocks.
 */
export class Grille {
  private readonly largeur: number;
  private readonly hauteur: number;
  private readonly cellules: TypeCase[][];
  private readonly terrainsOrigine: Map<string, TypeCase>;
  private readonly carteId: IdentifiantCarte;
  private readonly connexions: Map<string, Set<string>>;
  private readonly sortiesBatiments: Map<string, string>;
  private readonly ponts: Set<string>;
  private readonly tunnels: Set<string>;
  private readonly feuxCirculation: Map<string, FeuCirculation>;
  private readonly rondsPoints: Set<string>;
  private readonly autoroutes: Autoroute[];
  private stockRoutes: number;
  private stockPonts: number;
  private stockTunnels: number;
  private stockFeux: number;
  private stockRondsPoints: number;
  private stockAutoroutes: number;

  constructor(carteId: IdentifiantCarte) {
    this.largeur = TAILLE_GRILLE;
    this.hauteur = TAILLE_GRILLE;
    this.carteId = carteId;
    this.cellules = this.creerMatriceVide();
    this.terrainsOrigine = new Map<string, TypeCase>();
    this.connexions = new Map<string, Set<string>>();
    this.sortiesBatiments = new Map<string, string>();
    this.ponts = new Set<string>();
    this.tunnels = new Set<string>();
    this.feuxCirculation = new Map<string, FeuCirculation>();
    this.rondsPoints = new Set<string>();
    this.autoroutes = [];
    this.stockRoutes = CONFIG_ROUTES.stockInitialRoutes;
    this.stockPonts = CONFIG_INFRASTRUCTURES.stockInitialPonts;
    this.stockTunnels = CONFIG_INFRASTRUCTURES.stockInitialTunnels;
    this.stockFeux = CONFIG_INFRASTRUCTURES.stockInitialFeux;
    this.stockRondsPoints = CONFIG_INFRASTRUCTURES.stockInitialRondsPoints;
    this.stockAutoroutes = CONFIG_INFRASTRUCTURES.stockInitialAutoroutes;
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

  public obtenirStockPonts(): number {
    return this.stockPonts;
  }

  public obtenirStockTunnels(): number {
    return this.stockTunnels;
  }

  public obtenirStockFeux(): number {
    return this.stockFeux;
  }

  public obtenirStockRondsPoints(): number {
    return this.stockRondsPoints;
  }

  public obtenirStockAutoroutes(): number {
    return this.stockAutoroutes;
  }

  public crediterRoutes(quantite: number): void {
    if (quantite > 0) {
      this.stockRoutes += quantite;
    }
  }

  public crediterBonus(typeBonus: TypeBonusHebdomadaire, quantite: number): void {
    if (quantite <= 0) {
      return;
    }
    if (typeBonus === 'PONT') {
      this.stockPonts += quantite;
    } else if (typeBonus === 'TUNNEL') {
      this.stockTunnels += quantite;
    } else if (typeBonus === 'FEU_CIRCULATION') {
      this.stockFeux += quantite;
    } else if (typeBonus === 'ROND_POINT') {
      this.stockRondsPoints += quantite;
    } else if (typeBonus === 'AUTOROUTE') {
      this.stockAutoroutes += quantite;
    }
  }

  public trouverSortieLibreAdjacente(
    x: number,
    y: number,
  ): CoordonneesGrille | null {
    const directions: readonly CoordonneesGrille[] = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    for (const dir of directions) {
      const sx = x + dir.x;
      const sy = y + dir.y;
      if (this.estDansGrille(sx, sy) && this.obtenirCase(sx, sy) === CASE_VIDE) {
        return { x: sx, y: sy };
      }
    }
    return null;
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

  public peutPlacerRoute(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    const typeActuel = this.obtenirCase(x, y);
    if (typeActuel === CASE_ROUTE) {
      return true;
    }
    if (typeActuel === CASE_MAISON || typeActuel === CASE_USINE) {
      return false;
    }
    if (this.stockRoutes <= 0) {
      return false;
    }
    if (typeActuel === CASE_EAU) {
      return this.stockPonts > 0;
    }
    if (typeActuel === CASE_MONTAGNE) {
      return this.stockTunnels > 0;
    }
    return typeActuel === CASE_VIDE;
  }

  public placerRoute(x: number, y: number): boolean {
    if (!this.peutPlacerRoute(x, y)) {
      return false;
    }
    const typeActuel = this.obtenirCase(x, y);
    if (typeActuel === CASE_ROUTE) {
      return true;
    }

    const cle = this.cleCellule(x, y);
    this.terrainsOrigine.set(cle, typeActuel);

    if (typeActuel === CASE_EAU) {
      this.ponts.add(cle);
      this.stockPonts -= 1;
    } else if (typeActuel === CASE_MONTAGNE) {
      this.tunnels.add(cle);
      this.stockTunnels -= 1;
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
      this.terrainsOrigine.set(this.cleCellule(sortieX, sortieY), CASE_VIDE);
      this.definirCase(sortieX, sortieY, CASE_ROUTE);
    }

    const cleBatiment = this.cleCellule(x, y);
    const cleSortie = this.cleCellule(sortieX, sortieY);
    this.sortiesBatiments.set(cleBatiment, cleSortie);

    return this.connecterCases(x, y, sortieX, sortieY);
  }

  public reorienterSortieBatiment(
    batimentX: number,
    batimentY: number,
    nouvelleSortieX: number,
    nouvelleSortieY: number,
  ): boolean {
    if (
      !this.estDansGrille(batimentX, batimentY) ||
      !this.estDansGrille(nouvelleSortieX, nouvelleSortieY)
    ) {
      return false;
    }
    if (!this.sontAdjacentes(batimentX, batimentY, nouvelleSortieX, nouvelleSortieY)) {
      return false;
    }

    const typeBatiment = this.obtenirCase(batimentX, batimentY);
    if (typeBatiment !== CASE_MAISON && typeBatiment !== CASE_USINE) {
      return false;
    }

    const typeNouvelleSortie = this.obtenirCase(nouvelleSortieX, nouvelleSortieY);
    if (typeNouvelleSortie !== CASE_VIDE && typeNouvelleSortie !== CASE_ROUTE) {
      return false;
    }

    const cleBatiment = this.cleCellule(batimentX, batimentY);
    const cleAncienneSortie = this.sortiesBatiments.get(cleBatiment);
    const cleNouvelleSortie = this.cleCellule(nouvelleSortieX, nouvelleSortieY);

    if (cleAncienneSortie === cleNouvelleSortie) {
      return true;
    }

    if (cleAncienneSortie !== undefined) {
      const ancienne = this.decoderCle(cleAncienneSortie);
      this.deconnecterCases(batimentX, batimentY, ancienne.x, ancienne.y);
      this.sortiesBatiments.delete(cleBatiment);

      const voisinsAncienne = this.connexions.get(cleAncienneSortie);
      const nbVoisins = voisinsAncienne !== undefined ? voisinsAncienne.size : 0;
      if (nbVoisins === 0 && !this.estCaseSortieObligatoire(ancienne.x, ancienne.y)) {
        const origine = this.terrainsOrigine.get(cleAncienneSortie);
        if (origine !== undefined) {
          this.definirCase(ancienne.x, ancienne.y, origine);
          this.terrainsOrigine.delete(cleAncienneSortie);
        } else {
          this.definirCase(ancienne.x, ancienne.y, CASE_VIDE);
        }
      }
    }

    if (typeNouvelleSortie === CASE_VIDE) {
      this.terrainsOrigine.set(cleNouvelleSortie, CASE_VIDE);
      this.definirCase(nouvelleSortieX, nouvelleSortieY, CASE_ROUTE);
    }

    this.sortiesBatiments.set(cleBatiment, cleNouvelleSortie);
    this.ajouterLienGraphe(cleBatiment, cleNouvelleSortie);
    this.ajouterLienGraphe(cleNouvelleSortie, cleBatiment);
    return true;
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

    if (!this.respecteRegleSortieBatiment(ax, ay, bx, by, typeA)) {
      return false;
    }
    if (!this.respecteRegleSortieBatiment(bx, by, ax, ay, typeB)) {
      return false;
    }

    const aEstBatiment = typeA === CASE_MAISON || typeA === CASE_USINE;
    const bEstBatiment = typeB === CASE_MAISON || typeB === CASE_USINE;

    if (!aEstBatiment && !this.peutPlacerRoute(ax, ay)) {
      return false;
    }
    if (!bEstBatiment && !this.peutPlacerRoute(bx, by)) {
      return false;
    }

    if (!aEstBatiment) {
      this.placerRoute(ax, ay);
    }
    if (!bEstBatiment) {
      this.placerRoute(bx, by);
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

  public estCaseSortieObligatoire(x: number, y: number): boolean {
    const cle = this.cleCellule(x, y);
    for (const cleSortie of this.sortiesBatiments.values()) {
      if (cleSortie === cle) {
        return true;
      }
    }
    return false;
  }

  public estSegmentSortieObligatoire(
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): boolean {
    const cleA = this.cleCellule(ax, ay);
    const cleB = this.cleCellule(bx, by);
    if (this.sortiesBatiments.get(cleA) === cleB) {
      return true;
    }
    if (this.sortiesBatiments.get(cleB) === cleA) {
      return true;
    }
    return false;
  }

  public supprimerRouteOuInfrastructure(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }

    const typeActuel = this.obtenirCase(x, y);
    if (typeActuel !== CASE_ROUTE) {
      return false;
    }

    let modifie = false;
    if (this.supprimerFeuCirculation(x, y)) {
      modifie = true;
    }
    if (this.supprimerRondPoint(x, y)) {
      modifie = true;
    }
    if (this.supprimerAutoroutesSurCase(x, y) > 0) {
      modifie = true;
    }

    if (this.estCaseSortieObligatoire(x, y)) {
      const voisins = this.obtenirVoisinsConnectes(x, y);
      for (const voisin of voisins) {
        if (!this.estSegmentSortieObligatoire(x, y, voisin.x, voisin.y)) {
          this.deconnecterCases(x, y, voisin.x, voisin.y);
          modifie = true;
        }
      }
      return modifie;
    }

    const voisins = this.obtenirVoisinsConnectes(x, y);
    for (const voisin of voisins) {
      this.deconnecterCases(x, y, voisin.x, voisin.y);
    }

    const cle = this.cleCellule(x, y);
    if (this.ponts.has(cle)) {
      this.ponts.delete(cle);
      this.stockPonts += 1;
    }
    if (this.tunnels.has(cle)) {
      this.tunnels.delete(cle);
      this.stockTunnels += 1;
    }

    const terrainOrigine = this.terrainsOrigine.get(cle);
    if (terrainOrigine !== undefined) {
      this.definirCase(x, y, terrainOrigine);
      this.terrainsOrigine.delete(cle);
    } else {
      this.definirCase(x, y, CASE_VIDE);
    }

    this.stockRoutes += 1;
    return true;
  }

  public placerFeuCirculation(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    if (this.obtenirCase(x, y) !== CASE_ROUTE) {
      return false;
    }
    const cle = this.cleCellule(x, y);
    if (this.feuxCirculation.has(cle) || this.rondsPoints.has(cle)) {
      return false;
    }
    if (this.stockFeux <= 0) {
      return false;
    }
    this.feuxCirculation.set(cle, {
      x,
      y,
      axeVert: 'HORIZONTAL',
      chrono: 0,
    });
    this.stockFeux -= 1;
    return true;
  }

  public supprimerFeuCirculation(x: number, y: number): boolean {
    const cle = this.cleCellule(x, y);
    if (!this.feuxCirculation.has(cle)) {
      return false;
    }
    this.feuxCirculation.delete(cle);
    this.stockFeux += 1;
    return true;
  }

  public obtenirFeuCirculation(x: number, y: number): FeuCirculation | null {
    const feu = this.feuxCirculation.get(this.cleCellule(x, y));
    if (feu === undefined) {
      return null;
    }
    return feu;
  }

  public obtenirTousLesFeux(): FeuCirculation[] {
    return Array.from(this.feuxCirculation.values());
  }

  public mettreAJourFeux(dtSecondes: number): void {
    for (const feu of this.feuxCirculation.values()) {
      feu.chrono += dtSecondes;
      if (feu.chrono >= CONFIG_INFRASTRUCTURES.dureeCycleFeuSec) {
        feu.chrono -= CONFIG_INFRASTRUCTURES.dureeCycleFeuSec;
        if (feu.axeVert === 'HORIZONTAL') {
          feu.axeVert = 'VERTICAL';
        } else {
          feu.axeVert = 'HORIZONTAL';
        }
      }
    }
  }

  public placerRondPoint(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    if (this.obtenirCase(x, y) !== CASE_ROUTE) {
      return false;
    }
    const cle = this.cleCellule(x, y);
    if (this.rondsPoints.has(cle) || this.feuxCirculation.has(cle)) {
      return false;
    }
    if (this.stockRondsPoints <= 0) {
      return false;
    }
    this.rondsPoints.add(cle);
    this.stockRondsPoints -= 1;
    return true;
  }

  public supprimerRondPoint(x: number, y: number): boolean {
    const cle = this.cleCellule(x, y);
    if (!this.rondsPoints.has(cle)) {
      return false;
    }
    this.rondsPoints.delete(cle);
    this.stockRondsPoints += 1;
    return true;
  }

  public estRondPoint(x: number, y: number): boolean {
    return this.rondsPoints.has(this.cleCellule(x, y));
  }

  public obtenirTousLesRondsPoints(): CoordonneesGrille[] {
    const resultat: CoordonneesGrille[] = [];
    for (const cle of this.rondsPoints) {
      resultat.push(this.decoderCle(cle));
    }
    return resultat;
  }

  public obtenirTousLesPonts(): CoordonneesGrille[] {
    const resultat: CoordonneesGrille[] = [];
    for (const cle of this.ponts) {
      resultat.push(this.decoderCle(cle));
    }
    return resultat;
  }

  public obtenirTousLesTunnels(): CoordonneesGrille[] {
    const resultat: CoordonneesGrille[] = [];
    for (const cle of this.tunnels) {
      resultat.push(this.decoderCle(cle));
    }
    return resultat;
  }

  public placerAutoroute(
    depart: CoordonneesGrille,
    arrivee: CoordonneesGrille,
  ): boolean {
    if (
      !this.estDansGrille(depart.x, depart.y) ||
      !this.estDansGrille(arrivee.x, arrivee.y)
    ) {
      return false;
    }
    if (depart.x === arrivee.x && depart.y === arrivee.y) {
      return false;
    }
    if (
      this.obtenirCase(depart.x, depart.y) !== CASE_ROUTE ||
      this.obtenirCase(arrivee.x, arrivee.y) !== CASE_ROUTE
    ) {
      return false;
    }
    if (this.sontRelieesParAutoroute(depart.x, depart.y, arrivee.x, arrivee.y)) {
      return false;
    }
    if (this.stockAutoroutes <= 0) {
      return false;
    }

    const numero = this.trouverProchainNumeroAutoroute();
    this.autoroutes.push({
      id: `autoroute_${numero}`,
      numero,
      depart,
      arrivee,
    });
    this.stockAutoroutes -= 1;
    return true;
  }

  public supprimerAutoroutesSurCase(x: number, y: number): number {
    let compteur = 0;
    for (let i = this.autoroutes.length - 1; i >= 0; i -= 1) {
      const auto = this.autoroutes[i];
      const toucheDepart = auto.depart.x === x && auto.depart.y === y;
      const toucheArrivee = auto.arrivee.x === x && auto.arrivee.y === y;
      if (toucheDepart || toucheArrivee) {
        this.autoroutes.splice(i, 1);
        this.stockAutoroutes += 1;
        compteur += 1;
      }
    }
    return compteur;
  }

  public obtenirAutoroutesDepuis(x: number, y: number): CoordonneesGrille[] {
    const destinations: CoordonneesGrille[] = [];
    for (const auto of this.autoroutes) {
      if (auto.depart.x === x && auto.depart.y === y) {
        destinations.push(auto.arrivee);
      } else if (auto.arrivee.x === x && auto.arrivee.y === y) {
        destinations.push(auto.depart);
      }
    }
    return destinations;
  }

  public sontRelieesParAutoroute(
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): boolean {
    for (const auto of this.autoroutes) {
      const sensDirect =
        auto.depart.x === ax &&
        auto.depart.y === ay &&
        auto.arrivee.x === bx &&
        auto.arrivee.y === by;
      const sensInverse =
        auto.depart.x === bx &&
        auto.depart.y === by &&
        auto.arrivee.x === ax &&
        auto.arrivee.y === ay;
      if (sensDirect || sensInverse) {
        return true;
      }
    }
    return false;
  }

  public obtenirToutesLesAutoroutes(): readonly Autoroute[] {
    return this.autoroutes;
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

  private trouverProchainNumeroAutoroute(): number {
    let numero = 1;
    while (this.autoroutes.some((a) => a.numero === numero)) {
      numero += 1;
    }
    return numero;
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
