import { CONFIG_ENTITES, CouleurReseau } from '../config';
import { CoordonneesGrille, Grille } from './Grid';
import { trouverChemin } from './Pathfinding';

export type EtatVoiture =
  | 'A_LA_MAISON'
  | 'ALLER_USINE'
  | 'A_L_USINE'
  | 'RETOUR_MAISON';

/**
 * Représente une Usine générant des demandes périodiques pour une couleur de réseau.
 */
export class Usine {
  public readonly id: string;
  public readonly x: number;
  public readonly y: number;
  public readonly couleur: CouleurReseau;
  public readonly caseSortie: CoordonneesGrille;
  private demandesEnAttente: number;
  private demandesAssignees: number;
  private chronoDemande: number;

  constructor(
    id: string,
    x: number,
    y: number,
    couleur: CouleurReseau,
    caseSortie: CoordonneesGrille,
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.couleur = couleur;
    this.caseSortie = caseSortie;
    this.demandesEnAttente = 0;
    this.demandesAssignees = 0;
    this.chronoDemande =
      CONFIG_ENTITES.intervalleDemandeUsineSec -
      CONFIG_ENTITES.delaiPremiereDemandeSec;
  }

  public obtenirDemandesEnAttente(): number {
    return this.demandesEnAttente;
  }

  public obtenirDemandesAssignees(): number {
    return this.demandesAssignees;
  }

  public mettreAJour(dtSecondes: number): void {
    if (this.demandesEnAttente >= CONFIG_ENTITES.maxDemandesParUsine) {
      return;
    }

    this.chronoDemande += dtSecondes;
    if (this.chronoDemande >= CONFIG_ENTITES.intervalleDemandeUsineSec) {
      this.chronoDemande -= CONFIG_ENTITES.intervalleDemandeUsineSec;
      this.demandesEnAttente += 1;
    }
  }

  public aDemandeNonAssignee(): boolean {
    return this.demandesEnAttente > this.demandesAssignees;
  }

  public assignerDemande(): boolean {
    if (!this.aDemandeNonAssignee()) {
      return false;
    }
    this.demandesAssignees += 1;
    return true;
  }

  public libererDemandeAssignee(): void {
    if (this.demandesAssignees > 0) {
      this.demandesAssignees -= 1;
    }
  }

  public livrerDemande(): void {
    if (this.demandesEnAttente > 0) {
      this.demandesEnAttente -= 1;
    }
    if (this.demandesAssignees > 0) {
      this.demandesAssignees -= 1;
    }
  }
}

/**
 * Représente une Voiture effectuant les trajets aller-retour entre sa Maison et une Usine.
 */
export class Voiture {
  public readonly id: string;
  public readonly couleur: CouleurReseau;
  public readonly maisonOrigine: Maison;
  public x: number;
  public y: number;
  public dirX: number;
  public dirY: number;
  private etat: EtatVoiture;
  private itineraire: CoordonneesGrille[];
  private indexEtape: number;
  private usineCible: Usine | null;
  private chronoArretUsine: number;

  constructor(id: string, couleur: CouleurReseau, maisonOrigine: Maison) {
    this.id = id;
    this.couleur = couleur;
    this.maisonOrigine = maisonOrigine;
    this.x = maisonOrigine.x;
    this.y = maisonOrigine.y;
    this.dirX = 1;
    this.dirY = 0;
    this.etat = 'A_LA_MAISON';
    this.itineraire = [];
    this.indexEtape = 0;
    this.usineCible = null;
    this.chronoArretUsine = 0;
  }

  public obtenirEtat(): EtatVoiture {
    return this.etat;
  }

  public estDisponible(): boolean {
    return this.etat === 'A_LA_MAISON';
  }

  public assignerTrajetVersUsine(
    usine: Usine,
    cheminAller: CoordonneesGrille[],
  ): void {
    this.usineCible = usine;
    this.itineraire = cheminAller;
    if (cheminAller.length > 1) {
      this.indexEtape = 1;
    } else {
      this.indexEtape = 0;
    }
    this.x = this.maisonOrigine.x;
    this.y = this.maisonOrigine.y;
    this.etat = 'ALLER_USINE';
    this.chronoArretUsine = 0;
  }

  public mettreAJour(
    dtSecondes: number,
    toutesLesVoitures: readonly Voiture[],
    grille: Grille,
  ): void {
    if (this.etat === 'A_LA_MAISON') {
      return;
    }

    if (this.etat === 'A_L_USINE') {
      this.chronoArretUsine += dtSecondes;
      if (this.chronoArretUsine >= CONFIG_ENTITES.dureeArretUsineSec) {
        this.demarrerTrajetRetour(grille);
      }
      return;
    }

    if (this.indexEtape >= this.itineraire.length) {
      this.finaliserTrajet();
      return;
    }

    const cible = this.itineraire[this.indexEtape];
    const vx = cible.x - this.x;
    const vy = cible.y - this.y;
    const distance = Math.hypot(vx, vy);

    if (distance <= CONFIG_ENTITES.seuilArriveeEtapeCases) {
      this.x = cible.x;
      this.y = cible.y;
      this.indexEtape += 1;
      if (this.indexEtape >= this.itineraire.length) {
        this.finaliserTrajet();
      }
      return;
    }

    if (distance > CONFIG_ENTITES.seuilDistanceNulle) {
      this.dirX = vx / distance;
      this.dirY = vy / distance;
    }

    const facteurTrafic = this.calculerFacteurTrafic(toutesLesVoitures);
    const deplacement =
      CONFIG_ENTITES.vitesseVoitureCasesParSec * facteurTrafic * dtSecondes;

    if (deplacement >= distance) {
      this.x = cible.x;
      this.y = cible.y;
    } else {
      this.x += this.dirX * deplacement;
      this.y += this.dirY * deplacement;
    }
  }

  private calculerFacteurTrafic(toutesLesVoitures: readonly Voiture[]): number {
    let facteur = 1;

    for (const autre of toutesLesVoitures) {
      if (autre === this) {
        continue;
      }
      const etatAutre = autre.obtenirEtat();
      if (etatAutre !== 'ALLER_USINE' && etatAutre !== 'RETOUR_MAISON') {
        continue;
      }

      const produitScalaire = this.dirX * autre.dirX + this.dirY * autre.dirY;
      if (produitScalaire <= CONFIG_ENTITES.seuilMemeSensProduitScalaire) {
        continue;
      }

      const dx = autre.x - this.x;
      const dy = autre.y - this.y;
      const projectionAvant = dx * this.dirX + dy * this.dirY;
      if (projectionAvant <= 0) {
        continue;
      }

      const ecartLateral = Math.abs(dx * -this.dirY + dy * this.dirX);
      if (ecartLateral > CONFIG_ENTITES.distanceArretTraficCases) {
        continue;
      }

      if (projectionAvant < CONFIG_ENTITES.distanceArretTraficCases) {
        return 0;
      }
      if (projectionAvant < CONFIG_ENTITES.distanceDetectionTraficCases) {
        facteur = Math.min(facteur, CONFIG_ENTITES.facteurRalentissementTrafic);
      }
    }

    return facteur;
  }

  private demarrerTrajetRetour(grille: Grille): void {
    let cheminRetour: CoordonneesGrille[] | null = null;
    if (this.usineCible !== null) {
      cheminRetour = trouverChemin(
        grille,
        { x: this.usineCible.x, y: this.usineCible.y },
        { x: this.maisonOrigine.x, y: this.maisonOrigine.y },
      );
    }

    if (cheminRetour !== null && cheminRetour.length > 0) {
      this.itineraire = cheminRetour;
    } else {
      this.itineraire = [...this.itineraire].reverse();
    }

    if (this.itineraire.length > 1) {
      this.indexEtape = 1;
    } else {
      this.indexEtape = 0;
    }
    this.etat = 'RETOUR_MAISON';
  }

  private finaliserTrajet(): void {
    if (this.etat === 'ALLER_USINE') {
      if (this.usineCible !== null) {
        this.usineCible.livrerDemande();
      }
      this.etat = 'A_L_USINE';
      this.chronoArretUsine = 0;
    } else if (this.etat === 'RETOUR_MAISON') {
      this.etat = 'A_LA_MAISON';
      this.itineraire = [];
      this.usineCible = null;
      this.x = this.maisonOrigine.x;
      this.y = this.maisonOrigine.y;
    }
  }
}

/**
 * Représente une Maison possédant une couleur et une flotte limitée de Voitures.
 */
export class Maison {
  public readonly id: string;
  public readonly x: number;
  public readonly y: number;
  public readonly couleur: CouleurReseau;
  public readonly caseSortie: CoordonneesGrille;
  public readonly voitures: Voiture[];

  constructor(
    id: string,
    x: number,
    y: number,
    couleur: CouleurReseau,
    caseSortie: CoordonneesGrille,
  ) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.couleur = couleur;
    this.caseSortie = caseSortie;
    this.voitures = [];

    for (let i = 0; i < CONFIG_ENTITES.voituresParMaison; i += 1) {
      this.voitures.push(new Voiture(`${id}_v${i + 1}`, couleur, this));
    }
  }

  public obtenirVoitureDisponible(): Voiture | null {
    for (const voiture of this.voitures) {
      if (voiture.estDisponible()) {
        return voiture;
      }
    }
    return null;
  }
}
