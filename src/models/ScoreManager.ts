import { CONFIG_SAUVEGARDE, IdentifiantCarte } from '../config';

type DictionnaireScores = Partial<Record<IdentifiantCarte, number>>;

/**
 * Gestionnaire de sauvegarde des meilleurs scores dans localStorage
 * (aucun import PixiJS ni accès direct à document).
 */
export class ScoreManager {
  private scores: DictionnaireScores;

  constructor() {
    this.scores = this.chargerScores();
  }

  public obtenirMeilleurScore(carteId: IdentifiantCarte): number {
    const score = this.scores[carteId];
    if (score === undefined) {
      return 0;
    }
    return score;
  }

  public enregistrerScore(carteId: IdentifiantCarte, nouveauScore: number): boolean {
    const actuel = this.obtenirMeilleurScore(carteId);
    if (nouveauScore > actuel) {
      this.scores[carteId] = nouveauScore;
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
