import {
  CARTES_DISPONIBLES,
  CASE_EAU,
  CASE_MONTAGNE,
  CASE_VIDE,
  CONFIG_RENDU,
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

/**
 * Modèle pur de la grille 30x30 (aucun import PixiJS ni DOM).
 * Gère la matrice de terrains et la génération procédurale selon la carte choisie.
 */
export class Grille {
  private readonly largeur: number;
  private readonly hauteur: number;
  private readonly cellules: TypeCase[][];
  private readonly carteId: IdentifiantCarte;

  constructor(carteId: IdentifiantCarte) {
    this.largeur = TAILLE_GRILLE;
    this.hauteur = TAILLE_GRILLE;
    this.carteId = carteId;
    this.cellules = this.creerMatriceVide();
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
