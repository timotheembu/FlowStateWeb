/**
 * Centralisation de toutes les constantes, thèmes pastel et définitions de cartes.
 * Aucun "magic number" ne doit apparaître en dehors de ce fichier.
 */

export const TAILLE_GRILLE = 30;
export const TAILLE_CASE_PX = 40;

export const CASE_VIDE = 0;
export const CASE_EAU = 1;
export const CASE_MONTAGNE = 2;
export const CASE_ROUTE = 3;
export const CASE_MAISON = 4;
export const CASE_USINE = 5;
export const CASE_RESERVEE_USINE = 6;
export const CASE_PONT = 7;
export const CASE_TUNNEL = 8;
export const CASE_PARKING = 9;

export type TypeCase =
  | typeof CASE_VIDE
  | typeof CASE_EAU
  | typeof CASE_MONTAGNE
  | typeof CASE_ROUTE
  | typeof CASE_MAISON
  | typeof CASE_USINE
  | typeof CASE_RESERVEE_USINE
  | typeof CASE_PONT
  | typeof CASE_TUNNEL
  | typeof CASE_PARKING;

export const COULEUR_FOND_PRINCIPAL = 0xfaf8f5;
export const COULEUR_EAU_LAVANDE = 0xa3a8e8;
export const COULEUR_BORDURE_EAU_LAVANDE = 0x8a90d6;
export const COULEUR_ASPHALTE_ARDOISE = 0x2b2e36;
export const COULEUR_POINTILLES_BLANCS = 0xffffff;
export const COULEUR_CONTOUR_VECTORIEL = 0x1e222b;
export const COULEUR_BORDURE_CLAIRE_ROUTE = 0x8d95a5;

export type CouleurReseau =
  | 'magenta'
  | 'turquoise'
  | 'orange'
  | 'violet'
  | 'vert_lime';

export interface DefinitionCouleurReseau {
  readonly principal: number;
  readonly fonce: number;
  readonly clair: number;
  readonly nom: string;
}

export const COULEURS_RESEAU: Record<CouleurReseau, DefinitionCouleurReseau> = {
  magenta: {
    principal: 0xff1493,
    fonce: 0xc90d72,
    clair: 0xff5cb5,
    nom: 'Magenta Vif',
  },
  turquoise: {
    principal: 0x00f0ff,
    fonce: 0x00b8c4,
    clair: 0x75f8ff,
    nom: 'Turquoise Électrique',
  },
  orange: {
    principal: 0xff6b00,
    fonce: 0xcc5500,
    clair: 0xff9447,
    nom: 'Orange Mandarine',
  },
  violet: {
    principal: 0x7b2cbf,
    fonce: 0x5a1e91,
    clair: 0x9f59e0,
    nom: 'Violet Profond',
  },
  vert_lime: {
    principal: 0x39ff14,
    fonce: 0x27c40a,
    clair: 0x7aff61,
    nom: 'Vert Lime Acide',
  },
};

export type SymboleDaltonien =
  | 'CERCLE'
  | 'TRIANGLE'
  | 'CARRE'
  | 'LOSANGE'
  | 'CROIX';

export const SYMBOLES_DALTONIEN: Record<CouleurReseau, SymboleDaltonien> = {
  magenta: 'CERCLE',
  turquoise: 'TRIANGLE',
  orange: 'CARRE',
  violet: 'LOSANGE',
  vert_lime: 'CROIX',
};

export const CONFIG_MODE_DALTONIEN = {
  couleurSymbole: 0xffffff,
  couleurContourSymbole: COULEUR_CONTOUR_VECTORIEL,
  epaisseurContourSymbolePx: 1.5,
  rayonSymboleMaisonPx: 5.2,
  rayonSymboleUsinePx: 6.4,
  rayonSymboleVoiturePx: 3.1,
  facteurEpaisseurCroix: 0.55,
  decalageSymboleUsineXPx: 16,
  decalageSymboleUsineYPx: 16,
  facteurHauteurTriangleHaut: 1.05,
  facteurHauteurTriangleBas: 0.85,
  facteurLargeurTriangle: 0.95,
} as const;

export const PALETTE_NUIT = {
  fondExterieur: 0x16181d,
  fondExterieurCss: '#16181D',
  fondTerrain: 0x16181d,
  ligneGrille: 0x22252d,
  alphaLigneGrille: 0.85,
  asphalteRoute: 0x343946,
  bordureRoute: 0x4b5263,
  contourRoute: 0x0d0f14,
  ilotRondPoint: 0x1e222b,
  eau: 0x232b4d,
  eauProfonde: 0x1a203b,
  montagne: 0x2a2e39,
  montagneSommet: 0x393f4f,
  ombrePortee: 0x07080b,
  alphaOmbrePortee: 0.38,
  vignettageCouleur: 0x07080b,
  alphaVignettage: 0.24,
} as const;

export type IdentifiantTheme = 'creme_sauge' | 'corail_lagon' | 'mode_nuit';

export type IdentifiantCarte =
  | 'paris'
  | 'amsterdam'
  | 'zurich'
  | 'new_york'
  | 'tokyo'
  | 'stockholm';

export interface ThemeVisuel {
  readonly id: IdentifiantTheme;
  readonly nom: string;
  readonly fondExterieur: number;
  readonly fondExterieurCss: string;
  readonly fondTerrain: number;
  readonly ligneGrille: number;
  readonly alphaLigneGrille: number;
  readonly eau: number;
  readonly eauProfonde: number;
  readonly montagne: number;
  readonly montagneSommet: number;
  readonly ombrePortee: number;
  readonly alphaOmbrePortee: number;
  readonly vignettageCouleur: number;
  readonly alphaVignettage: number;
}

export const THEMES_VISUELS: Record<IdentifiantTheme, ThemeVisuel> = {
  creme_sauge: {
    id: 'creme_sauge',
    nom: 'FlowState Clair',
    fondExterieur: COULEUR_FOND_PRINCIPAL,
    fondExterieurCss: '#FAF8F5',
    fondTerrain: 0xf4f1ea,
    ligneGrille: 0xe3ded3,
    alphaLigneGrille: 0.6,
    eau: COULEUR_EAU_LAVANDE,
    eauProfonde: COULEUR_BORDURE_EAU_LAVANDE,
    montagne: 0xb9bed6,
    montagneSommet: 0x9ea5c4,
    ombrePortee: 0x2b2e36,
    alphaOmbrePortee: 0.16,
    vignettageCouleur: 0x2b2e36,
    alphaVignettage: 0.08,
  },
  corail_lagon: {
    id: 'corail_lagon',
    nom: 'Ivoire & Lavande',
    fondExterieur: COULEUR_FOND_PRINCIPAL,
    fondExterieurCss: '#FAF8F5',
    fondTerrain: 0xf6f2eb,
    ligneGrille: 0xe6e0d4,
    alphaLigneGrille: 0.55,
    eau: 0x95a4f0,
    eauProfonde: 0x7c8cde,
    montagne: 0xc4b8d8,
    montagneSommet: 0xaa9bc4,
    ombrePortee: 0x2b2e36,
    alphaOmbrePortee: 0.16,
    vignettageCouleur: 0x2b2e36,
    alphaVignettage: 0.08,
  },
  mode_nuit: {
    id: 'mode_nuit',
    nom: 'Ardoise Nocturne',
    fondExterieur: 0x181b22,
    fondExterieurCss: '#181B22',
    fondTerrain: 0x20242e,
    ligneGrille: 0x2e3442,
    alphaLigneGrille: 0.55,
    eau: 0x5c64a8,
    eauProfonde: 0x48508c,
    montagne: 0x454c5e,
    montagneSommet: 0x586075,
    ombrePortee: 0x090b0f,
    alphaOmbrePortee: 0.34,
    vignettageCouleur: 0x090b0f,
    alphaVignettage: 0.26,
  },
};

export interface ParametresRiviereSinus {
  readonly axe: 'horizontal' | 'vertical';
  readonly positionBase: number;
  readonly amplitude: number;
  readonly frequence: number;
  readonly phase: number;
  readonly demiLargeur: number;
  readonly debut: number;
  readonly fin: number;
}

export interface ParametresBassin {
  readonly centreX: number;
  readonly centreY: number;
  readonly rayonX: number;
  readonly rayonY: number;
}

export interface ParametresMassif {
  readonly centreX: number;
  readonly centreY: number;
  readonly rayonX: number;
  readonly rayonY: number;
  readonly facteurOndulation: number;
  readonly phase: number;
}

export interface ParametresCanalSegment {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly demiLargeur: number;
}

export interface ParametresIle {
  readonly centreX: number;
  readonly centreY: number;
  readonly rayonX: number;
  readonly rayonY: number;
}

export interface ParametresDepartCarte {
  readonly stockPontsInitial?: number;
  readonly stockTunnelsInitial?: number;
  readonly probabiliteNouvelleUsine?: number;
  readonly facteurIntervalleSpawn?: number;
  readonly facteurVitesseExpansion?: number;
  readonly seuilSemaineAutoroute?: number;
}

export interface PointTopographique {
  readonly x: number;
  readonly y: number;
}

export interface ParametresPolyligneEau {
  readonly points: readonly PointTopographique[];
  readonly demiLargeur: number;
  readonly prolongerBords?: boolean;
}

export interface ParametresArcCanal {
  readonly centreX: number;
  readonly centreY: number;
  readonly rayon: number;
  readonly angleDebutRad: number;
  readonly angleFinRad: number;
  readonly demiLargeur: number;
}

export type TypePolygoneTerrain = 'EAU' | 'TERRE' | 'MONTAGNE';

export interface ParametresPolygoneTerrain {
  readonly type: TypePolygoneTerrain;
  readonly sommets: readonly PointTopographique[];
}

export const SEUIL_DEBLOCAGE_PARIS = 0;
export const SEUIL_DEBLOCAGE_AMSTERDAM = 0;
export const SEUIL_DEBLOCAGE_ZURICH = 150;
export const SEUIL_DEBLOCAGE_NEW_YORK = 300;
export const SEUIL_DEBLOCAGE_TOKYO = 500;
export const SEUIL_DEBLOCAGE_STOCKHOLM = 750;

export interface DefinitionCarte {
  readonly id: IdentifiantCarte;
  readonly nom: string;
  readonly description: string;
  readonly scoreDeblocage: number;
  readonly couleurEnteteCss: string;
  readonly themeParDefaut: IdentifiantTheme;
  readonly variantesThemes: readonly [
    IdentifiantTheme,
    IdentifiantTheme,
    IdentifiantTheme,
  ];
  readonly fondEau?: boolean;
  readonly rivieres: readonly ParametresRiviereSinus[];
  readonly canaux?: readonly ParametresCanalSegment[];
  readonly polylignesEau?: readonly ParametresPolyligneEau[];
  readonly arcsCanaux?: readonly ParametresArcCanal[];
  readonly bassins: readonly ParametresBassin[];
  readonly iles?: readonly ParametresIle[];
  readonly polygonesTerrain?: readonly ParametresPolygoneTerrain[];
  readonly massifs: readonly ParametresMassif[];
  readonly parametresDepart?: ParametresDepartCarte;
}

export const ORDRE_CARTES_CARROUSEL: readonly IdentifiantCarte[] = [
  'paris',
  'amsterdam',
  'zurich',
  'new_york',
  'tokyo',
  'stockholm',
];

export const ORDRE_COULEURS_RESEAU: readonly CouleurReseau[] = [
  'magenta',
  'turquoise',
  'orange',
  'violet',
  'vert_lime',
];

export const CARTES_DISPONIBLES: Record<IdentifiantCarte, DefinitionCarte> = {
  paris: {
    id: 'paris',
    nom: 'Paris',
    description:
      'Îles centrales et trafic convergent autour de la Seine et du canal Saint-Martin.',
    scoreDeblocage: SEUIL_DEBLOCAGE_PARIS,
    couleurEnteteCss: '#FF1493',
    themeParDefaut: 'creme_sauge',
    variantesThemes: ['creme_sauge', 'mode_nuit', 'corail_lagon'],
    rivieres: [],
    bassins: [],
    polylignesEau: [
      {
        points: [
          { x: 0, y: 18.5 },
          { x: 5, y: 15.5 },
          { x: 10, y: 13.5 },
        ],
        demiLargeur: 1.45,
        prolongerBords: true,
      },
      {
        points: [
          { x: 21, y: 16.5 },
          { x: 25.5, y: 18.8 },
          { x: 29, y: 20.2 },
        ],
        demiLargeur: 1.45,
        prolongerBords: true,
      },
      {
        points: [
          { x: 9.5, y: 13.5 },
          { x: 13.5, y: 12.0 },
          { x: 18.0, y: 13.2 },
          { x: 21.5, y: 16.5 },
        ],
        demiLargeur: 1.1,
      },
      {
        points: [
          { x: 9.5, y: 13.5 },
          { x: 12.8, y: 16.8 },
          { x: 17.5, y: 17.8 },
          { x: 21.5, y: 16.5 },
        ],
        demiLargeur: 1.1,
      },
      {
        points: [
          { x: 21.0, y: 16.0 },
          { x: 22.5, y: 11.0 },
          { x: 24.5, y: 5.5 },
          { x: 26.5, y: 0 },
        ],
        demiLargeur: 0.55,
        prolongerBords: true,
      },
    ],
    polygonesTerrain: [
      {
        type: 'EAU',
        sommets: [
          { x: 9.2, y: 13.4 },
          { x: 13.5, y: 11.8 },
          { x: 18.2, y: 13.0 },
          { x: 21.8, y: 16.5 },
          { x: 17.6, y: 18.1 },
          { x: 12.6, y: 17.0 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 10.6, y: 13.8 },
          { x: 15.4, y: 13.4 },
          { x: 15.8, y: 15.8 },
          { x: 10.8, y: 16.0 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 17.0, y: 14.5 },
          { x: 20.4, y: 14.8 },
          { x: 20.4, y: 16.8 },
          { x: 16.8, y: 16.6 },
        ],
      },
    ],
    massifs: [],
    parametresDepart: {
      probabiliteNouvelleUsine: 0.36,
    },
  },
  amsterdam: {
    id: 'amsterdam',
    nom: 'Amsterdam',
    description:
      'Quatre canaux concentriques en éventail découpant le cœur historique en îlots.',
    scoreDeblocage: SEUIL_DEBLOCAGE_AMSTERDAM,
    couleurEnteteCss: '#FF6B00',
    themeParDefaut: 'creme_sauge',
    variantesThemes: ['creme_sauge', 'corail_lagon', 'mode_nuit'],
    rivieres: [],
    bassins: [],
    polylignesEau: [
      {
        points: [
          { x: 0, y: 4.2 },
          { x: 8, y: 3.4 },
          { x: 15, y: 4.8 },
          { x: 22, y: 3.6 },
          { x: 29, y: 4.6 },
        ],
        demiLargeur: 2.1,
        prolongerBords: true,
      },
      {
        points: [
          { x: 15, y: 12.5 },
          { x: 17, y: 20.0 },
          { x: 19.5, y: 29 },
        ],
        demiLargeur: 0.55,
        prolongerBords: true,
      },
    ],
    arcsCanaux: [
      {
        centreX: 15,
        centreY: 6.2,
        rayon: 5.6,
        angleDebutRad: 0.07 * Math.PI,
        angleFinRad: 0.93 * Math.PI,
        demiLargeur: 0.52,
      },
      {
        centreX: 15,
        centreY: 6.2,
        rayon: 9.6,
        angleDebutRad: 0.07 * Math.PI,
        angleFinRad: 0.93 * Math.PI,
        demiLargeur: 0.52,
      },
      {
        centreX: 15,
        centreY: 6.2,
        rayon: 13.6,
        angleDebutRad: 0.07 * Math.PI,
        angleFinRad: 0.93 * Math.PI,
        demiLargeur: 0.52,
      },
      {
        centreX: 15,
        centreY: 6.2,
        rayon: 17.6,
        angleDebutRad: 0.07 * Math.PI,
        angleFinRad: 0.93 * Math.PI,
        demiLargeur: 0.62,
      },
    ],
    massifs: [],
    parametresDepart: {
      stockPontsInitial: 2,
      stockTunnelsInitial: 0,
    },
  },
  zurich: {
    id: 'zurich',
    nom: 'Zurich',
    description:
      'Grand lac au sud-est, vallée étroite de la Limmat et versants alpins escarpés.',
    scoreDeblocage: SEUIL_DEBLOCAGE_ZURICH,
    couleurEnteteCss: '#7B2CBF',
    themeParDefaut: 'creme_sauge',
    variantesThemes: ['creme_sauge', 'mode_nuit', 'corail_lagon'],
    rivieres: [],
    bassins: [],
    polylignesEau: [
      {
        points: [
          { x: 16.0, y: 18.0 },
          { x: 14.0, y: 14.0 },
          { x: 11.5, y: 9.5 },
          { x: 8.5, y: 5.0 },
          { x: 5.0, y: 0 },
        ],
        demiLargeur: 0.9,
        prolongerBords: true,
      },
      {
        points: [
          { x: 7.5, y: 29 },
          { x: 10.5, y: 21.5 },
          { x: 13.2, y: 14.5 },
        ],
        demiLargeur: 0.55,
        prolongerBords: true,
      },
    ],
    polygonesTerrain: [
      {
        type: 'EAU',
        sommets: [
          { x: 16.5, y: 17.5 },
          { x: 22.0, y: 18.5 },
          { x: 29.0, y: 20.0 },
          { x: 48.0, y: 21.0 },
          { x: 48.0, y: 48.0 },
          { x: 14.0, y: 48.0 },
          { x: 14.0, y: 24.0 },
          { x: 15.5, y: 19.0 },
        ],
      },
      {
        type: 'MONTAGNE',
        sommets: [
          { x: -18.0, y: 11.0 },
          { x: 4.0, y: 12.0 },
          { x: 6.5, y: 18.0 },
          { x: 5.5, y: 25.0 },
          { x: 7.0, y: 48.0 },
          { x: -18.0, y: 48.0 },
        ],
      },
      {
        type: 'MONTAGNE',
        sommets: [
          { x: 22.0, y: 1.0 },
          { x: 48.0, y: -18.0 },
          { x: 48.0, y: 16.0 },
          { x: 24.5, y: 14.5 },
          { x: 22.5, y: 9.0 },
        ],
      },
    ],
    massifs: [],
    parametresDepart: {
      stockPontsInitial: 1,
      stockTunnelsInitial: 1,
    },
  },
  new_york: {
    id: 'new_york',
    nom: 'New York',
    description:
      'Presqu’île diagonale de Manhattan entre Hudson, East River et grandes rives.',
    scoreDeblocage: SEUIL_DEBLOCAGE_NEW_YORK,
    couleurEnteteCss: '#00B8C4',
    themeParDefaut: 'creme_sauge',
    variantesThemes: ['creme_sauge', 'mode_nuit', 'corail_lagon'],
    rivieres: [],
    bassins: [],
    polylignesEau: [
      {
        points: [
          { x: 13.0, y: 0 },
          { x: 10.5, y: 8.0 },
          { x: 8.0, y: 16.0 },
          { x: 5.5, y: 23.5 },
          { x: 3.0, y: 29 },
        ],
        demiLargeur: 1.85,
        prolongerBords: true,
      },
      {
        points: [
          { x: 22.5, y: 0 },
          { x: 20.5, y: 8.0 },
          { x: 18.5, y: 15.5 },
          { x: 15.5, y: 22.5 },
          { x: 10.5, y: 26.5 },
        ],
        demiLargeur: 1.45,
        prolongerBords: true,
      },
    ],
    polygonesTerrain: [
      {
        type: 'EAU',
        sommets: [
          { x: -18.0, y: 25.0 },
          { x: 12.5, y: 24.8 },
          { x: 14.5, y: 29.0 },
          { x: 14.5, y: 48.0 },
          { x: -18.0, y: 48.0 },
        ],
      },
    ],
    massifs: [],
    parametresDepart: {
      facteurVitesseExpansion: 1.4,
    },
  },
  tokyo: {
    id: 'tokyo',
    nom: 'Tokyo',
    description:
      'Baie portuaire découpée, rivière Sumida et contreforts escarpés du Mont Takao.',
    scoreDeblocage: SEUIL_DEBLOCAGE_TOKYO,
    couleurEnteteCss: '#E11D48',
    themeParDefaut: 'creme_sauge',
    variantesThemes: ['creme_sauge', 'mode_nuit', 'corail_lagon'],
    rivieres: [],
    bassins: [],
    polylignesEau: [
      {
        points: [
          { x: 23.0, y: 0 },
          { x: 22.0, y: 6.0 },
          { x: 20.5, y: 12.5 },
          { x: 19.5, y: 19.5 },
        ],
        demiLargeur: 0.95,
        prolongerBords: true,
      },
    ],
    polygonesTerrain: [
      {
        type: 'EAU',
        sommets: [
          { x: 16.0, y: 48.0 },
          { x: 16.5, y: 24.0 },
          { x: 18.5, y: 20.0 },
          { x: 22.5, y: 17.5 },
          { x: 26.5, y: 15.0 },
          { x: 48.0, y: 14.0 },
          { x: 48.0, y: 48.0 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 17.0, y: 21.0 },
          { x: 21.5, y: 20.8 },
          { x: 21.0, y: 23.2 },
          { x: 16.5, y: 23.5 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 22.5, y: 17.5 },
          { x: 26.5, y: 17.2 },
          { x: 26.0, y: 19.4 },
          { x: 22.2, y: 19.2 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 20.8, y: 25.2 },
          { x: 25.2, y: 24.4 },
          { x: 25.8, y: 26.8 },
          { x: 21.4, y: 27.6 },
        ],
      },
      {
        type: 'MONTAGNE',
        sommets: [
          { x: -18.0, y: -18.0 },
          { x: 13.0, y: -18.0 },
          { x: 11.5, y: 3.5 },
          { x: 8.0, y: 7.0 },
          { x: 4.5, y: 11.0 },
          { x: -18.0, y: 12.0 },
        ],
      },
    ],
    massifs: [],
    parametresDepart: {
      facteurIntervalleSpawn: 0.82,
    },
  },
  stockholm: {
    id: 'stockholm',
    nom: 'Stockholm',
    description:
      'Archipel d’îles rocheuses et grands chenaux maritimes exigeant ponts et autoroutes.',
    scoreDeblocage: SEUIL_DEBLOCAGE_STOCKHOLM,
    couleurEnteteCss: '#2563EB',
    themeParDefaut: 'corail_lagon',
    variantesThemes: ['corail_lagon', 'creme_sauge', 'mode_nuit'],
    fondEau: true,
    rivieres: [],
    bassins: [],
    polygonesTerrain: [
      {
        type: 'TERRE',
        sommets: [
          { x: -18.0, y: -18.0 },
          { x: 48.0, y: -18.0 },
          { x: 48.0, y: 8.5 },
          { x: 25.5, y: 9.0 },
          { x: 20.5, y: 7.2 },
          { x: 14.5, y: 8.6 },
          { x: 8.5, y: 7.4 },
          { x: 3.0, y: 9.0 },
          { x: -18.0, y: 8.0 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 11.0, y: 10.5 },
          { x: 17.0, y: 10.2 },
          { x: 20.6, y: 12.5 },
          { x: 20.0, y: 17.8 },
          { x: 15.8, y: 19.2 },
          { x: 10.5, y: 18.2 },
          { x: 9.4, y: 13.4 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: -18.0, y: 22.5 },
          { x: 10.0, y: 22.0 },
          { x: 17.0, y: 23.0 },
          { x: 25.0, y: 21.6 },
          { x: 48.0, y: 22.5 },
          { x: 48.0, y: 48.0 },
          { x: -18.0, y: 48.0 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 2.0, y: 12.0 },
          { x: 7.0, y: 11.5 },
          { x: 7.5, y: 16.8 },
          { x: 4.8, y: 18.5 },
          { x: 1.5, y: 16.5 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 23.0, y: 11.5 },
          { x: 28.0, y: 11.0 },
          { x: 28.5, y: 16.2 },
          { x: 25.5, y: 18.0 },
          { x: 22.5, y: 15.5 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 23.0, y: 18.6 },
          { x: 27.6, y: 18.3 },
          { x: 28.0, y: 20.6 },
          { x: 23.4, y: 20.8 },
        ],
      },
      {
        type: 'TERRE',
        sommets: [
          { x: 2.4, y: 19.0 },
          { x: 7.4, y: 19.2 },
          { x: 7.0, y: 21.0 },
          { x: 2.4, y: 20.8 },
        ],
      },
    ],
    massifs: [],
    parametresDepart: {
      stockPontsInitial: 2,
      seuilSemaineAutoroute: 2,
      facteurVitesseExpansion: 1.25,
    },
  },
};

export const CONFIG_CAMERA = {
  zoomInitial: 1.0,
  zoomMin: 0.55,
  zoomMax: 4.2,
  sensibiliteZoomMolette: 0.0012,
  facteurCadrageInitial: 0.86,
  boutonDeplacementPrincipal: 0,
  boutonDeplacementAuxiliaire: 1,
} as const;

export type OutilEdition =
  | 'ROUTE'
  | 'FEU_CIRCULATION'
  | 'ROND_POINT'
  | 'AUTOROUTE'
  | 'GOMME';

export const TOUCHE_MODE_EDITION = 'KeyE';
export const TOUCHE_PAUSE = 'Space';
export const TOUCHE_VITESSE_1X = 'Digit1';
export const TOUCHE_VITESSE_1X_PAVE = 'Numpad1';
export const TOUCHE_VITESSE_2X = 'Digit2';
export const TOUCHE_VITESSE_2X_PAVE = 'Numpad2';
export const TOUCHE_VITESSE_3X = 'Digit3';
export const TOUCHE_VITESSE_3X_PAVE = 'Numpad3';
export const TOUCHE_OUTIL_ROUTE_R = 'KeyR';
export const TOUCHE_MUET_AUDIO = 'KeyM';
export const TOUCHE_INSPECTION_BONUS_TAB = 'Tab';
export const TOUCHE_INSPECTION_BONUS_V = 'KeyV';
export const MODE_EDITION_INITIAL = false;
export const RAYON_DETECTION_CASE = 0.62;
export const RAYON_DETECTION_EXTREMITE_AUTOROUTE_PX = 20;
export const RAYON_DETECTION_BADGE_AUTOROUTE_PX = 16;
export const MARGE_ANNULATION_DOCK_PX = 8;
export const SEUIL_GLISSEMENT_DOCK_PX = 6;
export const OPACITE_AUTOROUTE = 0.48;
export const OPACITE_OMBRE_AUTOROUTE = 0.16;
export const DUREE_EDITION_PAUSE = 15.0;
export const VITESSE_RECHARGE_EDITION_PAUSE = 0.5;
export const SEUIL_ALERTE_EDITION_PAUSE_SEC = 4.0;
export const RAYON_ANNEAU_CHRONO_PAUSE_PX = 9;

export const VITESSE_SIMULATION_PAUSE = 0;
export const VITESSE_SIMULATION_NORMALE = 1;
export const VITESSE_SIMULATION_RAPIDE = 2;
export const VITESSE_SIMULATION_X3 = 3;

export type VitesseSimulation =
  | typeof VITESSE_SIMULATION_PAUSE
  | typeof VITESSE_SIMULATION_NORMALE
  | typeof VITESSE_SIMULATION_RAPIDE
  | typeof VITESSE_SIMULATION_X3;

export type ModeJeu = 'classique' | 'blitz';

export const FACTEUR_CADENCE_BLITZ = 1.85;
export const DUREE_JOUR_BLITZ = 3.8;
export const FREQUENCE_BONUS_BLITZ = 1;
export const STOCK_FEUX_INITIAL_BLITZ = 1;
export const STOCK_RONDS_POINTS_INITIAL_BLITZ = 1;

export const CONFIG_MODE_BLITZ = {
  modeParDefaut: 'classique' as ModeJeu,
  facteurCadence: FACTEUR_CADENCE_BLITZ,
  dureeJourneeSec: DUREE_JOUR_BLITZ,
  frequenceBonusSemaines: FREQUENCE_BONUS_BLITZ,
  stockInitialFeux: STOCK_FEUX_INITIAL_BLITZ,
  stockInitialRondsPoints: STOCK_RONDS_POINTS_INITIAL_BLITZ,
} as const;

export const CONFIG_CONTROLES = {
  toucheModeEdition: TOUCHE_MODE_EDITION,
  touchePause: TOUCHE_PAUSE,
  toucheVitesseNormale: TOUCHE_VITESSE_1X,
  toucheVitesseNormalePave: TOUCHE_VITESSE_1X_PAVE,
  toucheVitesseRapide: TOUCHE_VITESSE_2X,
  toucheVitesseRapidePave: TOUCHE_VITESSE_2X_PAVE,
  toucheVitesseX3: TOUCHE_VITESSE_3X,
  toucheVitesseX3Pave: TOUCHE_VITESSE_3X_PAVE,
  toucheOutilRouteR: TOUCHE_OUTIL_ROUTE_R,
  toucheMuetAudio: TOUCHE_MUET_AUDIO,
  toucheInspectionBonusTab: TOUCHE_INSPECTION_BONUS_TAB,
  toucheInspectionBonusV: TOUCHE_INSPECTION_BONUS_V,
  modeEditionInitial: MODE_EDITION_INITIAL,
  rayonDetectionCase: RAYON_DETECTION_CASE,
  rayonDetectionExtremiteAutoroutePx: RAYON_DETECTION_EXTREMITE_AUTOROUTE_PX,
  rayonDetectionBadgeAutoroutePx: RAYON_DETECTION_BADGE_AUTOROUTE_PX,
  margeAnnulationDockPx: MARGE_ANNULATION_DOCK_PX,
  seuilGlissementDockPx: SEUIL_GLISSEMENT_DOCK_PX,
  toucheOutilRoute: TOUCHE_OUTIL_ROUTE_R,
  toucheOutilFeu: 'Digit2',
  toucheOutilRondPoint: 'Digit3',
  toucheOutilAutoroute: 'Digit4',
  toucheOutilGomme: 'Digit5',
  toucheValiderEntree: 'Enter',
  toucheValiderEspace: 'Space',
  toucheNavigationHaut: 'ArrowUp',
  toucheNavigationBas: 'ArrowDown',
  toucheRetourEchap: 'Escape',
  boutonSourisGauche: 0,
  boutonSourisMilieu: 1,
  boutonSourisDroit: 2,
} as const;

export type TypeBonusHebdomadaire =
  | 'PONT'
  | 'TUNNEL'
  | 'FEU_CIRCULATION'
  | 'ROND_POINT'
  | 'AUTOROUTE';

export interface OffreHebdomadaire {
  readonly id: string;
  readonly titre: string;
  readonly description: string;
  readonly routesBonus: number;
  readonly typeBonus: TypeBonusHebdomadaire;
  readonly quantiteBonus: number;
}

export const DUREE_REPOS_MAISON = 2.0;
export const VOITURES_PAR_MAISON = 2;
export const DEPORT_VOIE_DROITE = 5.2;
export const LARGEUR_TABLIER_AUTOROUTE = 24;
export const DEPORT_VOIE_AUTOROUTE = 5.6;
export const SEUIL_DEFAITE_USINE = 10;
export const SEUIL_ALERTE_SATURATION_USINE = 7;
export const NIVEAU_USINE_INITIAL = 1;
export const NIVEAU_USINE_AGRANDIE = 2;
export const SEMAINE_MIN_EVOLUTION_USINE = 3;
export const SEUIL_SEMAINE_EVOLUTION_USINE = SEMAINE_MIN_EVOLUTION_USINE;
export const PROBABILITE_EVOLUTION_USINE = 0.45;
export const FACTEUR_CADENCE_USINE_NIV2 = 1.65;
export const SEUIL_ALERTE_SATURATION_USINE_NIV2 = 10;
export const SEUIL_CRITIQUE_SATURATION_USINE_NIV2 = 12;
export const SEUIL_DEFAITE_USINE_NIV2 = 14;
export const BONUS_QUOTA_MAISONS_USINE_NIV2 = 2;
export const MAX_MAISONS_PAR_USINE = 3;
export const NB_MAISONS_SEUIL_COULEUR_2 = 3;
export const NB_MAISONS_INITIALES_NOUVELLE_COULEUR = 2;
export const NB_MAISONS_INITIALES_USINE_EXISTANTE = 1;
export const SEMAINES_INTRODUCTION_COULEURS: readonly number[] = [1, 2, 3, 4, 5];
export const PROBABILITE_QUARTIER_MAISON = 0.85;
export const RAYON_QUARTIER_MIN = 1;
export const RAYON_QUARTIER_MAX = 2;
export const RAYON_MIN_QUARTIER_MAISON = RAYON_QUARTIER_MIN;
export const RAYON_MAX_QUARTIER_MAISON = RAYON_QUARTIER_MAX;
export const DISTANCE_MIN_USINE_MEME_COULEUR = 7;
export const DISTANCE_MIN_USINE_QUARTIER_MEME_COULEUR =
  DISTANCE_MIN_USINE_MEME_COULEUR;
export const PROBABILITE_USINE_OUTRE_OBSTACLE = 0.65;
export const RAYON_MIN_PROXIMITE_AUTRE_COULEUR = 2;
export const RAYON_MAX_PROXIMITE_AUTRE_COULEUR = 4;
export const BONUS_PROXIMITE_MAISON_AUTRE_COULEUR = 45;
export const BONUS_PROXIMITE_ROUTE_AUTRE_COULEUR = 25;
export const BONUS_SEPARATION_OBSTACLE_USINE = 50;
export const BONUS_TRAVERSEE_TERRITOIRE_AUTRE_COULEUR = 35;
export const POIDS_ELOIGNEMENT_MEME_COULEUR = 1.5;
export const PLAFOND_DISTANCE_SCORE_USINE = 14;
export const AMPLITUDE_ALEA_SCORE_PLACEMENT = 4;
export const NB_CANDIDATS_USINE_A_EVALUER = 24;
export const SEUIL_MAISONS_PREMIER_QUARTIER = 3;
export const PROBABILITE_NOUVEAU_QUARTIER_DISTANT = 0.55;
export const DISTANCE_MIN_SECOND_QUARTIER_CASES = 7;
export const RAYON_DETECTION_ILOT_QUARTIER = 3;
export const NB_CANDIDATS_QUARTIER_DISTANT_A_EVALUER = 24;
export const BONUS_QUARTIER_DISTANT_DERRIERE_AUTRE_USINE = 40;
export const BONUS_QUARTIER_DISTANT_OUTRE_OBSTACLE = 45;
export const BONUS_QUARTIER_DISTANT_SECTEUR_OPPOSE = 35;
export const NB_TENTATIVES_PLACEMENT_QUARTIER = 45;
export const ALPHA_ROUTE_FANTOME = 0.42;
export const COULEUR_TIRETS_FANTOME = COULEUR_POINTILLES_BLANCS;
export const LONGUEUR_TIRET_FANTOME_PX = 6;
export const ESPACEMENT_TIRET_FANTOME_PX = 5;
export const EPAISSEUR_TIRET_FANTOME_PX = 2.2;
export const ALPHA_TIRETS_FANTOME = 0.9;
export const DUREE_ANIMATION_DEFAITE = 1.4;
export const ZOOM_CIBLE_ANIMATION_DEFAITE = 2.6;
export const LARGEUR_USINE_CASES = 3;
export const HAUTEUR_USINE_CASES = 2;
export const LARGEUR_DOUBLE_USINE_CASES = 4;
export const HAUTEUR_DOUBLE_USINE_CASES = 2;
export const PROBABILITE_DOUBLE_USINE = 0.15;
export const DELAI_MIN_DOUBLE_USINE_JOURS = 10;
export const PROBABILITE_ACTIVATION_DOUBLE_USINE = 0.35;
export const DELAI_MIN_ENTRE_DEUX_MAISONS = 3.5;
export const INTERVALLE_SPAWN_INITIAL = 34.0;
export const ZONE_VISIBLE_INITIALE = 9;
export const RAYON_SPAWN_INITIAL = 3;
export const RAYON_SPAWN_CONCENTRE = 5;
export const SEUIL_SEMAINES_VILLE_CONCENTREE = 3;
export const SEUIL_BATIMENTS_VILLE_CONCENTREE = 12;
export const PAS_EXPANSION_RAYON_PAR_SEMAINE = 1.4;
export const PAS_DEZOOM_PAR_BATIMENT = 0.65;
export const SEUIL_DISTANCE_AUTOROUTE = 9;
export const SEUIL_SEMAINE_AUTOROUTE = 4;
export const SEUIL_BATIMENTS_AUTOROUTE = 12;
export const SEUIL_DEBUT_DEZOOM_BATIMENTS = 5;
export const SEUIL_DEBUT_DEZOOM_JOURS = 4;
export const SEUIL_SEMAINES_SANS_OBSTACLE = 2;
export const MARGE_COURONNE_EXPANSION_CASES = 3;
export const RAYON_RECHERCHE_DEPART_QUARTIER = 8;

export const STOCK_ROUTES_INITIAL = 15;
export const ROUTES_BONUS_LOT_PONT = 8;
export const ROUTES_BONUS_LOT_TUNNEL = 8;
export const ROUTES_BONUS_LOT_FEU = 10;
export const ROUTES_BONUS_LOT_ROND_POINT = 8;
export const ROUTES_BONUS_LOT_AUTOROUTE = 8;

export const QUANTITE_BONUS_PONT = 1;
export const QUANTITE_BONUS_TUNNEL = 1;
export const QUANTITE_BONUS_FEU = 2;
export const QUANTITE_BONUS_ROND_POINT = 1;
export const QUANTITE_BONUS_AUTOROUTE = 1;
export const FREQUENCE_BONUS_SEMAINES = 2;
export const DUREE_ONDE_APPARITION = 1.6;
export const RAYON_MAX_ONDE_APPARITION = 2.6;
export const MARGE_DECOR_EXTERIEUR_CASES = 18;
export const RAYON_ZONE_JOUABLE_INITIAL = 6;
export const MARGE_ZONE_JOUABLE_AUTOUR_SPAWN = 2;

export const CONFIG_ONDE_APPARITION = {
  dureeSec: DUREE_ONDE_APPARITION,
  rayonMinCases: 0.35,
  rayonMaxCases: RAYON_MAX_ONDE_APPARITION,
  decalageSecondAnneau: 0.24,
  epaisseurAnneauPx: 3.2,
  facteurAffinementEpaisseur: 0.45,
  alphaInitial: 0.85,
} as const;

export const CONFIG_PROGRESSION = {
  intervalleSpawnInitialSec: INTERVALLE_SPAWN_INITIAL,
  facteurAccelerationSpawnDebut: 0.96,
  facteurAccelerationSpawn: 0.94,
  intervalleSpawnMinSec: 9.0,
  probabiliteNouvelleUsine: 0.28,
  probabiliteDoubleUsine: PROBABILITE_DOUBLE_USINE,
  delaiMinDoubleUsineJours: DELAI_MIN_DOUBLE_USINE_JOURS,
  probabiliteActivationDoubleUsine: PROBABILITE_ACTIVATION_DOUBLE_USINE,
  nbMaxUsines: 8,
  nbMaxMaisons: 28,
  zoneVisibleInitialeCases: ZONE_VISIBLE_INITIALE,
  zoneVisibleMaxCases: TAILLE_GRILLE,
  rayonSpawnInitialCases: RAYON_SPAWN_INITIAL,
  rayonSpawnConcentreCases: RAYON_SPAWN_CONCENTRE,
  seuilSemainesVilleConcentree: SEUIL_SEMAINES_VILLE_CONCENTREE,
  seuilBatimentsVilleConcentree: SEUIL_BATIMENTS_VILLE_CONCENTREE,
  pasExpansionRayonCases: 0.45,
  pasExpansionRayonParSemaine: PAS_EXPANSION_RAYON_PAR_SEMAINE,
  pasDezoomParBatiment: PAS_DEZOOM_PAR_BATIMENT,
  rayonSpawnMaxCases: 14,
  seuilDistanceAutoroute: SEUIL_DISTANCE_AUTOROUTE,
  seuilSemaineAutoroute: SEUIL_SEMAINE_AUTOROUTE,
  seuilBatimentsAutoroute: SEUIL_BATIMENTS_AUTOROUTE,
  margeCouronneExpansionCases: MARGE_COURONNE_EXPANSION_CASES,
  rayonRechercheDepartQuartier: RAYON_RECHERCHE_DEPART_QUARTIER,
  seuilDebutDezoomBatiments: SEUIL_DEBUT_DEZOOM_BATIMENTS,
  seuilDebutDezoomJours: SEUIL_DEBUT_DEZOOM_JOURS,
  seuilSemainesSansObstacle: SEUIL_SEMAINES_SANS_OBSTACLE,
  facteurZoomDebutPartie: TAILLE_GRILLE / ZONE_VISIBLE_INITIALE,
  facteurZoomFinExpansion: 1.0,
  vitesseInterpolationZoomCamera: 2.5,
  seuilCritiqueDemandesUsine: SEUIL_DEFAITE_USINE,
  seuilAlerteSaturationUsine: SEUIL_ALERTE_SATURATION_USINE,
  distanceMinEntreUsinesCases: 4,
  distanceMinMaisonUsineCases: 2,
  nbMaxTentativesPlacement: 140,
  margeBordGrilleSpawn: 2,
  margeVisibleAutourSpawnCases: 3,
  rayonZoneJouableInitialCases: RAYON_ZONE_JOUABLE_INITIAL,
  margeZoneJouableAutourSpawnCases: MARGE_ZONE_JOUABLE_AUTOUR_SPAWN,
  maxMaisonsParUsine: MAX_MAISONS_PAR_USINE,
  nbMaisonsSeuilCouleur2: NB_MAISONS_SEUIL_COULEUR_2,
  nbMaisonsInitialesNouvelleCouleur: NB_MAISONS_INITIALES_NOUVELLE_COULEUR,
  nbMaisonsInitialesUsineExistante: NB_MAISONS_INITIALES_USINE_EXISTANTE,
  semainesIntroductionCouleurs: SEMAINES_INTRODUCTION_COULEURS,
  probabiliteQuartierMaison: PROBABILITE_QUARTIER_MAISON,
  rayonMinQuartierMaison: RAYON_QUARTIER_MIN,
  rayonMaxQuartierMaison: RAYON_QUARTIER_MAX,
  distanceMinUsineMemeCouleur: DISTANCE_MIN_USINE_MEME_COULEUR,
  distanceMinUsineQuartierMemeCouleur: DISTANCE_MIN_USINE_QUARTIER_MEME_COULEUR,
  probabiliteUsineOutreObstacle: PROBABILITE_USINE_OUTRE_OBSTACLE,
  rayonMinProximiteAutreCouleur: RAYON_MIN_PROXIMITE_AUTRE_COULEUR,
  rayonMaxProximiteAutreCouleur: RAYON_MAX_PROXIMITE_AUTRE_COULEUR,
  bonusProximiteMaisonAutreCouleur: BONUS_PROXIMITE_MAISON_AUTRE_COULEUR,
  bonusProximiteRouteAutreCouleur: BONUS_PROXIMITE_ROUTE_AUTRE_COULEUR,
  bonusSeparationObstacleUsine: BONUS_SEPARATION_OBSTACLE_USINE,
  bonusTraverseeTerritoireAutreCouleur: BONUS_TRAVERSEE_TERRITOIRE_AUTRE_COULEUR,
  poidsEloignementMemeCouleur: POIDS_ELOIGNEMENT_MEME_COULEUR,
  plafondDistanceScoreUsine: PLAFOND_DISTANCE_SCORE_USINE,
  amplitudeAleaScorePlacement: AMPLITUDE_ALEA_SCORE_PLACEMENT,
  nbCandidatsUsineAEvaluer: NB_CANDIDATS_USINE_A_EVALUER,
  seuilMaisonsPremierQuartier: SEUIL_MAISONS_PREMIER_QUARTIER,
  probabiliteNouveauQuartierDistant: PROBABILITE_NOUVEAU_QUARTIER_DISTANT,
  distanceMinSecondQuartierCases: DISTANCE_MIN_SECOND_QUARTIER_CASES,
  rayonDetectionIlotQuartier: RAYON_DETECTION_ILOT_QUARTIER,
  nbCandidatsQuartierDistantAEvaluer: NB_CANDIDATS_QUARTIER_DISTANT_A_EVALUER,
  bonusQuartierDistantDerriereAutreUsine:
    BONUS_QUARTIER_DISTANT_DERRIERE_AUTRE_USINE,
  bonusQuartierDistantOutreObstacle: BONUS_QUARTIER_DISTANT_OUTRE_OBSTACLE,
  bonusQuartierDistantSecteurOppose: BONUS_QUARTIER_DISTANT_SECTEUR_OPPOSE,
  nbTentativesPlacementQuartier: NB_TENTATIVES_PLACEMENT_QUARTIER,
  seuilSemaineEvolutionUsine: SEMAINE_MIN_EVOLUTION_USINE,
  probabiliteEvolutionUsine: PROBABILITE_EVOLUTION_USINE,
  bonusQuotaMaisonsUsineNiv2: BONUS_QUOTA_MAISONS_USINE_NIV2,
  delaiMinEntreDeuxMaisonsSec: DELAI_MIN_ENTRE_DEUX_MAISONS,
} as const;

export const BONUS_PRIORITAIRES_TRAFIC: readonly TypeBonusHebdomadaire[] = [
  'ROND_POINT',
  'FEU_CIRCULATION',
];

export const CONFIG_TEMPS_ET_RECOMPENSES = {
  dureeJourneeSec: 6.5,
  joursSemaine: ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'] as const,
  frequenceBonusSemaines: FREQUENCE_BONUS_SEMAINES,
  dureeEditionPauseSec: DUREE_EDITION_PAUSE,
  vitesseRechargeEditionPause: VITESSE_RECHARGE_EDITION_PAUSE,
  seuilAlerteEditionPauseSec: SEUIL_ALERTE_EDITION_PAUSE_SEC,
  rayonAnneauChronoPausePx: RAYON_ANNEAU_CHRONO_PAUSE_PX,
  nbOffresParLundi: 2,
  probabiliteInversionOrdrePrioritaire: 0.5,
  bonusPrioritairesTrafic: BONUS_PRIORITAIRES_TRAFIC,
  offresHebdomadaires: [
    {
      id: 'lot_pont',
      titre: `${QUANTITE_BONUS_PONT} Pont + ${ROUTES_BONUS_LOT_PONT} Routes`,
      description: 'Permet de franchir les rivières et bras de mer.',
      routesBonus: ROUTES_BONUS_LOT_PONT,
      typeBonus: 'PONT',
      quantiteBonus: QUANTITE_BONUS_PONT,
    },
    {
      id: 'lot_tunnel',
      titre: `${QUANTITE_BONUS_TUNNEL} Tunnel + ${ROUTES_BONUS_LOT_TUNNEL} Routes`,
      description: 'Permet de traverser les massifs montagneux.',
      routesBonus: ROUTES_BONUS_LOT_TUNNEL,
      typeBonus: 'TUNNEL',
      quantiteBonus: QUANTITE_BONUS_TUNNEL,
    },
    {
      id: 'lot_feu',
      titre: `${QUANTITE_BONUS_FEU} Feux + ${ROUTES_BONUS_LOT_FEU} Routes`,
      description: 'Régule les carrefours à fort trafic.',
      routesBonus: ROUTES_BONUS_LOT_FEU,
      typeBonus: 'FEU_CIRCULATION',
      quantiteBonus: QUANTITE_BONUS_FEU,
    },
    {
      id: 'lot_rond_point',
      titre: `${QUANTITE_BONUS_ROND_POINT} Rond-point + ${ROUTES_BONUS_LOT_ROND_POINT} Routes`,
      description: 'Fluidifie les croisements sans arrêt.',
      routesBonus: ROUTES_BONUS_LOT_ROND_POINT,
      typeBonus: 'ROND_POINT',
      quantiteBonus: QUANTITE_BONUS_ROND_POINT,
    },
    {
      id: 'lot_autoroute',
      titre: `${QUANTITE_BONUS_AUTOROUTE} Autoroute + ${ROUTES_BONUS_LOT_AUTOROUTE} Routes`,
      description: 'Liaison rapide point-à-point au-dessus de la ville.',
      routesBonus: ROUTES_BONUS_LOT_AUTOROUTE,
      typeBonus: 'AUTOROUTE',
      quantiteBonus: QUANTITE_BONUS_AUTOROUTE,
    },
  ] as readonly OffreHebdomadaire[],
} as const;

export const CONFIG_SAUVEGARDE = {
  cleLocalStorage: 'flowstate_scores_v1',
  cleAudioMuet: 'flowstate_audio_muet_v1',
  cleTutorielTermine: 'flowstate_tutoriel_vu_v1',
  cleModeNuit: 'flowstate_mode_nuit_v1',
  cleModeDaltonien: 'flowstate_mode_daltonien_v1',
} as const;

export const CONFIG_AUDIO = {
  gammePentatoniqueHz: [
    523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51,
  ] as readonly number[],
  frequenceFiltreRouteHz: 1400,
  qFiltreRoute: 0.9,
  dureePoseRouteSec: 0.065,
  gainPoseRoute: 0.09,
  frequenceSuppressionDebutHz: 280,
  frequenceSuppressionFinHz: 155,
  dureeSuppressionSec: 0.08,
  gainSuppression: 0.08,
  accordEquipementHz: [392.0, 493.88, 587.33] as readonly number[],
  decalageNoteEquipementSec: 0.03,
  dureeEquipementSec: 0.24,
  gainEquipement: 0.07,
  frequencesLivraisonHz: [1046.5, 1174.66, 1318.51] as readonly number[],
  dureeLivraisonSec: 0.14,
  gainLivraison: 0.055,
  intervalleMinLivraisonMs: 95,
  maxVoixLivraisonSimultanees: 3,
  carillonSemaineHz: [523.25, 659.25, 783.99, 1046.5] as readonly number[],
  decalageNoteSemaineSec: 0.085,
  dureeNoteSemaineSec: 0.28,
  gainSemaine: 0.075,
  frequenceAlerteSaturationHz: 130.81,
  dureeImpulsionAlerteSec: 0.14,
  decalageDoubleImpulsionAlerteSec: 0.18,
  gainAlerteSaturation: 0.09,
  intervalleMinAlerteSaturationMs: 1900,
  accordGameOverHz: [392.0, 349.23, 311.13, 261.63] as readonly number[],
  decalageNoteGameOverSec: 0.14,
  dureeNoteGameOverSec: 0.42,
  gainGameOver: 0.1,
  gainMinimalEnveloppe: 0.0001,
  dureeAttaqueSec: 0.008,
  margeFinOscillateurSec: 0.02,
} as const;

export const CONFIG_TUTORIEL = {
  dureeAnimationGommeSec: 3.5,
  dureeCycleGlissementSec: 2.2,
  fractionPauseDebutGlissement: 0.15,
  fractionPauseFinGlissement: 0.85,
  decalageCurseurGommePx: 26,
  decalageCentreUsineXCases: 1,
  decalageCentreUsineYCases: 0.5,
  margeBordLigneTutorielPx: 14,
  facteurMilieuSegment: 0.5,
} as const;

export const CONFIG_APERCU_CARTE = {
  tailleCanvasApercuPx: 140,
  tailleSvgApercuPx: 300,
  pasGrilleSvgApercuCases: 5,
  rayonBordureEauSvgPx: 4,
  facteurRayonEauSvg: 0.62,
  facteurRayonMontagneSvg: 0.65,
  decalageOmbreMontagnePx: 2,
  degresTourComplet: 360,
  hexPrefixeLongueur: 6,
  baseHexadecimale: 16,
  nbCartesVisiblesCarrousel: 3,
} as const;

export const STOCK_PONTS_INITIAL = 0;
export const STOCK_TUNNELS_INITIAL = 0;
export const STOCK_FEUX_INITIAL = 0;
export const STOCK_RONDS_POINTS_INITIAL = 0;
export const STOCK_AUTOROUTES_INITIAL = 0;
export const RAYON_EMPRISE_ROND_POINT_CASES = 1;
export const RAYON_CAPTEUR_FEU = 1.5;
export const DUREE_MIN_VERT_FEU = 1.2;
export const DUREE_MAX_VERT_FEU = 4.0;
export const SEUIL_APPROCHE_CAPTEUR_FEU = 0.15;
export const DISTANCE_ARRET_FEU = 0.62;
export const DISTANCE_DECELERATION_FEU = 1.45;
export const DISTANCE_ENGAGEMENT_FEU = 0.44;

export const CONFIG_INFRASTRUCTURES = {
  stockInitialPonts: STOCK_PONTS_INITIAL,
  stockInitialTunnels: STOCK_TUNNELS_INITIAL,
  stockInitialFeux: STOCK_FEUX_INITIAL,
  stockInitialRondsPoints: STOCK_RONDS_POINTS_INITIAL,
  stockInitialAutoroutes: STOCK_AUTOROUTES_INITIAL,
  rayonEmpriseRondPointCases: RAYON_EMPRISE_ROND_POINT_CASES,
  distanceMinEntreRondsPointsCases: 2,
  dureeCycleFeuSec: 5.0,
  rayonCapteurFeuCases: RAYON_CAPTEUR_FEU,
  dureeMinVertFeuSec: DUREE_MIN_VERT_FEU,
  dureeMaxVertFeuSec: DUREE_MAX_VERT_FEU,
  seuilApprocheCapteurFeu: SEUIL_APPROCHE_CAPTEUR_FEU,
  distanceArretFeuCases: DISTANCE_ARRET_FEU,
  distanceDecelerationFeuCases: DISTANCE_DECELERATION_FEU,
  distanceEngagementFeuCases: DISTANCE_ENGAGEMENT_FEU,
  multiplicateurVitesseAutoroute: 2.0,
  coutAutorouteAStarParCase: 0.45,
} as const;

export const CONFIG_RENDU_INFRASTRUCTURES = {
  couleurTablierPont: 0x9aa2b4,
  couleurRambardePont: COULEUR_CONTOUR_VECTORIEL,
  couleurPilePont: 0x7a8294,
  largeurPontPx: 30,
  epaisseurRambardePx: 2,
  decalageRambardePx: 13,
  largeurPilePontPx: 6,
  depassementPilePontPx: 4,
  couleurPortailTunnel: 0xa2a9ba,
  couleurArcheTunnel: 0xc5cbd8,
  couleurEntreeTunnel: COULEUR_CONTOUR_VECTORIEL,
  rayonTunnelPx: 15,
  rayonEntreeTunnelPx: 10,
  epaisseurContourTunnelPx: 2,
  couleurBoitierFeu: COULEUR_ASPHALTE_ARDOISE,
  couleurContourBoitierFeu: COULEUR_CONTOUR_VECTORIEL,
  couleurFeuVert: 0x39ff14,
  couleurFeuOrange: 0xff6b00,
  couleurFeuRouge: 0xff1493,
  rayonBoitierFeuPx: 8.5,
  rayonPastilleFeuPx: 2.7,
  decalagePastilleFeuPx: 3.6,
  rayonRondPointPx: 21,
  rayonExterieurContourRondPointPx: 23,
  rayonBordureClaireRondPointPx: 21.8,
  rayonPointillesRondPointPx: 14.5,
  nbTiretsRondPoint: 12,
  ratioPleinTiretRondPoint: 0.55,
  rayonIlotRondPointPx: 8.5,
  rayonCoeurIlotRondPointPx: 5.5,
  couleurIlotRondPoint: COULEUR_FOND_PRINCIPAL,
  couleurBordureIlotRondPoint: COULEUR_CONTOUR_VECTORIEL,
  couleurAnneauInterneIlot: 0xd5d9e2,
  couleurApercuValide: 0x00f0ff,
  couleurApercuInvalide: 0xff1493,
  alphaFondApercuRondPoint: 0.18,
  alphaAnneauApercuRondPoint: 0.68,
  alphaFondApercuFeu: 0.2,
  alphaApercuFeu: 0.85,
  alphaApercuAutoroute: 0.78,
  rayonHaloApercuFeuPx: 14,
  rayonAncreApercuAutoroutePx: 12,
  epaisseurArcheApercuAutoroutePx: LARGEUR_TABLIER_AUTOROUTE,
  epaisseurBordureApercuPx: 2.2,
  opaciteAutoroute: OPACITE_AUTOROUTE,
  opaciteOmbreAutoroute: OPACITE_OMBRE_AUTOROUTE,
  couleurAutoroute: COULEUR_ASPHALTE_ARDOISE,
  couleurBordureClaireAutoroute: 0xd8dde6,
  couleurContourAutoroute: COULEUR_CONTOUR_VECTORIEL,
  largeurAutoroutePx: LARGEUR_TABLIER_AUTOROUTE,
  largeurBordureClaireAutoroutePx: 27.5,
  largeurContourAutoroutePx: 30.5,
  decalageOmbreAutorouteX: 6,
  decalageOmbreAutorouteY: 11,
  alphaOmbreAutoroute: OPACITE_OMBRE_AUTOROUTE,
  hauteurArcheAutoroutePx: 72,
  facteurHauteurArcheDistance: 0.22,
  espacementPilesAutoroutePx: 44,
  porteeLatPileAutoroutePx: 17.5,
  largeurBasePileAutoroutePx: 7,
  largeurSommetPileAutoroutePx: 4.5,
  couleurPileAutoroute: 0x9aa2b4,
  longueurTiretAutoroutePx: 10,
  espacementTiretAutoroutePx: 8,
  epaisseurTiretAutoroutePx: 1.8,
  nbEchantillonsCourbeAutoroute: 48,
  rayonBadgeAutoroutePx: 11.5,
  couleurBadgeAutoroute: COULEUR_ASPHALTE_ARDOISE,
  couleurBordureBadgeAutoroute: COULEUR_POINTILLES_BLANCS,
  epaisseurBordureBadgeAutoroutePx: 2,
  couleurTexteBadgeAutoroute: COULEUR_POINTILLES_BLANCS,
  taillePoliceBadgeAutoroutePx: 12,
  facteurPointMilieuBezier: 0.5,
  facteurSommetArcheBezier: 0.25,
} as const;

export const CONFIG_RENDU = {
  epaisseurLigneGrille: 1,
  diviseurDemiCase: 2,
  echelleRayonEau: 0.56,
  echelleRayonMontagne: 0.55,
  echelleBordureProfondeEau: 0.88,
  echelleContourMontagne: 1.06,
  echelleSommetMontagne: 0.62,
  decalageOmbreX: 4,
  decalageOmbreY: 6,
  margePlateauPx: 18,
  rayonPlateauPx: 22,
  nbAnneauxVignette: 7,
  facteurRayonMinVignette: 0.62,
  facteurRayonMaxVignette: 1.28,
  facteurPasRiviere: 0.25,
  facteurHarmoniqueMassif: 3,
  msParSeconde: 1000,
  margeDecorExterieurCases: MARGE_DECOR_EXTERIEUR_CASES,
  couleurHachuresEdition: 0x6b7280,
  alphaHachuresEdition: 0.28,
  alphaVoileHorsLimites: 0.08,
  espacementHachuresEditionPx: 10,
  epaisseurHachuresEditionPx: 1.6,
  alphaBordureZoneJouable: 0.32,
  epaisseurBordureZoneJouablePx: 1.5,
} as const;

export const CONFIG_TEST_ETAPE_1 = {
  carteParDefaut: 'paris' as IdentifiantCarte,
  themeParDefaut: 'creme_sauge' as IdentifiantTheme,
} as const;

export const CONFIG_ROUTES = {
  couleurAsphalte: COULEUR_ASPHALTE_ARDOISE,
  couleurAsphalteBordure: COULEUR_BORDURE_CLAIRE_ROUTE,
  couleurContourVectoriel: COULEUR_CONTOUR_VECTORIEL,
  couleurPointilles: COULEUR_POINTILLES_BLANCS,
  largeurContourExterieurPx: 26,
  largeurBordureClairePx: 23.5,
  largeurChausseePx: 20.5,
  epaisseurPointillesPx: 1.7,
  longueurTiretPointillesPx: 7.5,
  espacementTiretPointillesPx: 6.5,
  margeExtremitePointillesPx: 5.5,
  margeCarrefourPointillesPx: 11.5,
  margeRondPointPointillesPx: 22.5,
  seuilDegreCarrefour: 3,
  rayonCarrefourAsphaltePx: 10.25,
  stockInitialRoutes: STOCK_ROUTES_INITIAL,
  decalageVoieDroitePx: DEPORT_VOIE_DROITE,
  decalageOmbreRouteX: 2.5,
  decalageOmbreRouteY: 3.5,
  alphaOmbreRoute: 0.18,
  alphaRouteFantome: ALPHA_ROUTE_FANTOME,
  couleurTiretsFantome: COULEUR_TIRETS_FANTOME,
  longueurTiretFantomePx: LONGUEUR_TIRET_FANTOME_PX,
  espacementTiretFantomePx: ESPACEMENT_TIRET_FANTOME_PX,
  epaisseurTiretFantomePx: EPAISSEUR_TIRET_FANTOME_PX,
  alphaTiretsFantome: ALPHA_TIRETS_FANTOME,
} as const;

export const FACTEUR_VITESSE_FEU_VERT = 0.95;
export const ACCELERATION_VOITURE = 4.2;
export const DECELERATION_VOITURE = 8.5;
export const VITESSE_ROTATION_ANGLE = 11.0;
export const DISTANCE_SUIVI_MIN_VOITURE = 20;
export const DISTANCE_ANTICIPATION_FREINAGE = 48;
export const LARGEUR_BANDE_SUIVI = 11;
export const SEUIL_ALIGNEMENT_SUIVI = 0.88;
export const DECALAGE_LONGITUDINAL_GARAGE_MAISON_PX = 12.5;
export const DECALAGE_LATERAL_GARAGE_MAISON_PX = 5.4;
export const DECALAGE_SEUIL_ENTREE_GARAGE_PX = 22;
export const DECELERATION_MANOEUVRE_PARKING = 5.2;
export const DUREE_DEPOT_USINE = 1.4;
export const RAYON_COURBURE_VIRAGE_CASES = 0.34;
export const NB_SOUS_SEGMENTS_VIRAGE = 4;
export const SEUIL_ANGLE_VIRAGE_LISSAGE_RAD = 0.25;
export const FACTEUR_MAX_COUPE_VIRAGE = 0.45;

export const CONFIG_ENTITES = {
  voituresParMaison: VOITURES_PAR_MAISON,
  vitesseVoitureCasesParSec: 3.4,
  accelerationVoiture: ACCELERATION_VOITURE,
  decelerationVoiture: DECELERATION_VOITURE,
  vitesseRotationAngle: VITESSE_ROTATION_ANGLE,
  distanceSuiviMinCases: DISTANCE_SUIVI_MIN_VOITURE / TAILLE_CASE_PX,
  distanceAnticipationFreinageCases:
    DISTANCE_ANTICIPATION_FREINAGE / TAILLE_CASE_PX,
  largeurBandeSuiviCases: LARGEUR_BANDE_SUIVI / TAILLE_CASE_PX,
  seuilAlignementSuivi: SEUIL_ALIGNEMENT_SUIVI,
  decalageLongitudinalGarageMaisonCases:
    DECALAGE_LONGITUDINAL_GARAGE_MAISON_PX / TAILLE_CASE_PX,
  decalageLateralGarageMaisonCases:
    DECALAGE_LATERAL_GARAGE_MAISON_PX / TAILLE_CASE_PX,
  decalageSeuilEntreeGarageCases:
    DECALAGE_SEUIL_ENTREE_GARAGE_PX / TAILLE_CASE_PX,
  distanceDecelerationEntreeMaisonCases: 1.4,
  vitesseEntreeGarageMaisonCasesParSec: 1.45,
  vitesseMinAccostageGarageCasesParSec: 0.55,
  vitesseSortieReculGarageCasesParSec: 1.35,
  angleDemiTourRad: Math.PI,
  facteurAlignementSortieMaisonDebut: 0.45,
  rayonCourbureVirageCases: RAYON_COURBURE_VIRAGE_CASES,
  nbSousSegmentsVirage: NB_SOUS_SEGMENTS_VIRAGE,
  seuilAngleVirageLissageRad: SEUIL_ANGLE_VIRAGE_LISSAGE_RAD,
  facteurMaxCoupeVirage: FACTEUR_MAX_COUPE_VIRAGE,
  deportVoieAutorouteCases: DEPORT_VOIE_AUTOROUTE / TAILLE_CASE_PX,
  dureeArretUsineSec: DUREE_DEPOT_USINE,
  dureeDepotUsineSec: DUREE_DEPOT_USINE,
  dureeReposMaisonSec: DUREE_REPOS_MAISON,
  intervalleDemandeUsineSec: 6.2,
  facteurCadenceUsineNiv2: FACTEUR_CADENCE_USINE_NIV2,
  delaiPremiereDemandeSec: 1.5,
  maxDemandesParUsine: SEUIL_DEFAITE_USINE,
  maxDemandesParUsineNiveau2: SEUIL_DEFAITE_USINE_NIV2,
  facteurVitesseFeuVert: FACTEUR_VITESSE_FEU_VERT,
  seuilArriveeEtapeCases: 0.05,
  seuilDistanceNulle: 0.0001,
  rayonTrajectoireRondPointCases: 0.42,
  sensCirculationRondPoint: 1,
  nbPointsArcRondPointMin: 4,
  pasAngulaireMaxArcRondPointRad: Math.PI / 5,
  angleMinArcRondPointRad: Math.PI / 6,
  angleTourCompletRad: Math.PI * 2,
} as const;

export const CONFIG_PATHFINDING = {
  coutOrthogonal: 1,
  coutDiagonal: 1.414,
} as const;

export const NOMBRE_PLACES_PARKING_USINE = 6;
export const NOMBRE_PLACES_PARKING_USINE_NIV2 = 8;
export const NOMBRE_PLACES_PARKING_DOUBLE_USINE = 8;

export interface DecalagePlaceParking {
  readonly decalageX: number;
  readonly decalageY: number;
}

export const CONFIG_PARKING_USINE = {
  nombrePlacesSimple: NOMBRE_PLACES_PARKING_USINE,
  nombrePlacesSimpleNiveau2: NOMBRE_PLACES_PARKING_USINE_NIV2,
  nombrePlacesDouble: NOMBRE_PLACES_PARKING_DOUBLE_USINE,
  decalageYAlleeParkingCases: 0.68,
  placesSimpleDepuisOrigineCases: [
    { decalageX: 0.12, decalageY: 1.05 },
    { decalageX: 0.47, decalageY: 1.05 },
    { decalageX: 0.82, decalageY: 1.05 },
    { decalageX: 1.18, decalageY: 1.05 },
    { decalageX: 1.53, decalageY: 1.05 },
    { decalageX: 1.88, decalageY: 1.05 },
  ] as readonly DecalagePlaceParking[],
  placesSimpleNiveau2DepuisOrigineCases: [
    { decalageX: 0.06, decalageY: 1.07 },
    { decalageX: 0.33, decalageY: 1.07 },
    { decalageX: 0.6, decalageY: 1.07 },
    { decalageX: 0.87, decalageY: 1.07 },
    { decalageX: 1.13, decalageY: 1.07 },
    { decalageX: 1.4, decalageY: 1.07 },
    { decalageX: 1.67, decalageY: 1.07 },
    { decalageX: 1.94, decalageY: 1.07 },
  ] as readonly DecalagePlaceParking[],
  placesDoubleDepuisOrigineCases: [
    { decalageX: 0.12, decalageY: 1.05 },
    { decalageX: 0.51, decalageY: 1.05 },
    { decalageX: 0.9, decalageY: 1.05 },
    { decalageX: 1.29, decalageY: 1.05 },
    { decalageX: 1.71, decalageY: 1.05 },
    { decalageX: 2.1, decalageY: 1.05 },
    { decalageX: 2.49, decalageY: 1.05 },
    { decalageX: 2.88, decalageY: 1.05 },
  ] as readonly DecalagePlaceParking[],
  demiLargeurPlaceCases: 0.18,
  demiLargeurPlaceNiveau2Cases: 0.135,
  angleOrientationRad: Math.PI / 2,
  angleStationnementRad: Math.PI / 2,
  vitesseManoeuvreCasesParSec: 2.6,
  decelerationManoeuvreParking: DECELERATION_MANOEUVRE_PARKING,
  vitesseMarcheArriereCasesParSec: 1.5,
  vitesseMinApprocheCasesParSec: 0.55,
  distanceFreinagePlaceCases: 0.55,
  rayonVirageEntreePlaceCases: 0.16,
  hauteurLigneParkingPx: 20,
  margeParkingBasPx: 6,
} as const;

export const CONFIG_RENDU_ENTITES = {
  tailleMaisonPx: 26,
  rayonMaisonPx: 3.5,
  largeurAlleeMaisonPx: 12,
  largeurContourAlleeMaisonPx: 15,
  epaisseurContourVectorielPx: 2,
  couleurContourVectoriel: COULEUR_CONTOUR_VECTORIEL,
  couleurCorpsMaison: COULEUR_FOND_PRINCIPAL,
  tailleLucarneMaisonPx: 5,
  decalageLucarneMaisonPx: 4.5,
  debutParvisGaragePx: 6,
  finParvisGaragePx: 21,
  demiLargeurParvisGaragePx: 11.5,
  epaisseurLigneSeparationGaragePx: 1.4,
  alphaLigneSeparationGarage: 0.72,
  margeExterieureUsinePx: 3,
  ecartToitsDoubleUsinePx: 6,
  largeurUsinePx: LARGEUR_USINE_CASES * TAILLE_CASE_PX - 6,
  hauteurUsinePx: HAUTEUR_USINE_CASES * TAILLE_CASE_PX - 6,
  rayonUsinePx: 7,
  couleurParkingUsine: COULEUR_ASPHALTE_ARDOISE,
  couleurBordureParkingUsine: COULEUR_BORDURE_CLAIRE_ROUTE,
  couleurMarquageParking: COULEUR_POINTILLES_BLANCS,
  couleurHachuresParking: 0xffb703,
  largeurZoneHachureePx: 12,
  hauteurZoneHachureePx: 20,
  nbLignesHachuresParking: 3,
  alphaMarquageParking: 0.88,
  epaisseurMarquageParking: 1.6,
  nbColonnesPastillesUsine: 5,
  rayonPastilleDemandePx: 3.4,
  espacementPastillesPx: 11,
  hauteurToitUsinePx: 36,
  hauteurExtensionGaucheUsinePx: 14,
  ratioLargeurExtensionGaucheUsine: 0.34,
  nbDentsShedUsine: 3,
  profondeurDentShedPx: 7,
  rayonBaseChemineePx: 6.5,
  rayonSommetChemineePx: 4.5,
  rayonBoucheChemineePx: 2.6,
  decalageChemineeXFacteur: 0.78,
  decalageChemineeYFacteur: 0.38,
  largeurFenetreUsinePx: 7,
  hauteurFenetreUsinePx: 4,
  espacementFenetreUsinePx: 10,
  margeFenetreBasToitPx: 8,
  longueurVoiturePx: 15,
  largeurVoiturePx: 9.2,
  rayonVoiturePx: 4.5,
  epaisseurContourVoiturePx: 1.5,
  decalageOmbreEntiteX: 3,
  decalageOmbreEntiteY: 4,
  alphaOmbreEntite: 0.24,
  couleurPareBriseVoiture: COULEUR_CONTOUR_VECTORIEL,
  alphaPareBriseVoiture: 0.82,
  margePastillesHautPx: 11,
  diviseurMoitie: 2,
  diviseurTiers: 3,
  diviseurQuart: 4,
  decalageAlleeFacteur: 0.45,
  decalagePareBriseX: 2.8,
  largeurPareBrisePx: 3.6,
  hauteurPareBrisePx: 6.2,
  decalageLunetteArriereX: -3.6,
  largeurLunetteArrierePx: 2.2,
  hauteurLunetteArrierePx: 5.4,
  rayonPareBrisePx: 1.4,
  surplusHauteurToitNiveau2Px: 7,
  extensionLargeurVisuelleNiveau2Px: 2,
  extensionHauteurVisuelleNiveau2Px: 2,
  profondeurOuvertureAccesParkingPx: 8,
  espacementPastillesNiveau2Px: 9.5,
  margePastillesHautNiveau2Px: 8.5,
  hauteurModuleSecondaireNiveau2Px: 10,
  ratioLargeurModuleSecondaireNiveau2: 0.56,
  decalageSecondeChemineeXFacteur: 0.56,
  margeBandeauNiveau2Px: 4,
  hauteurBandeauNiveau2Px: 3,
  epaisseurBordureAccesNiveau2Px: 2.6,
  hauteurBandeAccesNiveau2Px: 4,
  margeBordureInterneParkingNiv2Px: 2.5,
  ratioLargeurAileDroiteL: 0.16,
  hauteurAileDroiteLNiveau2Px: 26,
  ratioLargeurTerrasseHauteNiv2: 0.72,
  margeTerrasseHauteNiv2Px: 4,
  hauteurTerrasseBasseNiv2Px: 14,
  nbPuitsLumiereNiveau2: 3,
  largeurPuitsLumiereNiv2Px: 11,
  hauteurPuitsLumiereNiv2Px: 5.5,
  espacementPuitsLumiereNiv2Px: 15,
  margeBasPuitsLumiereNiv2Px: 9,
  decalageInclinaisonPuitsLumierePx: 3,
  tailleCaissonVentilationNiv2Px: 13,
  margeCaissonVentilationNiv2Px: 6,
  rayonHeliceVentilationNiv2Px: 4.2,
  ecartDoubleChemineeNiv2Px: 12,
  epaisseurLisereChemineeNiv2Px: 2,
  margeEmbaseChemineesNiv2Px: 4,
  couleurPuitsLumiereNiv2: COULEUR_FOND_PRINCIPAL,
  alphaPuitsLumiereNiv2: 0.88,
  decalageSommetChemineeYPx: 2,
} as const;

export const CONFIG_ALERTE_USINE = {
  seuilAlerteDemandes: SEUIL_ALERTE_SATURATION_USINE,
  seuilCritiqueDemandes: 8,
  seuilAlerteDemandesNiveau2: SEUIL_ALERTE_SATURATION_USINE_NIV2,
  seuilCritiqueDemandesNiveau2: SEUIL_CRITIQUE_SATURATION_USINE_NIV2,
  couleurAlerteOrange: 0xff6b00,
  couleurAlerteCritique: 0xff1493,
  couleurPointExclamation: 0xffffff,
  rayonBadgeAlertePx: 11.5,
  decalageYBadgeAuDessusUsinePx: 16,
  vitessePulsationBaseRadSec: 5.5,
  pasAccelerationPulsationParDemande: 2.2,
  amplitudePulsationBadge: 0.14,
  rayonHaloMinPx: 14,
  rayonHaloMaxPx: 28,
  pasRayonHaloParDemandePx: 4,
  alphaHaloBase: 0.24,
  pasAlphaHaloParDemande: 0.11,
  epaisseurHaloPx: 2.8,
  demiLargeurBarreExclamationPx: 1.5,
  hauteurBarreExclamationPx: 8,
  decalageYBarreExclamationPx: -5.2,
  rayonPointExclamationPx: 1.6,
  decalageYPointExclamationPx: 4.6,
  facteurDemiOndeSinus: 0.5,
} as const;

export const CONFIG_ANIMATION_DEFAITE = {
  dureeSec: DUREE_ANIMATION_DEFAITE,
  zoomCible: ZOOM_CIBLE_ANIMATION_DEFAITE,
  couleurAnneau: 0xff1493,
  rayonAnneauMinCases: 1.75,
  rayonAnneauMaxCases: 2.25,
  epaisseurAnneauPx: 4.5,
  alphaAnneauBase: 0.85,
  vitessePulsationAnneauRadSec: 6.0,
  seuilMoitieCourbeEase: 0.5,
  facteurCubiqueEase: 4,
  diviseurCubiqueEase: 2,
  facteurFinCubiqueEase: 2,
  puissanceCubiqueEase: 3,
} as const;

export const CONFIG_DEMO_ETAPE_2 = {
  carteDemo: 'paris' as IdentifiantCarte,
  themeDemo: 'creme_sauge' as IdentifiantTheme,
  paireCyan: {
    maison: { x: 6, y: 6 },
    sortieMaison: { x: 7, y: 6 },
    usine: { x: 22, y: 9 },
    sortieUsine: { x: 21, y: 9 },
    route: [
      { x: 7, y: 6 },
      { x: 8, y: 6 },
      { x: 9, y: 7 },
      { x: 10, y: 8 },
      { x: 11, y: 8 },
      { x: 12, y: 8 },
      { x: 13, y: 8 },
      { x: 14, y: 9 },
      { x: 15, y: 9 },
      { x: 16, y: 9 },
      { x: 17, y: 9 },
      { x: 18, y: 9 },
      { x: 19, y: 9 },
      { x: 20, y: 9 },
      { x: 21, y: 9 },
    ],
  },
  paireCorail: {
    maison: { x: 9, y: 22 },
    sortieMaison: { x: 10, y: 22 },
    usine: { x: 24, y: 21 },
    sortieUsine: { x: 23, y: 21 },
    route: [
      { x: 10, y: 22 },
      { x: 11, y: 22 },
      { x: 12, y: 21 },
      { x: 13, y: 20 },
      { x: 14, y: 20 },
      { x: 15, y: 20 },
      { x: 16, y: 20 },
      { x: 17, y: 21 },
      { x: 18, y: 22 },
      { x: 19, y: 22 },
      { x: 20, y: 22 },
      { x: 21, y: 22 },
      { x: 22, y: 21 },
      { x: 23, y: 21 },
    ],
  },
} as const;
