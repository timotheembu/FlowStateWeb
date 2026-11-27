import {
  CASE_MAISON,
  CASE_USINE,
  CONFIG_DEMO_ETAPE_2,
  CouleurReseau,
  THEMES_VISUELS,
} from './config';
import { InputHandler } from './controllers/InputHandler';
import { Maison, Usine, Voiture } from './models/Entity';
import { CoordonneesGrille, Grille } from './models/Grid';
import { trouverChemin } from './models/Pathfinding';
import { PixiRenderer } from './views/PixiRenderer';

interface ConfigPaireDemo {
  readonly maison: CoordonneesGrille;
  readonly sortieMaison: CoordonneesGrille;
  readonly usine: CoordonneesGrille;
  readonly sortieUsine: CoordonneesGrille;
  readonly route: readonly CoordonneesGrille[];
}

function construirePaireDemo(
  grille: Grille,
  idPrefixe: string,
  couleur: CouleurReseau,
  configPaire: ConfigPaireDemo,
): { maison: Maison; usine: Usine } {
  grille.enregistrerBatiment(
    configPaire.maison.x,
    configPaire.maison.y,
    CASE_MAISON,
    configPaire.sortieMaison.x,
    configPaire.sortieMaison.y,
  );

  grille.enregistrerBatiment(
    configPaire.usine.x,
    configPaire.usine.y,
    CASE_USINE,
    configPaire.sortieUsine.x,
    configPaire.sortieUsine.y,
  );

  for (let i = 0; i < configPaire.route.length - 1; i += 1) {
    const a = configPaire.route[i];
    const b = configPaire.route[i + 1];
    grille.connecterCases(a.x, a.y, b.x, b.y);
  }

  const maison = new Maison(
    `maison_${idPrefixe}`,
    configPaire.maison.x,
    configPaire.maison.y,
    couleur,
    configPaire.sortieMaison,
  );

  const usine = new Usine(
    `usine_${idPrefixe}`,
    configPaire.usine.x,
    configPaire.usine.y,
    couleur,
    configPaire.sortieUsine,
  );

  return { maison, usine };
}

function assignerTrajetsDisponibles(
  grille: Grille,
  maisons: readonly Maison[],
  usines: readonly Usine[],
): void {
  for (const usine of usines) {
    while (usine.aDemandeNonAssignee()) {
      let voitureTrouvee: Voiture | null = null;
      let cheminTrouve: CoordonneesGrille[] | null = null;

      for (const maison of maisons) {
        if (maison.couleur !== usine.couleur) {
          continue;
        }
        const candidate = maison.obtenirVoitureDisponible();
        if (candidate === null) {
          continue;
        }
        const chemin = trouverChemin(
          grille,
          { x: maison.x, y: maison.y },
          { x: usine.x, y: usine.y },
        );
        if (chemin !== null) {
          voitureTrouvee = candidate;
          cheminTrouve = chemin;
          break;
        }
      }

      if (voitureTrouvee === null || cheminTrouve === null) {
        break;
      }

      usine.assignerDemande();
      voitureTrouvee.assignerTrajetVersUsine(usine, cheminTrouve);
    }
  }
}

async function demarrer(): Promise<void> {
  const conteneur = document.getElementById('zone-jeu');
  if (conteneur === null) {
    throw new Error("Élément #zone-jeu introuvable dans le DOM.");
  }

  const theme = THEMES_VISUELS[CONFIG_DEMO_ETAPE_2.themeDemo];
  document.body.style.backgroundColor = theme.fondExterieurCss;

  const grille = new Grille(CONFIG_DEMO_ETAPE_2.carteDemo);

  const paireCyan = construirePaireDemo(
    grille,
    'cyan',
    'cyan',
    CONFIG_DEMO_ETAPE_2.paireCyan,
  );
  const paireCorail = construirePaireDemo(
    grille,
    'corail',
    'corail',
    CONFIG_DEMO_ETAPE_2.paireCorail,
  );

  const maisons: Maison[] = [paireCyan.maison, paireCorail.maison];
  const usines: Usine[] = [paireCyan.usine, paireCorail.usine];
  const toutesLesVoitures: Voiture[] = [
    ...paireCyan.maison.voitures,
    ...paireCorail.maison.voitures,
  ];

  const rendu = new PixiRenderer(grille, CONFIG_DEMO_ETAPE_2.themeDemo);
  await rendu.initialiser(conteneur);
  rendu.rafraichirReseau(maisons, usines);

  new InputHandler(grille, rendu, maisons, usines, () => {
    rendu.rafraichirReseau(maisons, usines);
  });

  rendu.ajouterBoucle((dtSecondes: number) => {
    grille.mettreAJourFeux(dtSecondes);

    for (const usine of usines) {
      usine.mettreAJour(dtSecondes);
    }

    assignerTrajetsDisponibles(grille, maisons, usines);

    for (const voiture of toutesLesVoitures) {
      voiture.mettreAJour(dtSecondes, toutesLesVoitures, grille);
    }

    rendu.mettreAJourEntites(usines, toutesLesVoitures);
  });
}

void demarrer();
