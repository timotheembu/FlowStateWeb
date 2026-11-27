import { CONFIG_TEST_ETAPE_1, THEMES_VISUELS } from './config';
import { Grille } from './models/Grid';
import { PixiRenderer } from './views/PixiRenderer';

async function demarrer(): Promise<void> {
  const conteneur = document.getElementById('zone-jeu');
  if (conteneur === null) {
    throw new Error("Élément #zone-jeu introuvable dans le DOM.");
  }

  const theme = THEMES_VISUELS[CONFIG_TEST_ETAPE_1.themeParDefaut];
  document.body.style.backgroundColor = theme.fondExterieurCss;

  const grille = new Grille(CONFIG_TEST_ETAPE_1.carteParDefaut);
  const rendu = new PixiRenderer(grille, CONFIG_TEST_ETAPE_1.themeParDefaut);
  await rendu.initialiser(conteneur);
}

void demarrer();
