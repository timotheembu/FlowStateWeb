import { CONFIG_INFRASTRUCTURES, CONFIG_PATHFINDING } from '../config';
import { CoordonneesGrille, Grille } from './Grid';

interface NoeudAStar {
  readonly x: number;
  readonly y: number;
  readonly cle: string;
  g: number;
  f: number;
}

function cleNoeud(x: number, y: number): string {
  return `${x},${y}`;
}

function heuristiqueOctile(a: CoordonneesGrille, b: CoordonneesGrille): number {
  const dx = Math.abs(a.x - b.x);
  const dy = Math.abs(a.y - b.y);
  const minD = Math.min(dx, dy);
  const maxD = Math.max(dx, dy);
  return (
    minD * CONFIG_PATHFINDING.coutDiagonal +
    (maxD - minD) * CONFIG_PATHFINDING.coutOrthogonal
  );
}

function reconstruireChemin(
  parents: Map<string, CoordonneesGrille>,
  courant: CoordonneesGrille,
): CoordonneesGrille[] {
  const chemin: CoordonneesGrille[] = [courant];
  let cleCourante = cleNoeud(courant.x, courant.y);

  while (parents.has(cleCourante)) {
    const parent = parents.get(cleCourante);
    if (parent === undefined) {
      break;
    }
    chemin.push(parent);
    cleCourante = cleNoeud(parent.x, parent.y);
  }

  chemin.reverse();
  return chemin;
}

export interface ResultatChemin {
  readonly chemin: CoordonneesGrille[];
  readonly cout: number;
}

/**
 * Algorithme A* en 8 directions s'appuyant sur le graphe grille.obtenirVoisinsConnectes()
 * et sur les autoroutes (raccourcis à coût réduit), avec heuristique octile.
 * Ignore les cases en suppression (routes/ponts fantômes), sauf la case de départ
 * afin qu'un véhicule déjà engagé puisse en sortir.
 */
export function trouverCheminAvecCout(
  grille: Grille,
  depart: CoordonneesGrille,
  arrivee: CoordonneesGrille,
): ResultatChemin | null {
  const cleDepart = cleNoeud(depart.x, depart.y);
  const cleArrivee = cleNoeud(arrivee.x, arrivee.y);

  if (cleDepart === cleArrivee) {
    return { chemin: [depart], cout: 0 };
  }

  const ouverts: NoeudAStar[] = [
    {
      x: depart.x,
      y: depart.y,
      cle: cleDepart,
      g: 0,
      f: heuristiqueOctile(depart, arrivee),
    },
  ];

  const fermes = new Set<string>();
  const meilleursG = new Map<string, number>();
  meilleursG.set(cleDepart, 0);

  const parents = new Map<string, CoordonneesGrille>();

  while (ouverts.length > 0) {
    let indiceMeilleur = 0;
    for (let i = 1; i < ouverts.length; i += 1) {
      if (ouverts[i].f < ouverts[indiceMeilleur].f) {
        indiceMeilleur = i;
      }
    }

    const courant = ouverts[indiceMeilleur];
    ouverts.splice(indiceMeilleur, 1);

    if (courant.cle === cleArrivee) {
      return {
        chemin: reconstruireChemin(parents, { x: courant.x, y: courant.y }),
        cout: courant.g,
      };
    }

    if (fermes.has(courant.cle)) {
      continue;
    }
    fermes.add(courant.cle);

    const voisins = grille.obtenirVoisinsConnectes(courant.x, courant.y);
    for (const voisin of voisins) {
      const cleVoisin = cleNoeud(voisin.x, voisin.y);
      if (fermes.has(cleVoisin)) {
        continue;
      }
      if (
        grille.estCaseEnSuppression(voisin.x, voisin.y) &&
        cleVoisin !== cleDepart
      ) {
        continue;
      }

      const estDiagonal = voisin.x !== courant.x && voisin.y !== courant.y;
      let coutDeplacement: number;
      if (estDiagonal) {
        coutDeplacement = CONFIG_PATHFINDING.coutDiagonal;
      } else {
        coutDeplacement = CONFIG_PATHFINDING.coutOrthogonal;
      }

      const nouveauG = courant.g + coutDeplacement;
      const gExistant = meilleursG.get(cleVoisin);

      if (gExistant === undefined || nouveauG < gExistant) {
        parents.set(cleVoisin, { x: courant.x, y: courant.y });
        meilleursG.set(cleVoisin, nouveauG);

        const nouveauF = nouveauG + heuristiqueOctile(voisin, arrivee);
        ouverts.push({
          x: voisin.x,
          y: voisin.y,
          cle: cleVoisin,
          g: nouveauG,
          f: nouveauF,
        });
      }
    }

    const sortiesAutoroutes = grille.obtenirAutoroutesDepuis(courant.x, courant.y);
    for (const sortie of sortiesAutoroutes) {
      const cleSortie = cleNoeud(sortie.x, sortie.y);
      if (fermes.has(cleSortie)) {
        continue;
      }
      if (grille.estCaseEnSuppression(sortie.x, sortie.y)) {
        continue;
      }

      const distanceEuclidienne = Math.hypot(
        sortie.x - courant.x,
        sortie.y - courant.y,
      );
      const coutAutoroute =
        distanceEuclidienne * CONFIG_INFRASTRUCTURES.coutAutorouteAStarParCase;
      const nouveauG = courant.g + coutAutoroute;
      const gExistant = meilleursG.get(cleSortie);

      if (gExistant === undefined || nouveauG < gExistant) {
        parents.set(cleSortie, { x: courant.x, y: courant.y });
        meilleursG.set(cleSortie, nouveauG);

        const nouveauF = nouveauG + heuristiqueOctile(sortie, arrivee);
        ouverts.push({
          x: sortie.x,
          y: sortie.y,
          cle: cleSortie,
          g: nouveauG,
          f: nouveauF,
        });
      }
    }
  }

  return null;
}

export function trouverChemin(
  grille: Grille,
  depart: CoordonneesGrille,
  arrivee: CoordonneesGrille,
): CoordonneesGrille[] | null {
  const resultat = trouverCheminAvecCout(grille, depart, arrivee);
  if (resultat === null) {
    return null;
  }
  return resultat.chemin;
}
