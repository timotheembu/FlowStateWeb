import {
  CARTES_DISPONIBLES,
  CONFIG_SAUVEGARDE,
  IdentifiantCarte,
  ModeJeu,
  ORDRE_CARTES_CARROUSEL,
} from '../config';

export interface RecordDetaille {
  readonly trajets: number;
  readonly jours: number;
}

export interface ResultatFinPartie {
  readonly nouveauRecord: boolean;
  readonly villesDebloquees: IdentifiantCarte[];
}

interface EtatSauvegardeScores {
  readonly version: number;
  totalTrajetsCumules: number;
  readonly records: Record<string, RecordDetaille>;
}

const VERSION_SAUVEGARDE_SCORES = 2;

/**
 * Gestionnaire de sauvegarde des records détaillés (trajets et jours),
 * du déblocage progressif des cartes et des préférences d'accessibilité
 * dans localStorage (aucun import PixiJS ni accès direct à document).
 */
export class ScoreManager {
  private etat: EtatSauvegardeScores;

  constructor() {
    this.etat = this.chargerEtatScores();
  }

  private construireCleScore(carteId: IdentifiantCarte, mode: ModeJeu): string {
    if (mode === 'blitz') {
      return `${carteId}_blitz`;
    }
    return carteId;
  }

  public obtenirRecordDetaille(
    carteId: IdentifiantCarte,
    mode: ModeJeu = 'classique',
  ): RecordDetaille {
    const cle = this.construireCleScore(carteId, mode);
    const enregistrement = this.etat.records[cle];
    if (enregistrement === undefined) {
      return { trajets: 0, jours: 0 };
    }
    return enregistrement;
  }

  public obtenirMeilleurScore(
    carteId: IdentifiantCarte,
    mode: ModeJeu = 'classique',
  ): number {
    return this.obtenirRecordDetaille(carteId, mode).trajets;
  }

  public obtenirTotalTrajetsCumules(): number {
    return this.etat.totalTrajetsCumules;
  }

  public obtenirMeilleurScoreGlobal(mode?: ModeJeu): number {
    let meilleur = 0;
    const modes: readonly ModeJeu[] =
      mode !== undefined ? [mode] : ['classique', 'blitz'];

    for (const id of ORDRE_CARTES_CARROUSEL) {
      for (const m of modes) {
        const score = this.obtenirMeilleurScore(id, m);
        if (score > meilleur) {
          meilleur = score;
        }
      }
    }
    return meilleur;
  }

  public obtenirProgressionDeblocage(): number {
    return Math.max(
      this.etat.totalTrajetsCumules,
      this.obtenirMeilleurScoreGlobal(),
    );
  }

  public estCarteDebloquee(carteId: IdentifiantCarte): boolean {
    const seuil = CARTES_DISPONIBLES[carteId].scoreDeblocage;
    if (seuil <= 0) {
      return true;
    }
    return this.obtenirProgressionDeblocage() >= seuil;
  }

  public enregistrerScore(
    carteId: IdentifiantCarte,
    nouveauScore: number,
    mode: ModeJeu = 'classique',
  ): boolean {
    return this.enregistrerFinDePartie(carteId, nouveauScore, 0, mode)
      .nouveauRecord;
  }

  public enregistrerFinDePartie(
    carteId: IdentifiantCarte,
    trajetsEffectues: number,
    joursTenus: number,
    mode: ModeJeu = 'classique',
  ): ResultatFinPartie {
    const dejaDebloquees = new Set<IdentifiantCarte>();
    for (const id of ORDRE_CARTES_CARROUSEL) {
      if (this.estCarteDebloquee(id)) {
        dejaDebloquees.add(id);
      }
    }

    const trajetsPropres = Math.max(0, Math.floor(trajetsEffectues));
    const joursPropres = Math.max(0, Math.floor(joursTenus));
    this.etat.totalTrajetsCumules += trajetsPropres;

    const cle = this.construireCleScore(carteId, mode);
    const actuel = this.obtenirRecordDetaille(carteId, mode);
    let nouveauRecord = false;

    if (trajetsPropres > actuel.trajets) {
      this.etat.records[cle] = {
        trajets: trajetsPropres,
        jours: joursPropres,
      };
      nouveauRecord = true;
    } else if (
      trajetsPropres === actuel.trajets &&
      joursPropres > actuel.jours
    ) {
      this.etat.records[cle] = {
        trajets: actuel.trajets,
        jours: joursPropres,
      };
    }

    this.persisterEtatScores();

    const villesDebloquees: IdentifiantCarte[] = [];
    for (const id of ORDRE_CARTES_CARROUSEL) {
      if (!dejaDebloquees.has(id) && this.estCarteDebloquee(id)) {
        villesDebloquees.push(id);
      }
    }

    return { nouveauRecord, villesDebloquees };
  }

  public obtenirModeNuitActif(): boolean {
    return this.lireBooleenLocal(CONFIG_SAUVEGARDE.cleModeNuit);
  }

  public definirModeNuitActif(actif: boolean): void {
    this.ecrireBooleenLocal(CONFIG_SAUVEGARDE.cleModeNuit, actif);
  }

  public obtenirModeDaltonienActif(): boolean {
    return this.lireBooleenLocal(CONFIG_SAUVEGARDE.cleModeDaltonien);
  }

  public definirModeDaltonienActif(actif: boolean): void {
    this.ecrireBooleenLocal(CONFIG_SAUVEGARDE.cleModeDaltonien, actif);
  }

  private lireBooleenLocal(cle: string): boolean {
    try {
      if (typeof localStorage === 'undefined') {
        return false;
      }
      return localStorage.getItem(cle) === '1';
    } catch {
      return false;
    }
  }

  private ecrireBooleenLocal(cle: string, valeur: boolean): void {
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }
      if (valeur) {
        localStorage.setItem(cle, '1');
      } else {
        localStorage.setItem(cle, '0');
      }
    } catch {
      // Ignorer si le stockage local est indisponible.
    }
  }

  private chargerEtatScores(): EtatSauvegardeScores {
    const defaut: EtatSauvegardeScores = {
      version: VERSION_SAUVEGARDE_SCORES,
      totalTrajetsCumules: 0,
      records: {},
    };
    try {
      if (typeof localStorage === 'undefined') {
        return defaut;
      }
      const brut = localStorage.getItem(CONFIG_SAUVEGARDE.cleLocalStorage);
      if (brut === null) {
        return defaut;
      }
      const parse = JSON.parse(brut) as Record<string, unknown>;
      if (typeof parse !== 'object' || parse === null) {
        return defaut;
      }

      if ('records' in parse && typeof parse.records === 'object' && parse.records !== null) {
        const recordsPropres: Record<string, RecordDetaille> = {};
        const recordsBruts = parse.records as Record<string, unknown>;
        for (const [cle, val] of Object.entries(recordsBruts)) {
          if (typeof val === 'object' && val !== null) {
            const rec = val as Record<string, unknown>;
            const trajets = typeof rec.trajets === 'number' && Number.isFinite(rec.trajets) ? Math.max(0, rec.trajets) : 0;
            const jours = typeof rec.jours === 'number' && Number.isFinite(rec.jours) ? Math.max(0, rec.jours) : 0;
            recordsPropres[cle] = { trajets, jours };
          }
        }
        let total = 0;
        if (
          typeof parse.totalTrajetsCumules === 'number' &&
          Number.isFinite(parse.totalTrajetsCumules)
        ) {
          total = Math.max(0, parse.totalTrajetsCumules);
        }
        return {
          version: VERSION_SAUVEGARDE_SCORES,
          totalTrajetsCumules: total,
          records: recordsPropres,
        };
      }

      const recordsMigres: Record<string, RecordDetaille> = {};
      let sommeMigree = 0;
      for (const [cle, val] of Object.entries(parse)) {
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
          recordsMigres[cle] = { trajets: val, jours: 0 };
          sommeMigree += val;
        }
      }
      return {
        version: VERSION_SAUVEGARDE_SCORES,
        totalTrajetsCumules: sommeMigree,
        records: recordsMigres,
      };
    } catch {
      return defaut;
    }
  }

  private persisterEtatScores(): void {
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }
      localStorage.setItem(
        CONFIG_SAUVEGARDE.cleLocalStorage,
        JSON.stringify(this.etat),
      );
    } catch {
      // Ignorer si le stockage local est indisponible ou saturé.
    }
  }
}
