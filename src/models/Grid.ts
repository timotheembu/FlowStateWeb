import {
  CARTES_DISPONIBLES,
  CASE_EAU,
  CASE_MAISON,
  CASE_MONTAGNE,
  CASE_PARKING,
  CASE_PONT,
  CASE_RESERVEE_USINE,
  CASE_ROUTE,
  CASE_TUNNEL,
  CASE_USINE,
  CASE_VIDE,
  CONFIG_ENTITES,
  CONFIG_INFRASTRUCTURES,
  CONFIG_PROGRESSION,
  CONFIG_RENDU,
  CONFIG_RENDU_INFRASTRUCTURES,
  CONFIG_ROUTES,
  DefinitionCarte,
  HAUTEUR_USINE_CASES,
  IdentifiantCarte,
  LARGEUR_USINE_CASES,
  ParametresArcCanal,
  ParametresBassin,
  ParametresCanalSegment,
  ParametresIle,
  ParametresMassif,
  ParametresPolygoneTerrain,
  ParametresPolyligneEau,
  ParametresRiviereSinus,
  PointTopographique,
  TAILLE_CASE_PX,
  TAILLE_GRILLE,
  TypeBonusHebdomadaire,
  TypeCase,
} from '../config';

export interface CoordonneesGrille {
  readonly x: number;
  readonly y: number;
}

export interface ZoneJouable {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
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

export interface CapteurVehiculeFeu {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly estSurVoieRoutiere: boolean;
}

export interface Autoroute {
  readonly id: string;
  readonly numero: number;
  readonly depart: CoordonneesGrille;
  readonly arrivee: CoordonneesGrille;
}

export interface PointControleBezierAutoroute {
  readonly x: number;
  readonly y: number;
  readonly distanceCases: number;
}

export interface EtatPointBezierAutoroute {
  readonly x: number;
  readonly y: number;
  readonly dirX: number;
  readonly dirY: number;
}

export function calculerPointControleBezierAutoroute(
  depart: CoordonneesGrille,
  arrivee: CoordonneesGrille,
): PointControleBezierAutoroute {
  const distanceCases = Math.hypot(arrivee.x - depart.x, arrivee.y - depart.y);
  const hauteurArcheMaxCases =
    CONFIG_RENDU_INFRASTRUCTURES.hauteurArcheAutoroutePx / TAILLE_CASE_PX;
  const hauteurArcheCases = Math.min(
    hauteurArcheMaxCases,
    distanceCases * CONFIG_RENDU_INFRASTRUCTURES.facteurHauteurArcheDistance,
  );
  const x =
    (depart.x + arrivee.x) *
    CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier;
  const y =
    (depart.y + arrivee.y) *
      CONFIG_RENDU_INFRASTRUCTURES.facteurPointMilieuBezier -
    hauteurArcheCases;
  return { x, y, distanceCases };
}

export function evaluerBezierQuadratiqueAutoroute(
  depart: CoordonneesGrille,
  controle: { readonly x: number; readonly y: number },
  arrivee: CoordonneesGrille,
  t: number,
): EtatPointBezierAutoroute {
  const unMoinsT = 1 - t;
  const mult = CONFIG_RENDU.diviseurDemiCase;
  const x =
    unMoinsT * unMoinsT * depart.x +
    mult * unMoinsT * t * controle.x +
    t * t * arrivee.x;
  const y =
    unMoinsT * unMoinsT * depart.y +
    mult * unMoinsT * t * controle.y +
    t * t * arrivee.y;
  const dx =
    mult * unMoinsT * (controle.x - depart.x) +
    mult * t * (arrivee.x - controle.x);
  const dy =
    mult * unMoinsT * (controle.y - depart.y) +
    mult * t * (arrivee.y - controle.y);
  const norme = Math.hypot(dx, dy);
  let dirX = 1;
  let dirY = 0;
  if (norme > CONFIG_ENTITES.seuilDistanceNulle) {
    dirX = dx / norme;
    dirY = dy / norme;
  }
  return { x, y, dirX, dirY };
}

export type TypeOuvrage = 'PONT' | 'TUNNEL';

export interface OuvrageFranchissement {
  readonly id: string;
  readonly type: TypeOuvrage;
  readonly cases: CoordonneesGrille[];
}

interface OuvrageProvisoire {
  readonly type: TypeOuvrage;
  readonly ancrageTerre: CoordonneesGrille;
  readonly cases: CoordonneesGrille[];
}

export interface InfosSortieBatiment {
  readonly idBatiment: string;
  readonly ancrage: CoordonneesGrille;
  readonly sortie: CoordonneesGrille;
}

export interface AnalyseZoneExpansion {
  readonly besoinPont: boolean;
  readonly besoinTunnel: boolean;
  readonly riveSepareeDisponible: boolean;
}

/**
 * Modèle pur de la grille 30x30 (aucun import PixiJS ni DOM).
 * Gère les terrains, bâtiments multi-cases (3x2 et doubles usines 4x2),
 * connexions explicites, infrastructures spéciales et stocks.
 */
export class Grille {
  private readonly largeur: number;
  private readonly hauteur: number;
  private readonly cellules: TypeCase[][];
  private readonly terrainsOrigine: Map<string, TypeCase>;
  private readonly carteId: IdentifiantCarte;
  private readonly connexions: Map<string, Set<string>>;
  private readonly sortiesBatiments: Map<string, string>;
  private readonly identifiantBatimentParCase: Map<string, string>;
  private readonly cellulesParBatiment: Map<string, CoordonneesGrille[]>;
  private readonly infosSortieParBatiment: Map<string, InfosSortieBatiment>;
  private readonly ponts: Set<string>;
  private readonly tunnels: Set<string>;
  private readonly ouvragesParId: Map<string, OuvrageFranchissement>;
  private readonly idOuvrageParCase: Map<string, string>;
  private readonly casesEnSuppression: Set<string>;
  private readonly ouvragesEnSuppression: Set<string>;
  private compteurOuvrages: number;
  private ouvrageProvisoire: OuvrageProvisoire | null;
  private readonly feuxCirculation: Map<string, FeuCirculation>;
  private readonly rondsPoints: Set<string>;
  private readonly empriseRondsPointsParCase: Map<string, number>;
  private readonly autoroutes: Autoroute[];
  private stockRoutes: number;
  private stockPonts: number;
  private stockTunnels: number;
  private stockFeux: number;
  private stockRondsPoints: number;
  private stockAutoroutes: number;
  private zoneJouable: ZoneJouable;

  constructor(carteId: IdentifiantCarte) {
    this.largeur = TAILLE_GRILLE;
    this.hauteur = TAILLE_GRILLE;
    this.carteId = carteId;
    this.cellules = this.creerMatriceVide();
    this.terrainsOrigine = new Map<string, TypeCase>();
    this.connexions = new Map<string, Set<string>>();
    this.sortiesBatiments = new Map<string, string>();
    this.identifiantBatimentParCase = new Map<string, string>();
    this.cellulesParBatiment = new Map<string, CoordonneesGrille[]>();
    this.infosSortieParBatiment = new Map<string, InfosSortieBatiment>();
    this.ponts = new Set<string>();
    this.tunnels = new Set<string>();
    this.ouvragesParId = new Map<string, OuvrageFranchissement>();
    this.idOuvrageParCase = new Map<string, string>();
    this.casesEnSuppression = new Set<string>();
    this.ouvragesEnSuppression = new Set<string>();
    this.compteurOuvrages = 0;
    this.ouvrageProvisoire = null;
    this.feuxCirculation = new Map<string, FeuCirculation>();
    this.rondsPoints = new Set<string>();
    this.empriseRondsPointsParCase = new Map<string, number>();
    this.autoroutes = [];
    this.stockRoutes = CONFIG_ROUTES.stockInitialRoutes;
    const paramsDepart = CARTES_DISPONIBLES[carteId].parametresDepart;
    this.stockPonts =
      paramsDepart?.stockPontsInitial ??
      CONFIG_INFRASTRUCTURES.stockInitialPonts;
    this.stockTunnels =
      paramsDepart?.stockTunnelsInitial ??
      CONFIG_INFRASTRUCTURES.stockInitialTunnels;
    this.stockFeux = CONFIG_INFRASTRUCTURES.stockInitialFeux;
    this.stockRondsPoints = CONFIG_INFRASTRUCTURES.stockInitialRondsPoints;
    this.stockAutoroutes = CONFIG_INFRASTRUCTURES.stockInitialAutoroutes;
    this.zoneJouable = {
      minX: 0,
      maxX: this.largeur - 1,
      minY: 0,
      maxY: this.hauteur - 1,
    };
    this.genererTerrainPourCarte(carteId);
  }

  public definirZoneJouable(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
  ): void {
    const borneMinX = Math.max(0, Math.min(this.largeur - 1, Math.floor(minX)));
    const borneMaxX = Math.max(
      borneMinX,
      Math.min(this.largeur - 1, Math.ceil(maxX)),
    );
    const borneMinY = Math.max(0, Math.min(this.hauteur - 1, Math.floor(minY)));
    const borneMaxY = Math.max(
      borneMinY,
      Math.min(this.hauteur - 1, Math.ceil(maxY)),
    );
    this.zoneJouable = {
      minX: borneMinX,
      maxX: borneMaxX,
      minY: borneMinY,
      maxY: borneMaxY,
    };
  }

  public obtenirZoneJouable(): ZoneJouable {
    return this.zoneJouable;
  }

  public estDansZoneJouable(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    if (x < this.zoneJouable.minX || x > this.zoneJouable.maxX) {
      return false;
    }
    if (y < this.zoneJouable.minY || y > this.zoneJouable.maxY) {
      return false;
    }
    return true;
  }

  public obtenirTypeTerrainDecor(x: number, y: number): TypeCase {
    if (this.estDansGrille(x, y)) {
      const cle = this.cleCellule(x, y);
      const origine = this.terrainsOrigine.get(cle);
      if (origine === CASE_EAU || origine === CASE_MONTAGNE) {
        return origine;
      }
      const actuel = this.obtenirCase(x, y);
      if (actuel === CASE_EAU || actuel === CASE_MONTAGNE) {
        return actuel;
      }
      return CASE_VIDE;
    }

    const definition: DefinitionCarte = CARTES_DISPONIBLES[this.carteId];
    let resultat: TypeCase = CASE_VIDE;
    if (definition.fondEau === true) {
      resultat = CASE_EAU;
    }

    for (const riviere of definition.rivieres) {
      if (riviere.axe === 'horizontal') {
        const prolongeGauche = riviere.debut <= 0 && x < 0;
        const prolongeDroite = riviere.fin >= this.largeur - 1 && x >= this.largeur;
        if (prolongeGauche || prolongeDroite) {
          const centre =
            riviere.positionBase +
            Math.sin(x * riviere.frequence + riviere.phase) * riviere.amplitude;
          if (Math.abs(y - centre) <= riviere.demiLargeur) {
            resultat = CASE_EAU;
          }
        }
      } else {
        const prolongeHaut = riviere.debut <= 0 && y < 0;
        const prolongeBas = riviere.fin >= this.hauteur - 1 && y >= this.hauteur;
        if (prolongeHaut || prolongeBas) {
          const centre =
            riviere.positionBase +
            Math.sin(y * riviere.frequence + riviere.phase) * riviere.amplitude;
          if (Math.abs(x - centre) <= riviere.demiLargeur) {
            resultat = CASE_EAU;
          }
        }
      }
    }

    if (definition.canaux !== undefined) {
      for (const canal of definition.canaux) {
        if (this.pointEstDansCanalDecor(x, y, canal)) {
          resultat = CASE_EAU;
        }
      }
    }

    if (definition.polylignesEau !== undefined) {
      for (const poly of definition.polylignesEau) {
        if (this.pointDansPolyligneEau(x, y, poly, true)) {
          resultat = CASE_EAU;
        }
      }
    }

    if (definition.arcsCanaux !== undefined) {
      for (const arc of definition.arcsCanaux) {
        if (this.pointDansArcCanal(x, y, arc)) {
          resultat = CASE_EAU;
        }
      }
    }

    for (const bassin of definition.bassins) {
      const dx = (x - bassin.centreX) / bassin.rayonX;
      const dy = (y - bassin.centreY) / bassin.rayonY;
      if (dx * dx + dy * dy <= 1) {
        resultat = CASE_EAU;
      }
    }

    if (definition.polygonesTerrain !== undefined) {
      for (const polygone of definition.polygonesTerrain) {
        if (this.pointDansPolygone(x, y, polygone.sommets)) {
          if (polygone.type === 'EAU') {
            resultat = CASE_EAU;
          } else if (polygone.type === 'TERRE') {
            resultat = CASE_VIDE;
          } else {
            resultat = CASE_MONTAGNE;
          }
        }
      }
    }

    if (definition.iles !== undefined) {
      for (const ile of definition.iles) {
        const dx = (x - ile.centreX) / ile.rayonX;
        const dy = (y - ile.centreY) / ile.rayonY;
        if (dx * dx + dy * dy <= 1) {
          resultat = CASE_VIDE;
        }
      }
    }

    if (resultat !== CASE_EAU) {
      for (const massif of definition.massifs) {
        const dx = (x - massif.centreX) / massif.rayonX;
        const dy = (y - massif.centreY) / massif.rayonY;
        const angle = Math.atan2(dy, dx);
        const modulation =
          1 +
          Math.sin(angle * CONFIG_RENDU.facteurHarmoniqueMassif + massif.phase) *
            massif.facteurOndulation;
        const distanceNormalisee = Math.sqrt(dx * dx + dy * dy);
        if (distanceNormalisee <= modulation) {
          resultat = CASE_MONTAGNE;
        }
      }
    }

    return resultat;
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

  public contientEau(): boolean {
    if (this.ponts.size > 0) {
      return true;
    }
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        if (this.cellules[y][x] === CASE_EAU) {
          return true;
        }
      }
    }
    for (const terrain of this.terrainsOrigine.values()) {
      if (terrain === CASE_EAU) {
        return true;
      }
    }
    return false;
  }

  public contientMontagnes(): boolean {
    if (this.tunnels.size > 0) {
      return true;
    }
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        if (this.cellules[y][x] === CASE_MONTAGNE) {
          return true;
        }
      }
    }
    for (const terrain of this.terrainsOrigine.values()) {
      if (terrain === CASE_MONTAGNE) {
        return true;
      }
    }
    return false;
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

  public estDansEmpriseRondPoint(x: number, y: number): boolean {
    const compteur = this.empriseRondsPointsParCase.get(this.cleCellule(x, y));
    if (compteur !== undefined && compteur > 0) {
      return true;
    }
    return false;
  }

  public zoneEstVide(
    origineX: number,
    origineY: number,
    largeurCases: number,
    hauteurCases: number,
  ): boolean {
    for (let dy = 0; dy < hauteurCases; dy += 1) {
      for (let dx = 0; dx < largeurCases; dx += 1) {
        const cx = origineX + dx;
        const cy = origineY + dy;
        if (!this.estDansZoneJouable(cx, cy)) {
          return false;
        }
        if (this.obtenirCase(cx, cy) !== CASE_VIDE) {
          return false;
        }
        if (this.estDansEmpriseRondPoint(cx, cy)) {
          return false;
        }
      }
    }
    return true;
  }

  public trouverSortiePerimetreRectangle(
    origineX: number,
    origineY: number,
    largeurCases: number,
    hauteurCases: number,
  ): { ancrage: CoordonneesGrille; sortie: CoordonneesGrille } | null {
    const candidats: Array<{
      ancrage: CoordonneesGrille;
      sortie: CoordonneesGrille;
    }> = [];

    const ligneBasInterne = origineY + hauteurCases - 1;
    const ligneBasExterne = origineY + hauteurCases;
    const milieuX = Math.floor(largeurCases / CONFIG_RENDU.diviseurDemiCase);

    for (let offset = 0; offset < largeurCases; offset += 1) {
      const dx = (milieuX + offset) % largeurCases;
      candidats.push({
        ancrage: { x: origineX + dx, y: ligneBasInterne },
        sortie: { x: origineX + dx, y: ligneBasExterne },
      });
    }

    candidats.push({
      ancrage: { x: origineX, y: ligneBasInterne },
      sortie: { x: origineX - 1, y: ligneBasInterne },
    });
    candidats.push({
      ancrage: { x: origineX + largeurCases - 1, y: ligneBasInterne },
      sortie: { x: origineX + largeurCases, y: ligneBasInterne },
    });

    for (const candidat of candidats) {
      if (
        this.estDansZoneJouable(candidat.sortie.x, candidat.sortie.y) &&
        this.obtenirCase(candidat.sortie.x, candidat.sortie.y) === CASE_VIDE &&
        !this.estDansEmpriseRondPoint(candidat.sortie.x, candidat.sortie.y)
      ) {
        return candidat;
      }
    }
    return null;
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
      { x: 1, y: 1 },
      { x: 1, y: -1 },
      { x: -1, y: 1 },
      { x: -1, y: -1 },
    ];
    const candidats: CoordonneesGrille[] = [];
    for (const dir of directions) {
      const sx = x + dir.x;
      const sy = y + dir.y;
      if (
        this.estDansZoneJouable(sx, sy) &&
        this.obtenirCase(sx, sy) === CASE_VIDE &&
        !this.aCroisementDiagonalInvalide(x, y, sx, sy)
      ) {
        candidats.push({ x: sx, y: sy });
      }
    }
    if (candidats.length === 0) {
      return null;
    }
    const indexChoisi = Math.floor(Math.random() * candidats.length);
    return candidats[indexChoisi];
  }

  private melangerTableauEnPlace<T>(elements: T[]): void {
    for (let i = elements.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = elements[i];
      elements[i] = elements[j];
      elements[j] = tmp;
    }
  }

  /**
   * Liste les emplacements vides autour d'un groupe de maisons de référence
   * en donnant la priorité aux cases directement adjacentes ou séparées d'au plus 1 case vide.
   */
  public listerCandidatsQuartierCompacts(
    references: readonly CoordonneesGrille[],
    rayonMin: number,
    rayonMax: number,
    margeBord: number,
  ): CoordonneesGrille[] {
    const prioriteParCle = new Map<string, number>();
    const coordParCle = new Map<string, CoordonneesGrille>();

    for (const ref of references) {
      for (let dy = -rayonMax; dy <= rayonMax; dy += 1) {
        for (let dx = -rayonMax; dx <= rayonMax; dx += 1) {
          if (dx === 0 && dy === 0) {
            continue;
          }
          const distChebyshev = Math.max(Math.abs(dx), Math.abs(dy));
          if (distChebyshev < rayonMin || distChebyshev > rayonMax) {
            continue;
          }

          const x = ref.x + dx;
          const y = ref.y + dy;
          if (
            x < margeBord ||
            x > this.largeur - 1 - margeBord ||
            y < margeBord ||
            y > this.hauteur - 1 - margeBord
          ) {
            continue;
          }
          if (!this.estDansZoneJouable(x, y)) {
            continue;
          }
          if (this.obtenirCase(x, y) !== CASE_VIDE) {
            continue;
          }

          const distManhattan = Math.abs(dx) + Math.abs(dy);
          let priorite = 2;
          if (distManhattan === rayonMin) {
            priorite = 0;
          } else if (distManhattan <= rayonMax) {
            priorite = 1;
          }

          const cle = this.cleCellule(x, y);
          const existante = prioriteParCle.get(cle);
          if (existante === undefined || priorite < existante) {
            prioriteParCle.set(cle, priorite);
            coordParCle.set(cle, { x, y });
          }
        }
      }
    }

    const niveau0: CoordonneesGrille[] = [];
    const niveau1: CoordonneesGrille[] = [];
    const niveau2: CoordonneesGrille[] = [];

    for (const [cle, priorite] of prioriteParCle.entries()) {
      const coord = coordParCle.get(cle);
      if (coord === undefined) {
        continue;
      }
      if (priorite === 0) {
        niveau0.push(coord);
      } else if (priorite === 1) {
        niveau1.push(coord);
      } else {
        niveau2.push(coord);
      }
    }

    this.melangerTableauEnPlace(niveau0);
    this.melangerTableauEnPlace(niveau1);
    this.melangerTableauEnPlace(niveau2);

    return [...niveau0, ...niveau1, ...niveau2];
  }

  public estTraversableParRouteSimple(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    const typeCase = this.obtenirCase(x, y);
    if (typeCase === CASE_VIDE || typeCase === CASE_ROUTE) {
      return true;
    }
    return false;
  }

  /**
   * Vérifie par parcours en largeur (BFS) si deux cases sont reliables
   * uniquement par des routes simples terrestres (sans pont ni tunnel).
   */
  public estAccessibleParRouteSimple(
    caseDepart: CoordonneesGrille,
    caseCible: CoordonneesGrille,
    cellulesExclues?: readonly CoordonneesGrille[],
  ): boolean {
    if (
      !this.estTraversableParRouteSimple(caseDepart.x, caseDepart.y) ||
      !this.estTraversableParRouteSimple(caseCible.x, caseCible.y)
    ) {
      return false;
    }

    const exclus = new Set<string>();
    if (cellulesExclues !== undefined) {
      for (const c of cellulesExclues) {
        exclus.add(this.cleCellule(c.x, c.y));
      }
    }

    const cleDepart = this.cleCellule(caseDepart.x, caseDepart.y);
    const cleCible = this.cleCellule(caseCible.x, caseCible.y);
    if ( exclus.has(cleDepart) || exclus.has(cleCible)) {
      return false;
    }
    if (cleDepart === cleCible) {
      return true;
    }

    const visites = new Set<string>();
    visites.add(cleDepart);
    const file: CoordonneesGrille[] = [caseDepart];

    while (file.length > 0) {
      const courant = file.shift();
      if (courant === undefined) {
        break;
      }

      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (dx === 0 && dy === 0) {
            continue;
          }
          const nx = courant.x + dx;
          const ny = courant.y + dy;
          if (!this.estTraversableParRouteSimple(nx, ny)) {
            continue;
          }
          const cleVoisin = this.cleCellule(nx, ny);
          if (exclus.has(cleVoisin) || visites.has(cleVoisin)) {
            continue;
          }
          if (cleVoisin === cleCible) {
            return true;
          }
          visites.add(cleVoisin);
          file.push({ x: nx, y: ny });
        }
      }
    }

    return false;
  }

  /**
   * Identifie la plus grande composante connexe terrestre (sans eau ni montagne)
   * intersectant la zone centrale de départ.
   */
  public obtenirZoneTerrestrePrincipale(rayonRecherche: number): Set<string> {
    const centre = Math.floor(this.largeur / CONFIG_RENDU.diviseurDemiCase);
    const minCoord = Math.max(0, centre - rayonRecherche);
    const maxCoord = Math.min(this.largeur - 1, centre + rayonRecherche);

    const visitesGlobaux = new Set<string>();
    let meilleureComposante = new Set<string>();

    for (let y = minCoord; y <= maxCoord; y += 1) {
      for (let x = minCoord; x <= maxCoord; x += 1) {
        if (!this.estTraversableParRouteSimple(x, y)) {
          continue;
        }
        const cle = this.cleCellule(x, y);
        if (visitesGlobaux.has(cle)) {
          continue;
        }

        const composante = new Set<string>();
        const file: CoordonneesGrille[] = [{ x, y }];
        visitesGlobaux.add(cle);
        composante.add(cle);

        while (file.length > 0) {
          const courant = file.shift();
          if (courant === undefined) {
            break;
          }
          for (let dy = -1; dy <= 1; dy += 1) {
            for (let dx = -1; dx <= 1; dx += 1) {
              if (dx === 0 && dy === 0) {
                continue;
              }
              const nx = courant.x + dx;
              const ny = courant.y + dy;
              if (!this.estTraversableParRouteSimple(nx, ny)) {
                continue;
              }
              const cleVoisin = this.cleCellule(nx, ny);
              if (visitesGlobaux.has(cleVoisin)) {
                continue;
              }
              visitesGlobaux.add(cleVoisin);
              composante.add(cleVoisin);
              file.push({ x: nx, y: ny });
            }
          }
        }

        if (composante.size > meilleureComposante.size) {
          meilleureComposante = composante;
        }
      }
    }

    return meilleureComposante;
  }

  /**
   * Trouve le meilleur centre de quartier initial sur la zone terrestre principale
   * afin qu'un rayon compact (RAYON_SPAWN_INITIAL) contienne un emplacement d'usine 3x2
   * et plusieurs emplacements de maisons très proches.
   */
  public trouverCentreQuartierInitial(
    zonePrincipale: Set<string>,
    rayonInitial: number,
  ): CoordonneesGrille {
    const centreGrille = Math.floor(
      this.largeur / CONFIG_RENDU.diviseurDemiCase,
    );
    const marge = CONFIG_PROGRESSION.margeBordGrilleSpawn + rayonInitial;
    let meilleurCentre: CoordonneesGrille = {
      x: centreGrille,
      y: centreGrille,
    };
    let meilleurScore = -1;

    for (let cy = marge; cy < this.hauteur - marge; cy += 1) {
      for (let cx = marge; cx < this.largeur - marge; cx += 1) {
        if (!zonePrincipale.has(this.cleCellule(cx, cy))) {
          continue;
        }

        let nbVides = 0;
        let possedePlaceUsine = false;

        for (let y = cy - rayonInitial; y <= cy + rayonInitial; y += 1) {
          for (let x = cx - rayonInitial; x <= cx + rayonInitial; x += 1) {
            if (
              this.estDansGrille(x, y) &&
              this.obtenirCase(x, y) === CASE_VIDE &&
              zonePrincipale.has(this.cleCellule(x, y))
            ) {
              nbVides += 1;
            }
            if (
              !possedePlaceUsine &&
              x + LARGEUR_USINE_CASES - 1 <= cx + rayonInitial &&
              y + HAUTEUR_USINE_CASES - 1 <= cy + rayonInitial &&
              this.zoneEstVide(x, y, LARGEUR_USINE_CASES, HAUTEUR_USINE_CASES)
            ) {
              possedePlaceUsine = true;
            }
          }
        }

        if (!possedePlaceUsine) {
          continue;
        }

        const distanceCentre = Math.hypot(cx - centreGrille, cy - centreGrille);
        const score = nbVides - distanceCentre;
        if (score > meilleurScore) {
          meilleurScore = score;
          meilleurCentre = { x: cx, y: cy };
        }
      }
    }

    return meilleurCentre;
  }

  /**
   * Analyse la couronne située juste au-delà du rayon actuel pour anticiper
   * les besoins en Pont (rivière + rive séparée) ou en Tunnel (massif montagneux).
   */
  public analyserProchaineZoneExpansion(
    centreQuartier: CoordonneesGrille,
    rayonActuel: number,
    caseReferenceTerrestre: CoordonneesGrille | null,
  ): AnalyseZoneExpansion {
    const rayonInterne = Math.floor(rayonActuel);
    const rayonExterne = Math.ceil(
      rayonActuel + CONFIG_PROGRESSION.margeCouronneExpansionCases,
    );

    const minX = Math.max(0, centreQuartier.x - rayonExterne);
    const maxX = Math.min(this.largeur - 1, centreQuartier.x + rayonExterne);
    const minY = Math.max(0, centreQuartier.y - rayonExterne);
    const maxY = Math.min(this.hauteur - 1, centreQuartier.y + rayonExterne);

    let aEau = false;
    let aMontagne = false;
    let riveSepareeDisponible = false;

    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const dx = Math.abs(x - centreQuartier.x);
        const dy = Math.abs(y - centreQuartier.y);
        const distChebyshev = Math.max(dx, dy);

        const typeCase = this.obtenirCase(x, y);
        if (typeCase === CASE_EAU) {
          aEau = true;
        } else if (typeCase === CASE_MONTAGNE && distChebyshev >= rayonInterne) {
          aMontagne = true;
        } else if (
          typeCase === CASE_VIDE &&
          distChebyshev > rayonInterne &&
          caseReferenceTerrestre !== null &&
          !riveSepareeDisponible
        ) {
          if (
            !this.estAccessibleParRouteSimple(caseReferenceTerrestre, { x, y })
          ) {
            riveSepareeDisponible = true;
          }
        }
      }
    }

    return {
      besoinPont: aEau && riveSepareeDisponible,
      besoinTunnel: aMontagne,
      riveSepareeDisponible,
    };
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

  public estCaseUsineOuParking(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    const typeActuel = this.obtenirCase(x, y);
    return typeActuel === CASE_USINE || typeActuel === CASE_PARKING;
  }

  public estCaseRoutiere(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }
    const typeActuel = this.obtenirCase(x, y);
    if (
      typeActuel === CASE_ROUTE ||
      typeActuel === CASE_PONT ||
      typeActuel === CASE_TUNNEL
    ) {
      return true;
    }
    return false;
  }

  public peutPlacerRoute(x: number, y: number): boolean {
    if (!this.estDansZoneJouable(x, y)) {
      return false;
    }
    const typeActuel = this.obtenirCase(x, y);
    if (this.estCaseRoutiere(x, y)) {
      return true;
    }
    if (
      typeActuel === CASE_MAISON ||
      typeActuel === CASE_USINE ||
      typeActuel === CASE_PARKING ||
      typeActuel === CASE_EAU ||
      typeActuel === CASE_MONTAGNE
    ) {
      return false;
    }
    if (this.stockRoutes <= 0) {
      return false;
    }
    if (typeActuel === CASE_VIDE || typeActuel === CASE_RESERVEE_USINE) {
      return true;
    }
    return false;
  }

  public placerRoute(x: number, y: number): boolean {
    if (!this.peutPlacerRoute(x, y)) {
      return false;
    }
    if (this.estCaseRoutiere(x, y)) {
      this.annulerSuppressionFantome(x, y);
      return true;
    }

    const typeActuel = this.obtenirCase(x, y);
    const cle = this.cleCellule(x, y);
    if (typeActuel === CASE_RESERVEE_USINE) {
      this.terrainsOrigine.set(cle, CASE_VIDE);
    } else {
      this.terrainsOrigine.set(cle, typeActuel);
    }
    this.definirCase(x, y, CASE_ROUTE);
    this.stockRoutes -= 1;
    this.annulerSuppressionFantome(x, y);
    return true;
  }

  public aOuvrageProvisoireEnCours(): boolean {
    return this.ouvrageProvisoire !== null;
  }

  public annulerOuvrageProvisoire(): boolean {
    if (this.ouvrageProvisoire === null) {
      return false;
    }

    const prov = this.ouvrageProvisoire;
    let precedent = prov.ancrageTerre;

    for (const c of prov.cases) {
      this.deconnecterCases(precedent.x, precedent.y, c.x, c.y);
      const cle = this.cleCellule(c.x, c.y);
      this.ponts.delete(cle);
      this.tunnels.delete(cle);

      const origine = this.terrainsOrigine.get(cle);
      if (origine !== undefined) {
        this.definirCase(c.x, c.y, origine);
        this.terrainsOrigine.delete(cle);
      } else if (prov.type === 'PONT') {
        this.definirCase(c.x, c.y, CASE_EAU);
      } else {
        this.definirCase(c.x, c.y, CASE_MONTAGNE);
      }

      this.stockRoutes += 1;
      precedent = c;
    }

    this.ouvrageProvisoire = null;
    return true;
  }

  public reculerDansOuvrageProvisoire(
    cibleX: number,
    cibleY: number,
  ): boolean {
    if (this.ouvrageProvisoire === null) {
      return false;
    }
    const prov = this.ouvrageProvisoire;
    if (prov.cases.length === 0) {
      return false;
    }

    const derniereCase = prov.cases[prov.cases.length - 1];
    let avantDerniere = prov.ancrageTerre;
    if (prov.cases.length >= 2) {
      avantDerniere = prov.cases[prov.cases.length - 2];
    }

    if (cibleX !== avantDerniere.x || cibleY !== avantDerniere.y) {
      return false;
    }

    this.deconnecterCases(
      avantDerniere.x,
      avantDerniere.y,
      derniereCase.x,
      derniereCase.y,
    );
    prov.cases.pop();

    const cle = this.cleCellule(derniereCase.x, derniereCase.y);
    this.ponts.delete(cle);
    this.tunnels.delete(cle);

    const origine = this.terrainsOrigine.get(cle);
    if (origine !== undefined) {
      this.definirCase(derniereCase.x, derniereCase.y, origine);
      this.terrainsOrigine.delete(cle);
    } else if (prov.type === 'PONT') {
      this.definirCase(derniereCase.x, derniereCase.y, CASE_EAU);
    } else {
      this.definirCase(derniereCase.x, derniereCase.y, CASE_MONTAGNE);
    }

    this.stockRoutes += 1;

    if (prov.cases.length === 0) {
      this.ouvrageProvisoire = null;
    }
    return true;
  }

  public enregistrerBatiment(
    x: number,
    y: number,
    typeBatiment: typeof CASE_MAISON | typeof CASE_USINE,
    sortieX: number,
    sortieY: number,
    idBatiment?: string,
  ): boolean {
    let id = `bat_${x}_${y}`;
    if (idBatiment !== undefined) {
      id = idBatiment;
    }
    return this.enregistrerBatimentMultiCases(
      id,
      x,
      y,
      1,
      1,
      typeBatiment,
      { x, y },
      { x: sortieX, y: sortieY },
    );
  }

  public enregistrerBatimentMultiCases(
    idBatiment: string,
    origineX: number,
    origineY: number,
    largeurCases: number,
    hauteurCases: number,
    typeBatiment: typeof CASE_MAISON | typeof CASE_USINE,
    ancrage: CoordonneesGrille,
    sortie: CoordonneesGrille,
  ): boolean {
    if (!this.estDansZoneJouable(sortie.x, sortie.y)) {
      return false;
    }
    if (!this.sontAdjacentes(ancrage.x, ancrage.y, sortie.x, sortie.y)) {
      return false;
    }
    if (
      typeBatiment === CASE_MAISON &&
      this.aCroisementDiagonalInvalide(ancrage.x, ancrage.y, sortie.x, sortie.y)
    ) {
      return false;
    }
    if (
      typeBatiment === CASE_USINE &&
      !this.sontOrthogonalementAdjacentes(
        ancrage.x,
        ancrage.y,
        sortie.x,
        sortie.y,
      )
    ) {
      return false;
    }

    const typeCaseSortie = this.obtenirCase(sortie.x, sortie.y);
    if (
      typeCaseSortie === CASE_EAU ||
      typeCaseSortie === CASE_MONTAGNE ||
      typeCaseSortie === CASE_MAISON ||
      typeCaseSortie === CASE_USINE ||
      typeCaseSortie === CASE_PARKING ||
      typeCaseSortie === CASE_PONT ||
      typeCaseSortie === CASE_TUNNEL ||
      typeCaseSortie === CASE_RESERVEE_USINE ||
      this.estDansEmpriseRondPoint(sortie.x, sortie.y)
    ) {
      return false;
    }

    const cellulesOccupes: Array<{
      readonly x: number;
      readonly y: number;
      readonly typeCellule: TypeCase;
    }> = [];
    for (let dy = 0; dy < hauteurCases; dy += 1) {
      for (let dx = 0; dx < largeurCases; dx += 1) {
        const cx = origineX + dx;
        const cy = origineY + dy;
        if (!this.estDansZoneJouable(cx, cy)) {
          return false;
        }
        const t = this.obtenirCase(cx, cy);
        if (t !== CASE_VIDE && t !== CASE_RESERVEE_USINE) {
          return false;
        }
        if (this.estDansEmpriseRondPoint(cx, cy)) {
          return false;
        }
        let typeCellule: TypeCase = typeBatiment;
        if (
          typeBatiment === CASE_USINE &&
          hauteurCases > 1 &&
          dy === hauteurCases - 1
        ) {
          typeCellule = CASE_PARKING;
        }
        cellulesOccupes.push({ x: cx, y: cy, typeCellule });
      }
    }

    const coordsBatiment: CoordonneesGrille[] = [];
    for (const c of cellulesOccupes) {
      this.definirCase(c.x, c.y, c.typeCellule);
      this.identifiantBatimentParCase.set(this.cleCellule(c.x, c.y), idBatiment);
      coordsBatiment.push({ x: c.x, y: c.y });
    }
    this.cellulesParBatiment.set(idBatiment, coordsBatiment);

    const cleSortie = this.cleCellule(sortie.x, sortie.y);
    if (typeCaseSortie === CASE_VIDE) {
      this.terrainsOrigine.set(cleSortie, CASE_VIDE);
      this.definirCase(sortie.x, sortie.y, CASE_ROUTE);
    }

    const cleAncrage = this.cleCellule(ancrage.x, ancrage.y);
    this.sortiesBatiments.set(cleAncrage, cleSortie);
    this.infosSortieParBatiment.set(idBatiment, {
      idBatiment,
      ancrage,
      sortie,
    });

    this.ajouterLienGraphe(cleAncrage, cleSortie);
    this.ajouterLienGraphe(cleSortie, cleAncrage);
    return true;
  }

  public reserverZoneExtensionUsine(
    origineX: number,
    origineY: number,
    largeurCases: number,
    hauteurCases: number,
  ): void {
    for (let dy = 0; dy < hauteurCases; dy += 1) {
      for (let dx = 0; dx < largeurCases; dx += 1) {
        const cx = origineX + dx;
        const cy = origineY + dy;
        if (this.estDansGrille(cx, cy) && this.obtenirCase(cx, cy) === CASE_VIDE) {
          this.definirCase(cx, cy, CASE_RESERVEE_USINE);
        }
      }
    }
  }

  public activerExtensionDoubleUsine(
    idBatimentPrincipal: string,
    origineExtX: number,
    origineExtY: number,
    largeurExt: number,
    hauteurExt: number,
  ): boolean {
    const cellulesExistantes =
      this.cellulesParBatiment.get(idBatimentPrincipal);
    if (cellulesExistantes === undefined) {
      return false;
    }

    for (let dy = 0; dy < hauteurExt; dy += 1) {
      for (let dx = 0; dx < largeurExt; dx += 1) {
        const cx = origineExtX + dx;
        const cy = origineExtY + dy;
        if (!this.estDansGrille(cx, cy)) {
          return false;
        }
        const typeCase = this.obtenirCase(cx, cy);
        if (typeCase !== CASE_VIDE && typeCase !== CASE_RESERVEE_USINE) {
          return false;
        }
        if (this.estDansEmpriseRondPoint(cx, cy)) {
          return false;
        }
      }
    }

    for (let dy = 0; dy < hauteurExt; dy += 1) {
      for (let dx = 0; dx < largeurExt; dx += 1) {
        const cx = origineExtX + dx;
        const cy = origineExtY + dy;
        let typeCellule: TypeCase = CASE_USINE;
        if (hauteurExt > 1 && dy === hauteurExt - 1) {
          typeCellule = CASE_PARKING;
        }
        this.definirCase(cx, cy, typeCellule);
        this.identifiantBatimentParCase.set(
          this.cleCellule(cx, cy),
          idBatimentPrincipal,
        );
        cellulesExistantes.push({ x: cx, y: cy });
      }
    }
    return true;
  }

  public obtenirInfosSortieBatimentParCase(
    x: number,
    y: number,
  ): InfosSortieBatiment | null {
    const idBatiment = this.identifiantBatimentParCase.get(
      this.cleCellule(x, y),
    );
    if (idBatiment === undefined) {
      return null;
    }
    const infos = this.infosSortieParBatiment.get(idBatiment);
    if (infos === undefined) {
      return null;
    }
    return infos;
  }

  public reorienterSortieBatiment(
    batimentX: number,
    batimentY: number,
    nouvelleSortieX: number,
    nouvelleSortieY: number,
  ): boolean {
    if (
      !this.estDansZoneJouable(batimentX, batimentY) ||
      !this.estDansZoneJouable(nouvelleSortieX, nouvelleSortieY)
    ) {
      return false;
    }

    const cleCliquee = this.cleCellule(batimentX, batimentY);
    const idBatiment = this.identifiantBatimentParCase.get(cleCliquee);
    if (idBatiment === undefined) {
      return false;
    }

    const cellulesBatiment = this.cellulesParBatiment.get(idBatiment);
    const infosActuelles = this.infosSortieParBatiment.get(idBatiment);
    if (cellulesBatiment === undefined || infosActuelles === undefined) {
      return false;
    }

    const typeNouvelleSortie = this.obtenirCase(nouvelleSortieX, nouvelleSortieY);
    if (
      (typeNouvelleSortie !== CASE_VIDE &&
        typeNouvelleSortie !== CASE_ROUTE &&
        typeNouvelleSortie !== CASE_RESERVEE_USINE) ||
      this.estDansEmpriseRondPoint(nouvelleSortieX, nouvelleSortieY)
    ) {
      return false;
    }

    const estUsine = cellulesBatiment.some((c) =>
      this.estCaseUsineOuParking(c.x, c.y),
    );

    let nouvelAncrage: CoordonneesGrille | null = null;
    if (estUsine) {
      if (
        this.obtenirCase(batimentX, batimentY) === CASE_PARKING &&
        this.sontOrthogonalementAdjacentes(
          batimentX,
          batimentY,
          nouvelleSortieX,
          nouvelleSortieY,
        )
      ) {
        nouvelAncrage = { x: batimentX, y: batimentY };
      } else {
        for (const c of cellulesBatiment) {
          if (
            this.obtenirCase(c.x, c.y) === CASE_PARKING &&
            this.sontOrthogonalementAdjacentes(
              c.x,
              c.y,
              nouvelleSortieX,
              nouvelleSortieY,
            )
          ) {
            nouvelAncrage = c;
            break;
          }
        }
      }
    } else if (
      this.sontAdjacentes(batimentX, batimentY, nouvelleSortieX, nouvelleSortieY)
    ) {
      nouvelAncrage = { x: batimentX, y: batimentY };
    } else {
      for (const c of cellulesBatiment) {
        if (this.sontAdjacentes(c.x, c.y, nouvelleSortieX, nouvelleSortieY)) {
          nouvelAncrage = c;
          break;
        }
      }
    }

    if (nouvelAncrage === null) {
      return false;
    }

    if (
      this.obtenirCase(nouvelAncrage.x, nouvelAncrage.y) === CASE_MAISON &&
      this.aCroisementDiagonalInvalide(
        nouvelAncrage.x,
        nouvelAncrage.y,
        nouvelleSortieX,
        nouvelleSortieY,
      )
    ) {
      return false;
    }

    const cleNouvelAncrage = this.cleCellule(nouvelAncrage.x, nouvelAncrage.y);
    const cleNouvelleSortie = this.cleCellule(nouvelleSortieX, nouvelleSortieY);
    const cleAncienAncrage = this.cleCellule(
      infosActuelles.ancrage.x,
      infosActuelles.ancrage.y,
    );
    const cleAncienneSortie = this.cleCellule(
      infosActuelles.sortie.x,
      infosActuelles.sortie.y,
    );

    if (
      cleAncienAncrage === cleNouvelAncrage &&
      cleAncienneSortie === cleNouvelleSortie
    ) {
      return true;
    }

    this.deconnecterCases(
      infosActuelles.ancrage.x,
      infosActuelles.ancrage.y,
      infosActuelles.sortie.x,
      infosActuelles.sortie.y,
    );
    this.sortiesBatiments.delete(cleAncienAncrage);

    const voisinsAncienne = this.connexions.get(cleAncienneSortie);
    let nbVoisins = 0;
    if (voisinsAncienne !== undefined) {
      nbVoisins = voisinsAncienne.size;
    }
    if (
      nbVoisins === 0 &&
      !this.estCaseSortieObligatoire(
        infosActuelles.sortie.x,
        infosActuelles.sortie.y,
      )
    ) {
      const origine = this.terrainsOrigine.get(cleAncienneSortie);
      if (origine !== undefined) {
        this.definirCase(
          infosActuelles.sortie.x,
          infosActuelles.sortie.y,
          origine,
        );
        this.terrainsOrigine.delete(cleAncienneSortie);
      } else {
        this.definirCase(
          infosActuelles.sortie.x,
          infosActuelles.sortie.y,
          CASE_VIDE,
        );
      }
    }

    if (
      typeNouvelleSortie === CASE_VIDE ||
      typeNouvelleSortie === CASE_RESERVEE_USINE
    ) {
      this.terrainsOrigine.set(cleNouvelleSortie, CASE_VIDE);
      this.definirCase(nouvelleSortieX, nouvelleSortieY, CASE_ROUTE);
    }

    this.sortiesBatiments.set(cleNouvelAncrage, cleNouvelleSortie);
    this.infosSortieParBatiment.set(idBatiment, {
      idBatiment,
      ancrage: nouvelAncrage,
      sortie: { x: nouvelleSortieX, y: nouvelleSortieY },
    });

    this.ajouterLienGraphe(cleNouvelAncrage, cleNouvelleSortie);
    this.ajouterLienGraphe(cleNouvelleSortie, cleNouvelAncrage);
    return true;
  }

  public connecterCases(ax: number, ay: number, bx: number, by: number): boolean {
    if (!this.estDansZoneJouable(ax, ay) || !this.estDansZoneJouable(bx, by)) {
      return false;
    }
    if (!this.sontAdjacentes(ax, ay, bx, by)) {
      return false;
    }
    if (this.aCroisementDiagonalAvecBatiment(ax, ay, bx, by)) {
      return false;
    }

    const typeA = this.obtenirCase(ax, ay);
    const typeB = this.obtenirCase(bx, by);

    const aEstBatiment =
      typeA === CASE_MAISON || typeA === CASE_USINE || typeA === CASE_PARKING;
    const bEstBatiment =
      typeB === CASE_MAISON || typeB === CASE_USINE || typeB === CASE_PARKING;
    if (aEstBatiment || bEstBatiment) {
      return false;
    }

    if (!this.respecteRegleSortieBatiment(ax, ay, bx, by, typeA)) {
      return false;
    }
    if (!this.respecteRegleSortieBatiment(bx, by, ax, ay, typeB)) {
      return false;
    }

    if (this.ouvrageProvisoire !== null) {
      return this.progresserOuFinaliserOuvrageProvisoire(ax, ay, bx, by);
    }

    if (typeB === CASE_EAU || typeB === CASE_MONTAGNE) {
      return this.demarrerOuvrageProvisoire(ax, ay, bx, by, typeB);
    }

    if (!this.peutPlacerRoute(ax, ay)) {
      return false;
    }
    if (!this.peutPlacerRoute(bx, by)) {
      return false;
    }

    this.placerRoute(ax, ay);
    this.placerRoute(bx, by);

    this.annulerSuppressionFantome(ax, ay);
    this.annulerSuppressionFantome(bx, by);

    const cleA = this.cleCellule(ax, ay);
    const cleB = this.cleCellule(bx, by);

    this.ajouterLienGraphe(cleA, cleB);
    this.ajouterLienGraphe(cleB, cleA);
    return true;
  }

  private demarrerOuvrageProvisoire(
    ax: number,
    ay: number,
    bx: number,
    by: number,
    typeObstacle: typeof CASE_EAU | typeof CASE_MONTAGNE,
  ): boolean {
    const typeA = this.obtenirCase(ax, ay);
    const aEstTerreFerme =
      typeA === CASE_ROUTE || typeA === CASE_VIDE;
    if (!aEstTerreFerme) {
      return false;
    }

    let typeOuvrage: TypeOuvrage = 'PONT';
    if (typeObstacle === CASE_EAU) {
      if (this.stockPonts <= 0) {
        return false;
      }
      typeOuvrage = 'PONT';
    } else {
      if (this.stockTunnels <= 0) {
        return false;
      }
      typeOuvrage = 'TUNNEL';
    }

    let routesRequises = 1;
    if (typeA === CASE_VIDE) {
      routesRequises = 2;
    }
    if (this.stockRoutes < routesRequises) {
      return false;
    }

    if (typeA === CASE_VIDE) {
      this.placerRoute(ax, ay);
    }

    const cleB = this.cleCellule(bx, by);
    this.terrainsOrigine.set(cleB, typeObstacle);
    if (typeOuvrage === 'PONT') {
      this.ponts.add(cleB);
      this.definirCase(bx, by, CASE_PONT);
    } else {
      this.tunnels.add(cleB);
      this.definirCase(bx, by, CASE_TUNNEL);
    }
    this.stockRoutes -= 1;

    const cleA = this.cleCellule(ax, ay);
    this.ajouterLienGraphe(cleA, cleB);
    this.ajouterLienGraphe(cleB, cleA);

    this.ouvrageProvisoire = {
      type: typeOuvrage,
      ancrageTerre: { x: ax, y: ay },
      cases: [{ x: bx, y: by }],
    };
    return true;
  }

  private progresserOuFinaliserOuvrageProvisoire(
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): boolean {
    if (this.ouvrageProvisoire === null) {
      return false;
    }

    const prov = this.ouvrageProvisoire;
    const derniere = prov.cases[prov.cases.length - 1];
    if (derniere.x !== ax || derniere.y !== ay) {
      return false;
    }

    for (const c of prov.cases) {
      if (c.x === bx && c.y === by) {
        return false;
      }
    }

    const typeB = this.obtenirCase(bx, by);
    const estMemeObstacle =
      (prov.type === 'PONT' && typeB === CASE_EAU) ||
      (prov.type === 'TUNNEL' && typeB === CASE_MONTAGNE);

    if (estMemeObstacle) {
      if (this.stockRoutes <= 0) {
        return false;
      }
      const cleB = this.cleCellule(bx, by);
      this.terrainsOrigine.set(cleB, typeB);
      if (prov.type === 'PONT') {
        this.ponts.add(cleB);
        this.definirCase(bx, by, CASE_PONT);
      } else {
        this.tunnels.add(cleB);
        this.definirCase(bx, by, CASE_TUNNEL);
      }
      this.stockRoutes -= 1;

      const cleA = this.cleCellule(ax, ay);
      this.ajouterLienGraphe(cleA, cleB);
      this.ajouterLienGraphe(cleB, cleA);

      prov.cases.push({ x: bx, y: by });
      return true;
    }

    const estTerreFerme = typeB === CASE_VIDE || typeB === CASE_ROUTE;
    if (!estTerreFerme) {
      return false;
    }

    if (typeB === CASE_VIDE) {
      if (this.stockRoutes <= 0) {
        return false;
      }
      this.placerRoute(bx, by);
    }

    const cleA = this.cleCellule(ax, ay);
    const cleB = this.cleCellule(bx, by);
    this.ajouterLienGraphe(cleA, cleB);
    this.ajouterLienGraphe(cleB, cleA);

    this.compteurOuvrages += 1;
    const idOuvrage = `ouvrage_${this.compteurOuvrages}`;
    const casesValidees: CoordonneesGrille[] = [];
    for (const c of prov.cases) {
      casesValidees.push({ x: c.x, y: c.y });
      this.idOuvrageParCase.set(this.cleCellule(c.x, c.y), idOuvrage);
    }

    this.ouvragesParId.set(idOuvrage, {
      id: idOuvrage,
      type: prov.type,
      cases: casesValidees,
    });

    if (prov.type === 'PONT') {
      this.stockPonts -= 1;
    } else {
      this.stockTunnels -= 1;
    }

    this.ouvrageProvisoire = null;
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

  public estCaseEnSuppression(x: number, y: number): boolean {
    return this.casesEnSuppression.has(this.cleCellule(x, y));
  }

  public estAreteEnSuppression(
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): boolean {
    return this.estCaseEnSuppression(ax, ay) || this.estCaseEnSuppression(bx, by);
  }

  public estOuvrageEnSuppression(idOuvrage: string): boolean {
    return this.ouvragesEnSuppression.has(idOuvrage);
  }

  public annulerSuppressionFantome(x: number, y: number): void {
    const cle = this.cleCellule(x, y);
    const idOuvrage = this.idOuvrageParCase.get(cle);
    if (idOuvrage !== undefined && this.ouvragesEnSuppression.has(idOuvrage)) {
      this.ouvragesEnSuppression.delete(idOuvrage);
      const ouvrage = this.ouvragesParId.get(idOuvrage);
      if (ouvrage !== undefined) {
        for (const c of ouvrage.cases) {
          this.casesEnSuppression.delete(this.cleCellule(c.x, c.y));
        }
      }
      return;
    }
    this.casesEnSuppression.delete(cle);
  }

  private estOuvrageOccupe(
    ouvrage: OuvrageFranchissement,
    casesOccupees: ReadonlySet<string>,
  ): boolean {
    for (const c of ouvrage.cases) {
      if (casesOccupees.has(this.cleCellule(c.x, c.y))) {
        return true;
      }
    }
    return false;
  }

  private marquerOuvrageEnSuppression(ouvrage: OuvrageFranchissement): void {
    this.ouvragesEnSuppression.add(ouvrage.id);
    for (const c of ouvrage.cases) {
      this.casesEnSuppression.add(this.cleCellule(c.x, c.y));
    }
  }

  public demanderSuppressionRouteOuInfrastructure(
    x: number,
    y: number,
    casesOccupees: ReadonlySet<string>,
  ): boolean {
    if (!this.estDansGrille(x, y) || !this.estCaseRoutiere(x, y)) {
      return false;
    }

    const cle = this.cleCellule(x, y);
    const idOuvrage = this.idOuvrageParCase.get(cle);
    if (idOuvrage !== undefined) {
      if (this.ouvragesEnSuppression.has(idOuvrage)) {
        return false;
      }
      const ouvrage = this.ouvragesParId.get(idOuvrage);
      if (ouvrage !== undefined && this.estOuvrageOccupe(ouvrage, casesOccupees)) {
        this.marquerOuvrageEnSuppression(ouvrage);
        return true;
      }
      return this.supprimerOuvrageComplet(idOuvrage);
    }

    if (this.estCaseSortieObligatoire(x, y)) {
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

      const voisins = this.obtenirVoisinsConnectes(x, y);
      for (const voisin of voisins) {
        if (this.estSegmentSortieObligatoire(x, y, voisin.x, voisin.y)) {
          continue;
        }
        const cleVoisin = this.cleCellule(voisin.x, voisin.y);
        const voisinEstSortieObligatoire = this.estCaseSortieObligatoire(
          voisin.x,
          voisin.y,
        );
        const segmentOccupe =
          casesOccupees.has(cle) && casesOccupees.has(cleVoisin);

        if (segmentOccupe && !voisinEstSortieObligatoire) {
          if (
            this.demanderSuppressionRouteOuInfrastructure(
              voisin.x,
              voisin.y,
              casesOccupees,
            )
          ) {
            modifie = true;
          }
        } else if (!casesOccupees.has(cleVoisin)) {
          this.deconnecterCases(x, y, voisin.x, voisin.y);
          modifie = true;
        }
      }
      return modifie;
    }

    if (this.casesEnSuppression.has(cle)) {
      return false;
    }

    if (casesOccupees.has(cle)) {
      this.casesEnSuppression.add(cle);
      return true;
    }

    return this.supprimerRouteOuInfrastructure(x, y);
  }

  public finaliserSuppressionsLiberees(
    casesOccupees: ReadonlySet<string>,
  ): boolean {
    let modifie = false;

    for (const idOuvrage of Array.from(this.ouvragesEnSuppression)) {
      const ouvrage = this.ouvragesParId.get(idOuvrage);
      if (ouvrage === undefined) {
        this.ouvragesEnSuppression.delete(idOuvrage);
        continue;
      }
      if (this.estOuvrageOccupe(ouvrage, casesOccupees)) {
        continue;
      }
      this.ouvragesEnSuppression.delete(idOuvrage);
      for (const c of ouvrage.cases) {
        this.casesEnSuppression.delete(this.cleCellule(c.x, c.y));
      }
      if (this.supprimerOuvrageComplet(idOuvrage)) {
        modifie = true;
      }
    }

    for (const cle of Array.from(this.casesEnSuppression)) {
      const idOuvrage = this.idOuvrageParCase.get(cle);
      if (idOuvrage !== undefined && this.ouvragesEnSuppression.has(idOuvrage)) {
        continue;
      }
      if (casesOccupees.has(cle)) {
        continue;
      }
      this.casesEnSuppression.delete(cle);
      const coord = this.decoderCle(cle);
      if (this.supprimerRouteOuInfrastructure(coord.x, coord.y)) {
        modifie = true;
      }
    }

    return modifie;
  }

  public supprimerRouteOuInfrastructure(x: number, y: number): boolean {
    if (!this.estDansGrille(x, y)) {
      return false;
    }

    if (!this.estCaseRoutiere(x, y)) {
      return false;
    }

    const cle = this.cleCellule(x, y);
    const idOuvrage = this.idOuvrageParCase.get(cle);
    if (idOuvrage !== undefined) {
      return this.supprimerOuvrageComplet(idOuvrage);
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

  private supprimerOuvrageComplet(idOuvrage: string): boolean {
    const ouvrage = this.ouvragesParId.get(idOuvrage);
    if (ouvrage === undefined) {
      return false;
    }

    for (const c of ouvrage.cases) {
      this.supprimerFeuCirculation(c.x, c.y);
      this.supprimerRondPoint(c.x, c.y);
      this.supprimerAutoroutesSurCase(c.x, c.y);

      const voisins = this.obtenirVoisinsConnectes(c.x, c.y);
      for (const voisin of voisins) {
        this.deconnecterCases(c.x, c.y, voisin.x, voisin.y);
      }

      const cleCase = this.cleCellule(c.x, c.y);
      this.ponts.delete(cleCase);
      this.tunnels.delete(cleCase);
      this.idOuvrageParCase.delete(cleCase);

      const terrainOrigine = this.terrainsOrigine.get(cleCase);
      if (terrainOrigine !== undefined) {
        this.definirCase(c.x, c.y, terrainOrigine);
        this.terrainsOrigine.delete(cleCase);
      } else if (ouvrage.type === 'PONT') {
        this.definirCase(c.x, c.y, CASE_EAU);
      } else {
        this.definirCase(c.x, c.y, CASE_MONTAGNE);
      }

      this.stockRoutes += 1;
    }

    this.ouvragesParId.delete(idOuvrage);
    if (ouvrage.type === 'PONT') {
      this.stockPonts += 1;
    } else {
      this.stockTunnels += 1;
    }
    return true;
  }

  public peutPlacerFeuCirculation(x: number, y: number): boolean {
    if (!this.estDansZoneJouable(x, y)) {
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
    return true;
  }

  public placerFeuCirculation(x: number, y: number): boolean {
    if (!this.peutPlacerFeuCirculation(x, y)) {
      return false;
    }
    const cle = this.cleCellule(x, y);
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

  public mettreAJourFeux(
    dtSecondes: number,
    capteursVehicules?: readonly CapteurVehiculeFeu[],
  ): void {
    const rayonCapteur = CONFIG_INFRASTRUCTURES.rayonCapteurFeuCases;
    const dureeMinVert = CONFIG_INFRASTRUCTURES.dureeMinVertFeuSec;
    const dureeMaxVert = CONFIG_INFRASTRUCTURES.dureeMaxVertFeuSec;
    const seuilApproche = CONFIG_INFRASTRUCTURES.seuilApprocheCapteurFeu;
    const vehicules = capteursVehicules ?? [];

    for (const feu of this.feuxCirculation.values()) {
      feu.chrono += dtSecondes;

      let presenceHorizontal = false;
      let presenceVertical = false;

      for (const veh of vehicules) {
        if (!veh.estSurVoieRoutiere) {
          continue;
        }
        const vx = feu.x - veh.x;
        const vy = feu.y - veh.y;
        const distance = Math.hypot(vx, vy);
        if (distance > rayonCapteur) {
          continue;
        }
        if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
          const produitApproche = (vx * veh.dirX + vy * veh.dirY) / distance;
          if (produitApproche < seuilApproche) {
            continue;
          }
        }
        if (Math.abs(veh.dirX) >= Math.abs(veh.dirY)) {
          presenceHorizontal = true;
        } else {
          presenceVertical = true;
        }
      }

      let presenceAxeActif = false;
      let presenceAxePerpendiculaire = false;
      if (feu.axeVert === 'HORIZONTAL') {
        presenceAxeActif = presenceHorizontal;
        presenceAxePerpendiculaire = presenceVertical;
      } else {
        presenceAxeActif = presenceVertical;
        presenceAxePerpendiculaire = presenceHorizontal;
      }

      if (!presenceAxeActif && presenceAxePerpendiculaire) {
        if (feu.axeVert === 'HORIZONTAL') {
          feu.axeVert = 'VERTICAL';
        } else {
          feu.axeVert = 'HORIZONTAL';
        }
        feu.chrono = 0;
      } else if (presenceAxeActif && presenceAxePerpendiculaire) {
        if (feu.chrono >= dureeMaxVert) {
          if (feu.axeVert === 'HORIZONTAL') {
            feu.axeVert = 'VERTICAL';
          } else {
            feu.axeVert = 'HORIZONTAL';
          }
          feu.chrono = 0;
        }
      } else if (feu.chrono > dureeMinVert) {
        feu.chrono = dureeMinVert;
      }
    }
  }

  public peutPlacerRondPoint(x: number, y: number): boolean {
    if (!this.estDansZoneJouable(x, y)) {
      return false;
    }
    if (this.stockRondsPoints <= 0) {
      return false;
    }
    const cleCentre = this.cleCellule(x, y);
    if (this.rondsPoints.has(cleCentre) || this.feuxCirculation.has(cleCentre)) {
      return false;
    }

    const typeCentre = this.obtenirCase(x, y);
    if (typeCentre !== CASE_ROUTE && typeCentre !== CASE_VIDE) {
      return false;
    }
    if (typeCentre === CASE_VIDE && this.stockRoutes <= 0) {
      return false;
    }

    const rayon = CONFIG_INFRASTRUCTURES.rayonEmpriseRondPointCases;
    for (let dy = -rayon; dy <= rayon; dy += 1) {
      for (let dx = -rayon; dx <= rayon; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (!this.estDansZoneJouable(nx, ny)) {
          return false;
        }
        const typeVoisin = this.obtenirCase(nx, ny);
        if (
          typeVoisin === CASE_MAISON ||
          typeVoisin === CASE_USINE ||
          typeVoisin === CASE_PARKING ||
          typeVoisin === CASE_RESERVEE_USINE ||
          typeVoisin === CASE_EAU ||
          typeVoisin === CASE_MONTAGNE ||
          typeVoisin === CASE_PONT ||
          typeVoisin === CASE_TUNNEL
        ) {
          return false;
        }
      }
    }

    for (const cleRp of this.rondsPoints) {
      const coordRp = this.decoderCle(cleRp);
      const distChebyshev = Math.max(
        Math.abs(coordRp.x - x),
        Math.abs(coordRp.y - y),
      );
      if (
        distChebyshev <= CONFIG_INFRASTRUCTURES.distanceMinEntreRondsPointsCases
      ) {
        return false;
      }
    }

    return true;
  }

  public placerRondPoint(x: number, y: number): boolean {
    if (!this.peutPlacerRondPoint(x, y)) {
      return false;
    }

    const typeCentre = this.obtenirCase(x, y);
    if (typeCentre === CASE_VIDE) {
      if (!this.placerRoute(x, y)) {
        return false;
      }
    }

    const rayon = CONFIG_INFRASTRUCTURES.rayonEmpriseRondPointCases;
    for (let dy = -rayon; dy <= rayon; dy += 1) {
      for (let dx = -rayon; dx <= rayon; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        const cleEmprise = this.cleCellule(nx, ny);
        const actuel = this.empriseRondsPointsParCase.get(cleEmprise) ?? 0;
        this.empriseRondsPointsParCase.set(cleEmprise, actuel + 1);

        if ((dx !== 0 || dy !== 0) && this.estCaseRoutiere(nx, ny)) {
          const cleCentre = this.cleCellule(x, y);
          const cleVoisin = this.cleCellule(nx, ny);
          this.ajouterLienGraphe(cleCentre, cleVoisin);
          this.ajouterLienGraphe(cleVoisin, cleCentre);
        }
      }
    }

    const cle = this.cleCellule(x, y);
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

    const rayon = CONFIG_INFRASTRUCTURES.rayonEmpriseRondPointCases;
    for (let dy = -rayon; dy <= rayon; dy += 1) {
      for (let dx = -rayon; dx <= rayon; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (!this.estDansGrille(nx, ny)) {
          continue;
        }
        const cleEmprise = this.cleCellule(nx, ny);
        const actuel = this.empriseRondsPointsParCase.get(cleEmprise) ?? 0;
        if (actuel <= 1) {
          this.empriseRondsPointsParCase.delete(cleEmprise);
        } else {
          this.empriseRondsPointsParCase.set(cleEmprise, actuel - 1);
        }
      }
    }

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

  public peutPlacerExtremiteAutoroute(x: number, y: number): boolean {
    if (!this.estDansZoneJouable(x, y)) {
      return false;
    }
    if (this.estCaseUsineOuParking(x, y)) {
      return false;
    }
    return this.obtenirCase(x, y) === CASE_ROUTE;
  }

  public peutPlacerAutoroute(
    depart: CoordonneesGrille,
    arrivee: CoordonneesGrille,
    idAutorouteAIgnorer?: string,
  ): boolean {
    if (depart.x === arrivee.x && depart.y === arrivee.y) {
      return false;
    }
    if (
      !this.peutPlacerExtremiteAutoroute(depart.x, depart.y) ||
      !this.peutPlacerExtremiteAutoroute(arrivee.x, arrivee.y)
    ) {
      return false;
    }
    if (idAutorouteAIgnorer === undefined && this.stockAutoroutes <= 0) {
      return false;
    }
    for (const auto of this.autoroutes) {
      if (idAutorouteAIgnorer !== undefined && auto.id === idAutorouteAIgnorer) {
        continue;
      }
      const sensDirect =
        auto.depart.x === depart.x &&
        auto.depart.y === depart.y &&
        auto.arrivee.x === arrivee.x &&
        auto.arrivee.y === arrivee.y;
      const sensInverse =
        auto.depart.x === arrivee.x &&
        auto.depart.y === arrivee.y &&
        auto.arrivee.x === depart.x &&
        auto.arrivee.y === depart.y;
      if (sensDirect || sensInverse) {
        return false;
      }
    }
    return true;
  }

  public obtenirAutorouteParId(idAutoroute: string): Autoroute | null {
    for (const auto of this.autoroutes) {
      if (auto.id === idAutoroute) {
        return auto;
      }
    }
    return null;
  }

  public placerAutoroute(
    depart: CoordonneesGrille,
    arrivee: CoordonneesGrille,
  ): boolean {
    if (!this.peutPlacerAutoroute(depart, arrivee)) {
      return false;
    }

    const numero = this.trouverProchainNumeroAutoroute();
    this.autoroutes.push({
      id: `autoroute_${numero}`,
      numero,
      depart: { x: depart.x, y: depart.y },
      arrivee: { x: arrivee.x, y: arrivee.y },
    });
    this.stockAutoroutes -= 1;
    return true;
  }

  public deplacerAutoroute(
    idAutoroute: string,
    nouvelleCaseDepart: CoordonneesGrille,
    nouvelleCaseArrivee: CoordonneesGrille,
  ): boolean {
    const index = this.autoroutes.findIndex((auto) => auto.id === idAutoroute);
    if (index === -1) {
      return false;
    }
    if (
      !this.peutPlacerAutoroute(
        nouvelleCaseDepart,
        nouvelleCaseArrivee,
        idAutoroute,
      )
    ) {
      return false;
    }

    const existante = this.autoroutes[index];
    this.autoroutes[index] = {
      id: existante.id,
      numero: existante.numero,
      depart: { x: nouvelleCaseDepart.x, y: nouvelleCaseDepart.y },
      arrivee: { x: nouvelleCaseArrivee.x, y: nouvelleCaseArrivee.y },
    };
    return true;
  }

  public supprimerAutorouteParId(idAutoroute: string): boolean {
    const index = this.autoroutes.findIndex((auto) => auto.id === idAutoroute);
    if (index === -1) {
      return false;
    }
    this.autoroutes.splice(index, 1);
    this.stockAutoroutes += 1;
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

  public contientRouteDansCouronne(
    centreX: number,
    centreY: number,
    rayonMin: number,
    rayonMax: number,
  ): boolean {
    const minX = Math.max(0, Math.floor(centreX - rayonMax));
    const maxX = Math.min(this.largeur - 1, Math.ceil(centreX + rayonMax));
    const minY = Math.max(0, Math.floor(centreY - rayonMax));
    const maxY = Math.min(this.hauteur - 1, Math.ceil(centreY + rayonMax));

    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        const dist = Math.hypot(x - centreX, y - centreY);
        if (dist >= rayonMin && dist <= rayonMax && this.estCaseRoutiere(x, y)) {
          return true;
        }
      }
    }
    return false;
  }

  public segmentPassePresPoint(
    depart: CoordonneesGrille,
    arrivee: CoordonneesGrille,
    point: CoordonneesGrille,
    distanceMax: number,
  ): boolean {
    const dx = arrivee.x - depart.x;
    const dy = arrivee.y - depart.y;
    const longueurCarre = dx * dx + dy * dy;

    let t = 0;
    if (longueurCarre > CONFIG_ENTITES.seuilDistanceNulle) {
      const proj = ((point.x - depart.x) * dx + (point.y - depart.y) * dy) / longueurCarre;
      t = Math.max(0, Math.min(1, proj));
    }

    const projX = depart.x + t * dx;
    const projY = depart.y + t * dy;
    return Math.hypot(point.x - projX, point.y - projY) <= distanceMax;
  }

  public estIntersection(x: number, y: number): boolean {
    if (!this.estCaseRoutiere(x, y)) {
      return false;
    }
    const voisins = this.connexions.get(this.cleCellule(x, y));
    if (voisins === undefined) {
      return false;
    }
    return voisins.size >= CONFIG_ROUTES.seuilDegreCarrefour;
  }

  public estIntersectionNonRegulee(x: number, y: number): boolean {
    if (!this.estIntersection(x, y)) {
      return false;
    }
    if (this.obtenirFeuCirculation(x, y) !== null) {
      return false;
    }
    if (this.estRondPoint(x, y)) {
      return false;
    }
    return true;
  }

  public estNoeudCarrefourOuRondPoint(x: number, y: number): boolean {
    return this.estIntersection(x, y) || this.estRondPoint(x, y);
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
    if (
      typeCellule !== CASE_MAISON &&
      typeCellule !== CASE_USINE &&
      typeCellule !== CASE_PARKING
    ) {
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

  private aCroisementDiagonalInvalide(
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    if (Math.abs(dx) !== 1 || Math.abs(dy) !== 1) {
      return false;
    }
    const diag1X = ax + dx;
    const diag1Y = ay;
    const diag2X = ax;
    const diag2Y = ay + dy;
    if (
      !this.estDansGrille(diag1X, diag1Y) ||
      !this.estDansGrille(diag2X, diag2Y)
    ) {
      return false;
    }
    return this.sontConnectees(diag1X, diag1Y, diag2X, diag2Y);
  }

  private aCroisementDiagonalAvecBatiment(
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    if (Math.abs(dx) !== 1 || Math.abs(dy) !== 1) {
      return false;
    }

    const typeDiag1 = this.obtenirCase(ax + dx, ay);
    const typeDiag2 = this.obtenirCase(ax, ay + dy);
    if (
      typeDiag1 === CASE_USINE ||
      typeDiag1 === CASE_PARKING ||
      typeDiag2 === CASE_USINE ||
      typeDiag2 === CASE_PARKING
    ) {
      return true;
    }

    if (!this.aCroisementDiagonalInvalide(ax, ay, bx, by)) {
      return false;
    }
    if (typeDiag1 === CASE_MAISON || typeDiag2 === CASE_MAISON) {
      return true;
    }
    return false;
  }

  private sontOrthogonalementAdjacentes(
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): boolean {
    return Math.abs(ax - bx) + Math.abs(ay - by) === 1;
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

  private distancePointSegment(
    px: number,
    py: number,
    ax: number,
    ay: number,
    bx: number,
    by: number,
  ): number {
    const abx = bx - ax;
    const aby = by - ay;
    const longueurCarree = abx * abx + aby * aby;
    if (longueurCarree === 0) {
      return Math.hypot(px - ax, py - ay);
    }
    const t = Math.max(
      0,
      Math.min(1, ((px - ax) * abx + (py - ay) * aby) / longueurCarree),
    );
    const projX = ax + t * abx;
    const projY = ay + t * aby;
    return Math.hypot(px - projX, py - projY);
  }

  private pointEstDansCanalDecor(
    x: number,
    y: number,
    canal: ParametresCanalSegment,
  ): boolean {
    const toucheBas = canal.y2 >= this.hauteur - 1 && y >= this.hauteur;
    const toucheHaut = canal.y1 <= 0 && y < 0;
    const toucheDroite = canal.x2 >= this.largeur - 1 && x >= this.largeur;
    const toucheGauche = canal.x1 <= 0 && x < 0;
    if (!toucheBas && !toucheHaut && !toucheDroite && !toucheGauche) {
      return false;
    }
    const dx = canal.x2 - canal.x1;
    const dy = canal.y2 - canal.y1;
    const norme = Math.hypot(dx, dy);
    if (norme === 0) {
      return false;
    }
    const t = ((x - canal.x1) * dx + (y - canal.y1) * dy) / (norme * norme);
    if (t < 0) {
      return false;
    }
    const projX = canal.x1 + t * dx;
    const projY = canal.y1 + t * dy;
    return Math.hypot(x - projX, y - projY) <= canal.demiLargeur;
  }

  private genererTerrainPourCarte(carteId: IdentifiantCarte): void {
    const definition: DefinitionCarte = CARTES_DISPONIBLES[carteId];

    if (definition.fondEau === true) {
      for (let y = 0; y < this.hauteur; y += 1) {
        for (let x = 0; x < this.largeur; x += 1) {
          this.definirCase(x, y, CASE_EAU);
        }
      }
    }

    for (const riviere of definition.rivieres) {
      this.tracerRiviereSinus(riviere);
    }

    if (definition.canaux !== undefined) {
      for (const canal of definition.canaux) {
        this.tracerCanalSegment(canal);
      }
    }

    if (definition.polylignesEau !== undefined) {
      for (const poly of definition.polylignesEau) {
        this.tracerPolyligneEau(poly);
      }
    }

    if (definition.arcsCanaux !== undefined) {
      for (const arc of definition.arcsCanaux) {
        this.tracerArcCanal(arc);
      }
    }

    for (const bassin of definition.bassins) {
      this.tracerBassin(bassin);
    }

    if (definition.polygonesTerrain !== undefined) {
      for (const polygone of definition.polygonesTerrain) {
        this.tracerPolygoneTerrain(polygone);
      }
    }

    if (definition.iles !== undefined) {
      for (const ile of definition.iles) {
        this.tracerIle(ile);
      }
    }

    for (const massif of definition.massifs) {
      this.tracerMassif(massif);
    }
  }

  private estSurBordGrille(pt: PointTopographique): boolean {
    return (
      pt.x <= 0 ||
      pt.x >= this.largeur - 1 ||
      pt.y <= 0 ||
      pt.y >= this.hauteur - 1
    );
  }

  private distancePointRayonProlonge(
    px: number,
    py: number,
    origine: PointTopographique,
    precedent: PointTopographique,
  ): number {
    const dx = origine.x - precedent.x;
    const dy = origine.y - precedent.y;
    const normeCarree = dx * dx + dy * dy;
    if (normeCarree === 0) {
      return Number.POSITIVE_INFINITY;
    }
    const t = ((px - origine.x) * dx + (py - origine.y) * dy) / normeCarree;
    if (t < 0) {
      return Number.POSITIVE_INFINITY;
    }
    return Math.hypot(px - (origine.x + t * dx), py - (origine.y + t * dy));
  }

  private pointDansPolyligneEau(
    x: number,
    y: number,
    poly: ParametresPolyligneEau,
    inclureProlongement: boolean,
  ): boolean {
    const pts = poly.points;
    for (let i = 0; i < pts.length - 1; i += 1) {
      const dist = this.distancePointSegment(
        x,
        y,
        pts[i].x,
        pts[i].y,
        pts[i + 1].x,
        pts[i + 1].y,
      );
      if (dist <= poly.demiLargeur) {
        return true;
      }
    }

    if (inclureProlongement && poly.prolongerBords === true && pts.length >= 2) {
      const premier = pts[0];
      if (this.estSurBordGrille(premier)) {
        if (
          this.distancePointRayonProlonge(x, y, premier, pts[1]) <=
          poly.demiLargeur
        ) {
          return true;
        }
      }
      const dernier = pts[pts.length - 1];
      if (this.estSurBordGrille(dernier)) {
        if (
          this.distancePointRayonProlonge(
            x,
            y,
            dernier,
            pts[pts.length - 2],
          ) <= poly.demiLargeur
        ) {
          return true;
        }
      }
    }

    return false;
  }

  private tracerPolyligneEau(poly: ParametresPolyligneEau): void {
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        if (this.pointDansPolyligneEau(x, y, poly, false)) {
          this.definirCase(x, y, CASE_EAU);
        }
      }
    }
  }

  private pointDansArcCanal(
    x: number,
    y: number,
    arc: ParametresArcCanal,
  ): boolean {
    const dx = x - arc.centreX;
    const dy = y - arc.centreY;
    const dist = Math.hypot(dx, dy);
    if (Math.abs(dist - arc.rayon) > arc.demiLargeur) {
      return false;
    }
    let angle = Math.atan2(dy, dx);
    if (angle < 0) {
      angle += Math.PI * 2;
    }
    return angle >= arc.angleDebutRad && angle <= arc.angleFinRad;
  }

  private tracerArcCanal(arc: ParametresArcCanal): void {
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        if (this.pointDansArcCanal(x, y, arc)) {
          this.definirCase(x, y, CASE_EAU);
        }
      }
    }
  }

  private pointDansPolygone(
    x: number,
    y: number,
    sommets: readonly PointTopographique[],
  ): boolean {
    let dedans = false;
    for (let i = 0, j = sommets.length - 1; i < sommets.length; j = i, i += 1) {
      const xi = sommets[i].x;
      const yi = sommets[i].y;
      const xj = sommets[j].x;
      const yj = sommets[j].y;

      const intersecte =
        yi > y !== yj > y &&
        x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
      if (intersecte) {
        dedans = !dedans;
      }
    }
    return dedans;
  }

  private tracerPolygoneTerrain(polygone: ParametresPolygoneTerrain): void {
    let typeCible: TypeCase = CASE_VIDE;
    if (polygone.type === 'EAU') {
      typeCible = CASE_EAU;
    } else if (polygone.type === 'MONTAGNE') {
      typeCible = CASE_MONTAGNE;
    }

    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        if (this.pointDansPolygone(x, y, polygone.sommets)) {
          this.definirCase(x, y, typeCible);
        }
      }
    }
  }

  private tracerCanalSegment(canal: ParametresCanalSegment): void {
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        const dist = this.distancePointSegment(
          x,
          y,
          canal.x1,
          canal.y1,
          canal.x2,
          canal.y2,
        );
        if (dist <= canal.demiLargeur) {
          this.definirCase(x, y, CASE_EAU);
        }
      }
    }
  }

  private tracerIle(ile: ParametresIle): void {
    for (let y = 0; y < this.hauteur; y += 1) {
      for (let x = 0; x < this.largeur; x += 1) {
        const dx = (x - ile.centreX) / ile.rayonX;
        const dy = (y - ile.centreY) / ile.rayonY;
        if (dx * dx + dy * dy <= 1) {
          this.definirCase(x, y, CASE_VIDE);
        }
      }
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
