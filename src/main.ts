import {
  CONFIG_MODE_BLITZ,
  CONFIG_TEST_ETAPE_1,
  CONFIG_TUTORIEL,
  IdentifiantCarte,
  IdentifiantTheme,
  ModeJeu,
  OffreHebdomadaire,
  OutilEdition,
  PALETTE_NUIT,
  THEMES_VISUELS,
  VITESSE_SIMULATION_NORMALE,
  VITESSE_SIMULATION_RAPIDE,
  VITESSE_SIMULATION_X3,
  VitesseSimulation,
} from './config';
import { DetailsGameOver, GameEngine } from './controllers/GameEngine';
import { InputHandler } from './controllers/InputHandler';
import { ScoreManager } from './models/ScoreManager';
import { AudioManager } from './views/AudioManager';
import { PixiRenderer } from './views/PixiRenderer';
import { UiManager } from './views/UiManager';

async function demarrer(): Promise<void> {
  const conteneur = document.getElementById('zone-jeu');
  if (conteneur === null) {
    throw new Error("Élément #zone-jeu introuvable dans le DOM.");
  }

  const scoreManager = new ScoreManager();
  const audioManager = new AudioManager();
  window.addEventListener(
    'pointerdown',
    () => {
      audioManager.deverrouillerAudio();
    },
    { passive: true },
  );
  window.addEventListener(
    'keydown',
    () => {
      audioManager.deverrouillerAudio();
    },
    { passive: true },
  );

  let rendu: PixiRenderer | null = null;
  let entrees: InputHandler | null = null;
  let ui: UiManager | null = null;
  let aPosePremiereRoute = false;

  const moteur = new GameEngine(
    scoreManager,
    CONFIG_TEST_ETAPE_1.carteParDefaut,
    CONFIG_TEST_ETAPE_1.themeParDefaut,
    {
      surMiseAJourReseau: () => {
        if (rendu !== null) {
          rendu.rafraichirReseau(
            moteur.obtenirMaisons(),
            moteur.obtenirUsines(),
          );
        }
      },
      surChoixHebdomadaire: (offres: readonly OffreHebdomadaire[]) => {
        if (ui !== null) {
          ui.masquerTutorielVisuel();
          ui.afficherModaleLundi(offres);
        }
      },
      surGameOver: (details: DetailsGameOver) => {
        audioManager.jouerGameOver();
        if (ui !== null) {
          ui.masquerTutorielVisuel();
        }
        if (entrees !== null) {
          entrees.definirActifEnPartie(false);
        }
        if (rendu !== null) {
          rendu.demarrerAnimationDefaite(details.usineSatureeDefaite, () => {
            if (ui !== null) {
              ui.afficherModaleGameOver(
                details.joursTenus,
                details.trajetsEffectues,
                details.meilleurScore,
                details.villesDebloquees,
              );
            }
          });
        } else if (ui !== null) {
          ui.afficherModaleGameOver(
            details.joursTenus,
            details.trajetsEffectues,
            details.meilleurScore,
            details.villesDebloquees,
          );
        }
      },
      surChangementFacteurZoomExpansion: (
        facteurZoom: number,
        centreQuartier,
        progressionExpansion,
      ) => {
        if (rendu !== null) {
          rendu.definirFacteurZoomExpansion(
            facteurZoom,
            centreQuartier,
            progressionExpansion,
          );
        }
      },
      surLivraisonUsine: () => {
        audioManager.jouerLivraisonUsine();
      },
      surNouvelleSemaine: () => {
        audioManager.jouerNouvelleSemaine();
      },
      surAlerteSaturationUsine: () => {
        audioManager.jouerAlerteSaturation();
      },
    },
  );

  rendu = new PixiRenderer(
    moteur.obtenirGrille(),
    CONFIG_TEST_ETAPE_1.themeParDefaut,
  );
  await rendu.initialiser(conteneur);

  const modeNuitInitial = scoreManager.obtenirModeNuitActif();
  const modeDaltonienInitial = scoreManager.obtenirModeDaltonienActif();
  rendu.definirModeNuit(modeNuitInitial);
  rendu.definirModeDaltonien(modeDaltonienInitial);

  const appliquerFondSelonEtat = (): void => {
    if (scoreManager.obtenirModeNuitActif()) {
      document.body.style.backgroundColor = PALETTE_NUIT.fondExterieurCss;
      return;
    }
    if (moteur.estEnCoursDePartie()) {
      document.body.style.backgroundColor =
        THEMES_VISUELS[moteur.obtenirThemeId()].fondExterieurCss;
      return;
    }
    document.body.style.backgroundColor = '';
  };

  entrees = new InputHandler(
    moteur.obtenirGrille(),
    rendu,
    moteur.obtenirMaisons(),
    moteur.obtenirUsines(),
    () => {
      if (rendu !== null) {
        rendu.rafraichirReseau(moteur.obtenirMaisons(), moteur.obtenirUsines());
      }
    },
    () => {
      moteur.basculerPause();
    },
    () => {
      moteur.definirVitesseSimulation(VITESSE_SIMULATION_NORMALE);
    },
    () => {
      moteur.definirVitesseSimulation(VITESSE_SIMULATION_RAPIDE);
    },
  );
  entrees.definirCallbackVitesseX3(() => {
    moteur.definirVitesseSimulation(VITESSE_SIMULATION_X3);
  });
  entrees.definirCallbacksActionsReseau({
    surPoseRoute: (indexPasContinu: number) => {
      aPosePremiereRoute = true;
      audioManager.jouerPoseRoute(indexPasContinu);
    },
    surSuppressionRoute: () => {
      audioManager.jouerSuppressionRoute();
    },
    surPoseEquipement: () => {
      audioManager.jouerPoseEquipement();
    },
    surActionGomme: () => {
      if (ui !== null) {
        ui.notifierActionGommeTutoriel();
      }
    },
  });

  const lancerNouvelleSession = (
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
    modeJeu: ModeJeu = CONFIG_MODE_BLITZ.modeParDefaut,
  ): void => {
    aPosePremiereRoute = false;

    moteur.demarrerNouvellePartie(carteId, themeId, modeJeu);
    appliquerFondSelonEtat();

    if (rendu !== null) {
      rendu.annulerAnimationDefaite();
      rendu.changerCarteEtTheme(moteur.obtenirGrille(), themeId);
      rendu.rafraichirReseau(moteur.obtenirMaisons(), moteur.obtenirUsines());
    }

    if (entrees !== null) {
      entrees.definirContextePartie(
        moteur.obtenirGrille(),
        moteur.obtenirMaisons(),
        moteur.obtenirUsines(),
      );
    }

    if (ui !== null) {
      ui.afficherHudJeu();
      ui.demarrerTutorielSiPremierePartie();
    }
  };

  ui = new UiManager(scoreManager, {
    surLancerPartie: (
      carteId: IdentifiantCarte,
      themeId: IdentifiantTheme,
      modeJeu: ModeJeu,
    ) => {
      lancerNouvelleSession(carteId, themeId, modeJeu);
    },
    surRetourMenu: () => {
      moteur.arreterPartie();
      appliquerFondSelonEtat();
      if (rendu !== null) {
        rendu.annulerAnimationDefaite();
      }
      if (entrees !== null) {
        entrees.definirActifEnPartie(false);
      }
      if (ui !== null) {
        ui.afficherMenuPrincipal();
      }
    },
    surRejouer: () => {
      lancerNouvelleSession(
        moteur.obtenirCarteId(),
        moteur.obtenirThemeId(),
        moteur.obtenirModeJeu(),
      );
    },
    surChoixOffreLundi: (indexOffre: number) => {
      moteur.appliquerChoixHebdomadaire(indexOffre);
    },
    surSelectionOutil: (outil: OutilEdition) => {
      if (entrees !== null) {
        entrees.definirOutilActif(outil);
      }
    },
    surBasculeModeEdition: () => {
      if (entrees !== null) {
        entrees.basculerModeEdition();
      }
    },
    surBasculePause: () => {
      moteur.basculerPause();
    },
    surDefinirVitesse: (vitesse: VitesseSimulation) => {
      moteur.definirVitesseSimulation(vitesse);
    },
    surBasculeAudioMuet: () => {
      const estMuet = audioManager.basculerMuet();
      if (ui !== null) {
        ui.mettreAJourEtatAudio(estMuet);
      }
    },
    surBasculeModeNuit: () => {
      const nouveauModeNuit = !scoreManager.obtenirModeNuitActif();
      scoreManager.definirModeNuitActif(nouveauModeNuit);
      appliquerFondSelonEtat();
      if (rendu !== null) {
        rendu.definirModeNuit(nouveauModeNuit);
        if (moteur.estEnCoursDePartie()) {
          rendu.rafraichirReseau(
            moteur.obtenirMaisons(),
            moteur.obtenirUsines(),
          );
        }
      }
      if (ui !== null) {
        ui.mettreAJourEtatModeNuit(nouveauModeNuit);
      }
    },
    surBasculeModeDaltonien: () => {
      const nouveauModeDaltonien = !scoreManager.obtenirModeDaltonienActif();
      scoreManager.definirModeDaltonienActif(nouveauModeDaltonien);
      if (rendu !== null) {
        rendu.definirModeDaltonien(nouveauModeDaltonien);
        if (moteur.estEnCoursDePartie()) {
          rendu.rafraichirReseau(
            moteur.obtenirMaisons(),
            moteur.obtenirUsines(),
          );
        }
      }
      if (ui !== null) {
        ui.mettreAJourEtatModeDaltonien(nouveauModeDaltonien);
      }
    },
    surDebutGlisserRondPoint: (clientX: number, clientY: number) => {
      if (entrees !== null) {
        entrees.demarrerGlisserDeposerRondPoint(clientX, clientY);
      }
    },
    surDebutGlisserFeu: (clientX: number, clientY: number) => {
      if (entrees !== null) {
        entrees.demarrerGlisserDeposerFeu(clientX, clientY);
      }
    },
    surDebutGlisserAutoroute: (clientX: number, clientY: number) => {
      if (entrees !== null) {
        entrees.demarrerGlisserDeposerAutoroute(clientX, clientY);
      }
    },
    surChangementVerrouillageEdition: (verrouille: boolean) => {
      if (entrees !== null) {
        entrees.definirEditionVerrouillee(verrouille);
      }
    },
  });
  ui.mettreAJourEtatAudio(audioManager.estMuet());
  ui.mettreAJourEtatModeNuit(modeNuitInitial);
  ui.mettreAJourEtatModeDaltonien(modeDaltonienInitial);
  appliquerFondSelonEtat();

  if (entrees !== null && ui !== null) {
    const uiRef = ui;
    entrees.definirDetecteurDockOutils((clientX: number, clientY: number) => {
      return uiRef.estPointSurDockOutils(clientX, clientY);
    });
    entrees.definirCallbackInspectionBonus(() => {
      uiRef.basculerInspectionCarteLundi();
    });
    entrees.definirCallbackChangementOutil((outil: OutilEdition) => {
      uiRef.mettreAJourSelectionOutilDock(outil);
    });
  }

  ui.afficherPageAccueil();

  rendu.ajouterBoucle((dtSecondes: number) => {
    moteur.mettreAJour(dtSecondes);

    if (entrees !== null) {
      entrees.definirEditionVerrouilleePause(
        moteur.estEditionPauseVerrouillee(),
      );
    }

    if (rendu !== null) {
      rendu.mettreAJourEntites(
        moteur.obtenirUsines(),
        moteur.obtenirVoitures(),
        moteur.obtenirOndesApparition(),
      );
    }

    if (ui !== null && entrees !== null && moteur.estEnCoursDePartie()) {
      ui.mettreAJourHud(
        moteur.obtenirGrille(),
        moteur.obtenirScoreActuel(),
        moteur.obtenirJourAbrege(),
        moteur.obtenirProgressionJour(),
        entrees.obtenirOutilActif(),
        entrees.estModeEdition(),
        moteur.estEnPause(),
        moteur.obtenirVitesseSimulation(),
        moteur.obtenirTempsEditionPauseRestant(),
        moteur.obtenirDureeMaxEditionPause(),
        moteur.obtenirModeJeu(),
      );

      if (
        rendu !== null &&
        !moteur.estEnGameOver() &&
        !moteur.estChoixHebdomadaireActif()
      ) {
        const maisons = moteur.obtenirMaisons();
        const usines = moteur.obtenirUsines();
        let posMaisonEcran: { x: number; y: number } | null = null;
        let posUsineEcran: { x: number; y: number } | null = null;
        if (maisons.length > 0) {
          posMaisonEcran = rendu.convertirGrilleVersEcran(
            maisons[0].x,
            maisons[0].y,
          );
        }
        if (usines.length > 0) {
          posUsineEcran = rendu.convertirGrilleVersEcran(
            usines[0].x + CONFIG_TUTORIEL.decalageCentreUsineXCases,
            usines[0].y + CONFIG_TUTORIEL.decalageCentreUsineYCases,
          );
        }
        ui.mettreAJourTutorielVisuel(
          dtSecondes,
          posMaisonEcran,
          posUsineEcran,
          aPosePremiereRoute,
          moteur.estPremierBatimentRelie(),
        );
      } else {
        ui.masquerTutorielVisuel();
      }
    }
  });
}

void demarrer();
