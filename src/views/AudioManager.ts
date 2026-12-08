import { CONFIG_AUDIO, CONFIG_SAUVEGARDE } from '../config';

interface FenetreAvecAudioWebKit extends Window {
  readonly webkitAudioContext?: typeof AudioContext;
}

/**
 * Synthétiseur sonore minimaliste basé uniquement sur la Web Audio API native.
 * Aucun fichier audio externe n'est requis.
 */
export class AudioManager {
  private contexteAudio: AudioContext | null;
  private muet: boolean;
  private dernierInstantLivraisonMs: number;
  private dernierInstantAlerteMs: number;
  private voixLivraisonActives: number;
  private indiceNoteLivraison: number;

  constructor() {
    this.contexteAudio = null;
    this.muet = this.chargerPreferenceMuet();
    this.dernierInstantLivraisonMs = 0;
    this.dernierInstantAlerteMs = 0;
    this.voixLivraisonActives = 0;
    this.indiceNoteLivraison = 0;
  }

  public estMuet(): boolean {
    return this.muet;
  }

  public basculerMuet(): boolean {
    this.muet = !this.muet;
    this.sauvegarderPreferenceMuet();
    if (!this.muet) {
      this.deverrouillerAudio();
    }
    return this.muet;
  }

  public deverrouillerAudio(): void {
    const contexte = this.obtenirOuCreerContexte();
    if (contexte !== null && contexte.state === 'suspended') {
      void contexte.resume().catch(() => {
        // Ignorer si le navigateur bloque la reprise avant geste utilisateur.
      });
    }
  }

  public jouerPoseRoute(indexPasContinu: number): void {
    const contexte = this.obtenirContextePret();
    if (contexte === null) {
      return;
    }

    const gamme = CONFIG_AUDIO.gammePentatoniqueHz;
    const indice =
      Math.max(0, Math.floor(indexPasContinu)) % gamme.length;
    const frequence = gamme[indice];
    const maintenant = contexte.currentTime;

    const filtre = contexte.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.setValueAtTime(
      CONFIG_AUDIO.frequenceFiltreRouteHz,
      maintenant,
    );
    filtre.Q.setValueAtTime(CONFIG_AUDIO.qFiltreRoute, maintenant);

    const gain = contexte.createGain();
    gain.gain.setValueAtTime(CONFIG_AUDIO.gainMinimalEnveloppe, maintenant);
    gain.gain.exponentialRampToValueAtTime(
      CONFIG_AUDIO.gainPoseRoute,
      maintenant + CONFIG_AUDIO.dureeAttaqueSec,
    );
    gain.gain.exponentialRampToValueAtTime(
      CONFIG_AUDIO.gainMinimalEnveloppe,
      maintenant + CONFIG_AUDIO.dureePoseRouteSec,
    );

    const oscillateur = contexte.createOscillator();
    oscillateur.type = 'triangle';
    oscillateur.frequency.setValueAtTime(frequence, maintenant);

    oscillateur.connect(filtre);
    filtre.connect(gain);
    gain.connect(contexte.destination);

    oscillateur.start(maintenant);
    oscillateur.stop(
      maintenant +
        CONFIG_AUDIO.dureePoseRouteSec +
        CONFIG_AUDIO.margeFinOscillateurSec,
    );
  }

  public jouerSuppressionRoute(): void {
    const contexte = this.obtenirContextePret();
    if (contexte === null) {
      return;
    }

    const maintenant = contexte.currentTime;
    const filtre = contexte.createBiquadFilter();
    filtre.type = 'lowpass';
    filtre.frequency.setValueAtTime(
      CONFIG_AUDIO.frequenceFiltreRouteHz,
      maintenant,
    );

    const gain = contexte.createGain();
    gain.gain.setValueAtTime(CONFIG_AUDIO.gainMinimalEnveloppe, maintenant);
    gain.gain.exponentialRampToValueAtTime(
      CONFIG_AUDIO.gainSuppression,
      maintenant + CONFIG_AUDIO.dureeAttaqueSec,
    );
    gain.gain.exponentialRampToValueAtTime(
      CONFIG_AUDIO.gainMinimalEnveloppe,
      maintenant + CONFIG_AUDIO.dureeSuppressionSec,
    );

    const oscillateur = contexte.createOscillator();
    oscillateur.type = 'sine';
    oscillateur.frequency.setValueAtTime(
      CONFIG_AUDIO.frequenceSuppressionDebutHz,
      maintenant,
    );
    oscillateur.frequency.exponentialRampToValueAtTime(
      CONFIG_AUDIO.frequenceSuppressionFinHz,
      maintenant + CONFIG_AUDIO.dureeSuppressionSec,
    );

    oscillateur.connect(filtre);
    filtre.connect(gain);
    gain.connect(contexte.destination);

    oscillateur.start(maintenant);
    oscillateur.stop(
      maintenant +
        CONFIG_AUDIO.dureeSuppressionSec +
        CONFIG_AUDIO.margeFinOscillateurSec,
    );
  }

  public jouerPoseEquipement(): void {
    const contexte = this.obtenirContextePret();
    if (contexte === null) {
      return;
    }

    const maintenant = contexte.currentTime;
    for (let i = 0; i < CONFIG_AUDIO.accordEquipementHz.length; i += 1) {
      const debut = maintenant + i * CONFIG_AUDIO.decalageNoteEquipementSec;
      this.jouerNoteDouce(
        contexte,
        CONFIG_AUDIO.accordEquipementHz[i],
        'sine',
        debut,
        CONFIG_AUDIO.dureeEquipementSec,
        CONFIG_AUDIO.gainEquipement,
      );
    }
  }

  public jouerLivraisonUsine(): void {
    const contexte = this.obtenirContextePret();
    if (contexte === null) {
      return;
    }

    const horodatageMs = performance.now();
    if (
      horodatageMs - this.dernierInstantLivraisonMs <
      CONFIG_AUDIO.intervalleMinLivraisonMs
    ) {
      return;
    }
    if (
      this.voixLivraisonActives >= CONFIG_AUDIO.maxVoixLivraisonSimultanees
    ) {
      return;
    }

    this.dernierInstantLivraisonMs = horodatageMs;
    const notes = CONFIG_AUDIO.frequencesLivraisonHz;
    const frequence = notes[this.indiceNoteLivraison % notes.length];
    this.indiceNoteLivraison += 1;

    this.voixLivraisonActives += 1;
    const oscillateur = this.jouerNoteDouce(
      contexte,
      frequence,
      'sine',
      contexte.currentTime,
      CONFIG_AUDIO.dureeLivraisonSec,
      CONFIG_AUDIO.gainLivraison,
    );
    oscillateur.onended = () => {
      if (this.voixLivraisonActives > 0) {
        this.voixLivraisonActives -= 1;
      }
    };
  }

  public jouerNouvelleSemaine(): void {
    const contexte = this.obtenirContextePret();
    if (contexte === null) {
      return;
    }

    const maintenant = contexte.currentTime;
    for (let i = 0; i < CONFIG_AUDIO.carillonSemaineHz.length; i += 1) {
      const debut = maintenant + i * CONFIG_AUDIO.decalageNoteSemaineSec;
      this.jouerNoteDouce(
        contexte,
        CONFIG_AUDIO.carillonSemaineHz[i],
        'triangle',
        debut,
        CONFIG_AUDIO.dureeNoteSemaineSec,
        CONFIG_AUDIO.gainSemaine,
      );
    }
  }

  public jouerAlerteSaturation(): void {
    const contexte = this.obtenirContextePret();
    if (contexte === null) {
      return;
    }

    const horodatageMs = performance.now();
    if (
      horodatageMs - this.dernierInstantAlerteMs <
      CONFIG_AUDIO.intervalleMinAlerteSaturationMs
    ) {
      return;
    }
    this.dernierInstantAlerteMs = horodatageMs;

    const maintenant = contexte.currentTime;
    this.jouerNoteDouce(
      contexte,
      CONFIG_AUDIO.frequenceAlerteSaturationHz,
      'sine',
      maintenant,
      CONFIG_AUDIO.dureeImpulsionAlerteSec,
      CONFIG_AUDIO.gainAlerteSaturation,
    );
    this.jouerNoteDouce(
      contexte,
      CONFIG_AUDIO.frequenceAlerteSaturationHz,
      'sine',
      maintenant + CONFIG_AUDIO.decalageDoubleImpulsionAlerteSec,
      CONFIG_AUDIO.dureeImpulsionAlerteSec,
      CONFIG_AUDIO.gainAlerteSaturation,
    );
  }

  public jouerGameOver(): void {
    const contexte = this.obtenirContextePret();
    if (contexte === null) {
      return;
    }

    const maintenant = contexte.currentTime;
    for (let i = 0; i < CONFIG_AUDIO.accordGameOverHz.length; i += 1) {
      const debut = maintenant + i * CONFIG_AUDIO.decalageNoteGameOverSec;
      this.jouerNoteDouce(
        contexte,
        CONFIG_AUDIO.accordGameOverHz[i],
        'triangle',
        debut,
        CONFIG_AUDIO.dureeNoteGameOverSec,
        CONFIG_AUDIO.gainGameOver,
      );
    }
  }

  private jouerNoteDouce(
    contexte: AudioContext,
    frequence: number,
    typeOnde: OscillatorType,
    debutSec: number,
    dureeSec: number,
    gainMax: number,
  ): OscillatorNode {
    const gain = contexte.createGain();
    gain.gain.setValueAtTime(CONFIG_AUDIO.gainMinimalEnveloppe, debutSec);
    gain.gain.exponentialRampToValueAtTime(
      gainMax,
      debutSec + CONFIG_AUDIO.dureeAttaqueSec,
    );
    gain.gain.exponentialRampToValueAtTime(
      CONFIG_AUDIO.gainMinimalEnveloppe,
      debutSec + dureeSec,
    );

    const oscillateur = contexte.createOscillator();
    oscillateur.type = typeOnde;
    oscillateur.frequency.setValueAtTime(frequence, debutSec);

    oscillateur.connect(gain);
    gain.connect(contexte.destination);

    oscillateur.start(debutSec);
    oscillateur.stop(
      debutSec + dureeSec + CONFIG_AUDIO.margeFinOscillateurSec,
    );
    return oscillateur;
  }

  private obtenirOuCreerContexte(): AudioContext | null {
    if (this.contexteAudio !== null) {
      return this.contexteAudio;
    }
    if (typeof window === 'undefined') {
      return null;
    }
    const fenetre = window as FenetreAvecAudioWebKit;
    const ConstructeurAudio = window.AudioContext ?? fenetre.webkitAudioContext;
    if (ConstructeurAudio === undefined) {
      return null;
    }
    this.contexteAudio = new ConstructeurAudio();
    return this.contexteAudio;
  }

  private obtenirContextePret(): AudioContext | null {
    if (this.muet) {
      return null;
    }
    const contexte = this.obtenirOuCreerContexte();
    if (contexte === null) {
      return null;
    }
    if (contexte.state === 'suspended') {
      void contexte.resume().catch(() => {
        // Ignorer tant qu'aucun geste utilisateur n'est intervenu.
      });
    }
    return contexte;
  }

  private chargerPreferenceMuet(): boolean {
    try {
      if (typeof localStorage === 'undefined') {
        return false;
      }
      return localStorage.getItem(CONFIG_SAUVEGARDE.cleAudioMuet) === '1';
    } catch {
      return false;
    }
  }

  private sauvegarderPreferenceMuet(): void {
    try {
      if (typeof localStorage === 'undefined') {
        return;
      }
      if (this.muet) {
        localStorage.setItem(CONFIG_SAUVEGARDE.cleAudioMuet, '1');
      } else {
        localStorage.setItem(CONFIG_SAUVEGARDE.cleAudioMuet, '0');
      }
    } catch {
      // Ignorer si le stockage local est indisponible.
    }
  }
}
