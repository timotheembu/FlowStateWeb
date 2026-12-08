import { CONFIG_SAUVEGARDE, IdentifiantCarte, ModeJeu } from '../config';

type DictionnaireScores = Record<string, number>;

/**
 * Gestionnaire de sauvegarde des meilleurs scores dans localStorage
 * (aucun import PixiJS ni accès direct à document).
 */
export class ScoreManager {
  private scores: DictionnaireScores;

  constructor() {
    this.scores = this.chargerScores();
  }

  private construireCleScore(carteId: IdentifiantCarte, mode: ModeJeu): string {
    if (mode === 'blitz') {
      return `${carteId}_blitz`;
    }
    return carteId;
  }

  public obtenirMeilleurScore(
    carteId: IdentifiantCarte,
    mode: ModeJeu = 'classique',
  ): number {
    const cle = this.construireCleScore(carteId, mode);
    const score = this.scores[cle];
    if (score === undefined) {
      return 0;
    }
    return score;
  }

  public enregistrerScore(
    carteId: IdentifiantCarte,
    nouveauScore: number,
    mode: ModeJeu = 'classique',
  ): boolean {
    const cle = this.construireCleScore(carteId, mode);
    const actuel = this.obtenirMeilleurScore(carteId, mode);
    if (nouveauScore > actuel) {
      this.scores[cle] = nouveauScore;
      this.persisterScores();
      return true;
    }
    return false;
  }

  private chargerScores(): DictionnaireScores {
    try {
      if (typeof localStorage === 'undefined') {
        return {};
      }
      const brut = localStorage.getItem(CONFIG_SAUVEGARDE.cleLocalStorage);
      if (brut === null) {
        return {};
      }
      const parse = JSON.parse(brut) as DictionnaireScores;
      if (typeof parse === 'object' && parse !== null) {
        return parse;
      }
      return {};
    } catch {
      return {};
    }
  }

  private persisterScores(): void {
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }
      localStorage.setItem(
        CONFIG_SAUVEGARDE.cleLocalStorage,
        JSON.stringify(this.scores),
      );
    } catch {
      // Ignorer si le stockage local est indisponible ou saturé.
    }
  }
}
