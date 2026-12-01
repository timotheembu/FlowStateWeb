import {
  CONFIG_TEST_ETAPE_1,
  IdentifiantCarte,
  IdentifiantTheme,
  OffreHebdomadaire,
  OutilEdition,
  THEMES_VISUELS,
  VITESSE_SIMULATION_NORMALE,
} from './config';
import { DetailsGameOver, GameEngine } from './controllers/GameEngine';
import { InputHandler } from './controllers/InputHandler';
import { ScoreManager } from './models/ScoreManager';
import { PixiRenderer } from './views/PixiRenderer';
import { UiManager } from './views/UiManager';

async function demarrer(): Promise<void> {
  const conteneur = document.getElementById('zone-jeu');
  if (conteneur === null) {
    throw new Error("Élément #zone-jeu introuvable dans le DOM.");
  }

  const scoreManager = new ScoreManager();
  let rendu: PixiRenderer | null = null;
  let entrees: InputHandler | null = null;
  let ui: UiManager | null = null;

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
          ui.afficherModaleLundi(offres);
        }
      },
      surGameOver: (details: DetailsGameOver) => {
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
              );
            }
          });
        } else if (ui !== null) {
          ui.afficherModaleGameOver(
            details.joursTenus,
            details.trajetsEffectues,
            details.meilleurScore,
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
    },
  );

  rendu = new PixiRenderer(
    moteur.obtenirGrille(),
    CONFIG_TEST_ETAPE_1.themeParDefaut,
  );
  await rendu.initialiser(conteneur);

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
      moteur.basculerVitesseRapide();
    },
  );

  const lancerNouvelleSession = (
    carteId: IdentifiantCarte,
    themeId: IdentifiantTheme,
  ): void => {
    const theme = THEMES_VISUELS[themeId];
    document.body.style.backgroundColor = theme.fondExterieurCss;

    moteur.demarrerNouvellePartie(carteId, themeId);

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
    }
  };

  ui = new UiManager(scoreManager, {
    surLancerPartie: (carteId: IdentifiantCarte, themeId: IdentifiantTheme) => {
      lancerNouvelleSession(carteId, themeId);
    },
    surRetourMenu: () => {
      moteur.arreterPartie();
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
      lancerNouvelleSession(moteur.obtenirCarteId(), moteur.obtenirThemeId());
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
    surBasculeVitesseRapide: () => {
      moteur.basculerVitesseRapide();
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
      );
    }
  });
}

void demarrer();
