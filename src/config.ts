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

export type TypeCase =
  | typeof CASE_VIDE
  | typeof CASE_EAU
  | typeof CASE_MONTAGNE
  | typeof CASE_ROUTE
  | typeof CASE_MAISON
  | typeof CASE_USINE
  | typeof CASE_RESERVEE_USINE
  | typeof CASE_PONT
  | typeof CASE_TUNNEL;

export type CouleurReseau =
  | 'cyan'
  | 'corail'
  | 'jaune_pastel'
  | 'vert_menthe'
  | 'violet_doux'
  | 'orange';

export interface DefinitionCouleurReseau {
  readonly principal: number;
  readonly fonce: number;
  readonly nom: string;
}

export const COULEURS_RESEAU: Record<CouleurReseau, DefinitionCouleurReseau> = {
  cyan: { principal: 0x5bc0be, fonce: 0x3f9e9c, nom: 'Cyan' },
  corail: { principal: 0xf27d72, fonce: 0xd65f54, nom: 'Corail' },
  jaune_pastel: { principal: 0xf4cf6a, fonce: 0xd9b24c, nom: 'Jaune Pastel' },
  vert_menthe: { principal: 0x76cfa6, fonce: 0x57b088, nom: 'Vert Menthe' },
  violet_doux: { principal: 0xa68dd9, fonce: 0x876dbe, nom: 'Violet Doux' },
  orange: { principal: 0xf4a261, fonce: 0xd98443, nom: 'Orange' },
};

export type IdentifiantTheme = 'creme_sauge' | 'corail_lagon' | 'mode_nuit';

export type IdentifiantCarte = 'orleans' | 'zurich' | 'manila' | 'rio_de_janeiro';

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
    nom: 'Crème & Sauge',
    fondExterieur: 0xf4efe6,
    fondExterieurCss: '#F4EFE6',
    fondTerrain: 0xeae4d3,
    ligneGrille: 0xdfd8c5,
    alphaLigneGrille: 0.55,
    eau: 0x93c5c3,
    eauProfonde: 0x7eb3b1,
    montagne: 0xb5c4a1,
    montagneSommet: 0xa0b18b,
    ombrePortee: 0x4a463b,
    alphaOmbrePortee: 0.14,
    vignettageCouleur: 0x3e3a30,
    alphaVignettage: 0.12,
  },
  corail_lagon: {
    id: 'corail_lagon',
    nom: 'Corail & Lagon',
    fondExterieur: 0xfdf6ec,
    fondExterieurCss: '#FDF6EC',
    fondTerrain: 0xf5e9d8,
    ligneGrille: 0xe8d7c1,
    alphaLigneGrille: 0.5,
    eau: 0x7ed0ce,
    eauProfonde: 0x64beb9,
    montagne: 0xf29f8f,
    montagneSommet: 0xe58876,
    ombrePortee: 0x593a34,
    alphaOmbrePortee: 0.14,
    vignettageCouleur: 0x4d322b,
    alphaVignettage: 0.11,
  },
  mode_nuit: {
    id: 'mode_nuit',
    nom: 'Mode Nuit',
    fondExterieur: 0x1b222c,
    fondExterieurCss: '#1B222C',
    fondTerrain: 0x242d3a,
    ligneGrille: 0x313c4d,
    alphaLigneGrille: 0.55,
    eau: 0x3b6687,
    eauProfonde: 0x2e5370,
    montagne: 0x555e73,
    montagneSommet: 0x667087,
    ombrePortee: 0x0b0e14,
    alphaOmbrePortee: 0.32,
    vignettageCouleur: 0x090c11,
    alphaVignettage: 0.28,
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

export interface DefinitionCarte {
  readonly id: IdentifiantCarte;
  readonly nom: string;
  readonly description: string;
  readonly couleurEnteteCss: string;
  readonly themeParDefaut: IdentifiantTheme;
  readonly variantesThemes: readonly [
    IdentifiantTheme,
    IdentifiantTheme,
    IdentifiantTheme,
  ];
  readonly rivieres: readonly ParametresRiviereSinus[];
  readonly bassins: readonly ParametresBassin[];
  readonly massifs: readonly ParametresMassif[];
}

export const ORDRE_CARTES_CARROUSEL: readonly IdentifiantCarte[] = [
  'orleans',
  'zurich',
  'manila',
  'rio_de_janeiro',
];

export const ORDRE_COULEURS_RESEAU: readonly CouleurReseau[] = [
  'cyan',
  'corail',
  'jaune_pastel',
  'vert_menthe',
  'violet_doux',
  'orange',
];

export const CARTES_DISPONIBLES: Record<IdentifiantCarte, DefinitionCarte> = {
  orleans: {
    id: 'orleans',
    nom: 'Orléans',
    description:
      'Franchissez la courbe majestueuse de la Loire pour relier les deux rives en pleine expansion.',
    couleurEnteteCss: '#7EB3B1',
    themeParDefaut: 'creme_sauge',
    variantesThemes: ['creme_sauge', 'mode_nuit', 'corail_lagon'],
    rivieres: [
      {
        axe: 'horizontal',
        positionBase: 14.5,
        amplitude: 2.6,
        frequence: 0.22,
        phase: 0.4,
        demiLargeur: 1.5,
        debut: 0,
        fin: 29,
      },
    ],
    bassins: [],
    massifs: [
      {
        centreX: 24,
        centreY: 5,
        rayonX: 3.4,
        rayonY: 2.5,
        facteurOndulation: 0.22,
        phase: 0.5,
      },
      {
        centreX: 5,
        centreY: 24,
        rayonX: 3.0,
        rayonY: 2.4,
        facteurOndulation: 0.18,
        phase: 1.7,
      },
    ],
  },
  zurich: {
    id: 'zurich',
    nom: 'Zurich',
    description:
      'Naviguez entre les rives de la Limmat, le lac au sud et les contreforts alpins.',
    couleurEnteteCss: '#8FA98F',
    themeParDefaut: 'creme_sauge',
    variantesThemes: ['creme_sauge', 'mode_nuit', 'corail_lagon'],
    rivieres: [
      {
        axe: 'vertical',
        positionBase: 15.5,
        amplitude: 2.2,
        frequence: 0.25,
        phase: 1.1,
        demiLargeur: 1.3,
        debut: 0,
        fin: 22,
      },
    ],
    bassins: [
      {
        centreX: 19,
        centreY: 25,
        rayonX: 5.5,
        rayonY: 3.8,
      },
    ],
    massifs: [
      {
        centreX: 4,
        centreY: 6,
        rayonX: 3.6,
        rayonY: 3.2,
        facteurOndulation: 0.25,
        phase: 0.2,
      },
      {
        centreX: 25,
        centreY: 11,
        rayonX: 3.2,
        rayonY: 3.8,
        facteurOndulation: 0.2,
        phase: 2.1,
      },
    ],
  },
  manila: {
    id: 'manila',
    nom: 'Manila',
    description:
      'Organisez un réseau dense autour de la baie et du fleuve Pasig malgré les reliefs côtiers.',
    couleurEnteteCss: '#E58876',
    themeParDefaut: 'corail_lagon',
    variantesThemes: ['corail_lagon', 'mode_nuit', 'creme_sauge'],
    rivieres: [
      {
        axe: 'horizontal',
        positionBase: 15.0,
        amplitude: 3.1,
        frequence: 0.26,
        phase: 0.9,
        demiLargeur: 1.4,
        debut: 5,
        fin: 29,
      },
    ],
    bassins: [
      {
        centreX: 2,
        centreY: 15,
        rayonX: 4.5,
        rayonY: 7.5,
      },
    ],
    massifs: [
      {
        centreX: 23,
        centreY: 6,
        rayonX: 3.2,
        rayonY: 2.6,
        facteurOndulation: 0.2,
        phase: 1.3,
      },
      {
        centreX: 22,
        centreY: 24,
        rayonX: 3.8,
        rayonY: 2.8,
        facteurOndulation: 0.24,
        phase: 0.7,
      },
    ],
  },
  rio_de_janeiro: {
    id: 'rio_de_janeiro',
    nom: 'Rio de Janeiro',
    description:
      'Contournez les célèbres pains de sucre ou percez des tunnels face à la baie de Guanabara.',
    couleurEnteteCss: '#64BEB9',
    themeParDefaut: 'corail_lagon',
    variantesThemes: ['corail_lagon', 'mode_nuit', 'creme_sauge'],
    rivieres: [],
    bassins: [
      {
        centreX: 26,
        centreY: 20,
        rayonX: 6.5,
        rayonY: 8.5,
      },
      {
        centreX: 16,
        centreY: 27,
        rayonX: 7.5,
        rayonY: 3.2,
      },
    ],
    massifs: [
      {
        centreX: 8,
        centreY: 8,
        rayonX: 4.0,
        rayonY: 3.4,
        facteurOndulation: 0.26,
        phase: 0.4,
      },
      {
        centreX: 17,
        centreY: 14,
        rayonX: 2.8,
        rayonY: 2.8,
        facteurOndulation: 0.15,
        phase: 1.9,
      },
      {
        centreX: 7,
        centreY: 21,
        rayonX: 3.2,
        rayonY: 2.6,
        facteurOndulation: 0.22,
        phase: 2.6,
      },
    ],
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
export const MODE_EDITION_INITIAL = false;

export const CONFIG_CONTROLES = {
  toucheModeEdition: TOUCHE_MODE_EDITION,
  modeEditionInitial: MODE_EDITION_INITIAL,
  toucheOutilRoute: 'Digit1',
  toucheOutilFeu: 'Digit2',
  toucheOutilRondPoint: 'Digit3',
  toucheOutilAutoroute: 'Digit4',
  toucheOutilGomme: 'Digit5',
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
export const SEUIL_DEFAITE_USINE = 10;
export const LARGEUR_USINE_CASES = 3;
export const HAUTEUR_USINE_CASES = 2;
export const LARGEUR_DOUBLE_USINE_CASES = 4;
export const HAUTEUR_DOUBLE_USINE_CASES = 2;
export const PROBABILITE_DOUBLE_USINE = 0.15;
export const INTERVALLE_SPAWN_INITIAL = 34.0;
export const ZONE_VISIBLE_INITIALE = 9;
export const RAYON_SPAWN_INITIAL = 3;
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

export const ROUTES_BONUS_LOT_PONT = 15;
export const ROUTES_BONUS_LOT_TUNNEL = 15;
export const ROUTES_BONUS_LOT_FEU = 20;
export const ROUTES_BONUS_LOT_ROND_POINT = 15;
export const ROUTES_BONUS_LOT_AUTOROUTE = 10;

export const QUANTITE_BONUS_PONT = 1;
export const QUANTITE_BONUS_TUNNEL = 1;
export const QUANTITE_BONUS_FEU = 2;
export const QUANTITE_BONUS_ROND_POINT = 1;
export const QUANTITE_BONUS_AUTOROUTE = 1;

export const CONFIG_PROGRESSION = {
  intervalleSpawnInitialSec: INTERVALLE_SPAWN_INITIAL,
  facteurAccelerationSpawnDebut: 0.96,
  facteurAccelerationSpawn: 0.94,
  intervalleSpawnMinSec: 9.0,
  probabiliteNouvelleUsine: 0.28,
  probabiliteDoubleUsine: PROBABILITE_DOUBLE_USINE,
  nbMaxUsines: 8,
  nbMaxMaisons: 28,
  zoneVisibleInitialeCases: ZONE_VISIBLE_INITIALE,
  zoneVisibleMaxCases: TAILLE_GRILLE,
  rayonSpawnInitialCases: RAYON_SPAWN_INITIAL,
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
  distanceMinEntreUsinesCases: 4,
  distanceMinMaisonUsineCases: 2,
  nbMaxTentativesPlacement: 140,
  margeBordGrilleSpawn: 2,
  margeVisibleAutourSpawnCases: 3,
} as const;

export const BONUS_PRIORITAIRES_TRAFIC: readonly TypeBonusHebdomadaire[] = [
  'ROND_POINT',
  'FEU_CIRCULATION',
];

export const CONFIG_TEMPS_ET_RECOMPENSES = {
  dureeJourneeSec: 6.5,
  joursSemaine: ['LUN', 'MAR', 'MER', 'JEU', 'VEN', 'SAM', 'DIM'] as const,
  nbOffresParLundi: 2,
  probabiliteInversionOrdrePrioritaire: 0.5,
  bonusPrioritairesTrafic: BONUS_PRIORITAIRES_TRAFIC,
  offresHebdomadaires: [
    {
      id: 'lot_pont',
      titre: '1 Pont + 15 Routes',
      description: 'Permet de franchir les rivières et bras de mer.',
      routesBonus: ROUTES_BONUS_LOT_PONT,
      typeBonus: 'PONT',
      quantiteBonus: QUANTITE_BONUS_PONT,
    },
    {
      id: 'lot_tunnel',
      titre: '1 Tunnel + 15 Routes',
      description: 'Permet de traverser les massifs montagneux.',
      routesBonus: ROUTES_BONUS_LOT_TUNNEL,
      typeBonus: 'TUNNEL',
      quantiteBonus: QUANTITE_BONUS_TUNNEL,
    },
    {
      id: 'lot_feu',
      titre: '2 Feux + 20 Routes',
      description: 'Régule les carrefours à fort trafic.',
      routesBonus: ROUTES_BONUS_LOT_FEU,
      typeBonus: 'FEU_CIRCULATION',
      quantiteBonus: QUANTITE_BONUS_FEU,
    },
    {
      id: 'lot_rond_point',
      titre: '1 Rond-point + 15 Routes',
      description: 'Fluidifie les croisements sans arrêt.',
      routesBonus: ROUTES_BONUS_LOT_ROND_POINT,
      typeBonus: 'ROND_POINT',
      quantiteBonus: QUANTITE_BONUS_ROND_POINT,
    },
    {
      id: 'lot_autoroute',
      titre: '1 Autoroute + 10 Routes',
      description: 'Liaison rapide point-à-point au-dessus de la ville.',
      routesBonus: ROUTES_BONUS_LOT_AUTOROUTE,
      typeBonus: 'AUTOROUTE',
      quantiteBonus: QUANTITE_BONUS_AUTOROUTE,
    },
  ] as readonly OffreHebdomadaire[],
} as const;

export const CONFIG_SAUVEGARDE = {
  cleLocalStorage: 'mini_motorways_meilleurs_scores_v1',
} as const;

export const CONFIG_APERCU_CARTE = {
  tailleCanvasApercuPx: 140,
  decalageOmbreMontagnePx: 2,
  degresTourComplet: 360,
  hexPrefixeLongueur: 6,
  baseHexadecimale: 16,
} as const;

export const STOCK_PONTS_INITIAL = 0;
export const STOCK_TUNNELS_INITIAL = 0;
export const STOCK_FEUX_INITIAL = 0;
export const STOCK_RONDS_POINTS_INITIAL = 0;
export const STOCK_AUTOROUTES_INITIAL = 0;

export const CONFIG_INFRASTRUCTURES = {
  stockInitialPonts: STOCK_PONTS_INITIAL,
  stockInitialTunnels: STOCK_TUNNELS_INITIAL,
  stockInitialFeux: STOCK_FEUX_INITIAL,
  stockInitialRondsPoints: STOCK_RONDS_POINTS_INITIAL,
  stockInitialAutoroutes: STOCK_AUTOROUTES_INITIAL,
  dureeCycleFeuSec: 5.0,
  distanceArretFeuCases: 0.65,
  multiplicateurVitesseAutoroute: 2.0,
  coutAutorouteAStarParCase: 0.45,
} as const;

export const CONFIG_RENDU_INFRASTRUCTURES = {
  couleurTablierPont: 0xc2b29b,
  couleurRambardePont: 0x8f7e68,
  largeurPontPx: 26,
  epaisseurRambardePx: 2.5,
  decalageRambardePx: 12,
  couleurPortailTunnel: 0x7d8491,
  couleurEntreeTunnel: 0x2c323b,
  rayonTunnelPx: 14,
  rayonEntreeTunnelPx: 9,
  couleurBoitierFeu: 0x2f3640,
  couleurFeuVert: 0x58d68d,
  couleurFeuRouge: 0xec7063,
  rayonBoitierFeuPx: 8,
  rayonPastilleFeuPx: 2.6,
  decalagePastilleFeuPx: 3.4,
  rayonRondPointPx: 20,
  rayonIlotRondPointPx: 8,
  couleurIlotRondPoint: 0xeae4d3,
  couleurBordureIlotRondPoint: 0x545d6a,
  couleurAutoroute: 0xf6d57a,
  couleurBordureAutoroute: 0xd9b24c,
  largeurAutoroutePx: 14,
  largeurBordureAutoroutePx: 18,
  decalageOmbreAutorouteX: 4,
  decalageOmbreAutorouteY: 8,
  alphaOmbreAutoroute: 0.18,
  hauteurArcheAutoroutePx: 70,
  facteurHauteurArcheDistance: 0.22,
  rayonBadgeAutoroutePx: 11,
  couleurBadgeAutoroute: 0xd9b24c,
  couleurTexteBadgeAutoroute: 0xffffff,
  taillePoliceBadgeAutoroutePx: 12,
  facteurPointMilieuBezier: 0.5,
  facteurSommetArcheBezier: 0.25,
} as const;

export const CONFIG_RENDU = {
  epaisseurLigneGrille: 1,
  diviseurDemiCase: 2,
  echelleRayonEau: 0.56,
  echelleRayonMontagne: 0.55,
  echelleBordureProfondeEau: 0.72,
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
} as const;

export const CONFIG_TEST_ETAPE_1 = {
  carteParDefaut: 'orleans' as IdentifiantCarte,
  themeParDefaut: 'creme_sauge' as IdentifiantTheme,
} as const;

export const CONFIG_ROUTES = {
  couleurAsphalte: 0x545d6a,
  couleurAsphalteBordure: 0x454d58,
  largeurChausseePx: 22,
  stockInitialRoutes: 30,
  decalageVoieDroitePx: 5.5,
  decalageOmbreRouteX: 2,
  decalageOmbreRouteY: 3,
  alphaOmbreRoute: 0.16,
} as const;

export const CONFIG_ENTITES = {
  voituresParMaison: 2,
  vitesseVoitureCasesParSec: 3.4,
  dureeArretUsineSec: 1.5,
  dureeReposMaisonSec: DUREE_REPOS_MAISON,
  intervalleDemandeUsineSec: 6.2,
  delaiPremiereDemandeSec: 1.5,
  maxDemandesParUsine: SEUIL_DEFAITE_USINE,
  distanceDetectionTraficCases: 0.75,
  distanceArretTraficCases: 0.42,
  facteurRalentissementTrafic: 0.35,
  seuilMemeSensProduitScalaire: 0.5,
  seuilArriveeEtapeCases: 0.05,
  seuilDistanceNulle: 0.0001,
} as const;

export const CONFIG_PATHFINDING = {
  coutOrthogonal: 1,
  coutDiagonal: 1.414,
} as const;

export const NOMBRE_PLACES_PARKING_USINE = 6;
export const NOMBRE_PLACES_PARKING_DOUBLE_USINE = 8;

export interface DecalagePlaceParking {
  readonly decalageX: number;
  readonly decalageY: number;
}

export const CONFIG_PARKING_USINE = {
  nombrePlacesSimple: NOMBRE_PLACES_PARKING_USINE,
  nombrePlacesDouble: NOMBRE_PLACES_PARKING_DOUBLE_USINE,
  placesSimpleDepuisOrigineCases: [
    { decalageX: -0.05, decalageY: 1.05 },
    { decalageX: 0.37, decalageY: 1.05 },
    { decalageX: 0.79, decalageY: 1.05 },
    { decalageX: 1.21, decalageY: 1.05 },
    { decalageX: 1.63, decalageY: 1.05 },
    { decalageX: 2.05, decalageY: 1.05 },
  ] as readonly DecalagePlaceParking[],
  placesDoubleDepuisOrigineCases: [
    { decalageX: 0.03, decalageY: 1.05 },
    { decalageX: 0.45, decalageY: 1.05 },
    { decalageX: 0.87, decalageY: 1.05 },
    { decalageX: 1.29, decalageY: 1.05 },
    { decalageX: 1.71, decalageY: 1.05 },
    { decalageX: 2.13, decalageY: 1.05 },
    { decalageX: 2.55, decalageY: 1.05 },
    { decalageX: 2.97, decalageY: 1.05 },
  ] as readonly DecalagePlaceParking[],
  demiLargeurPlaceCases: 0.21,
  angleOrientationRad: -Math.PI / 2,
  vitesseManoeuvreCasesParSec: 2.4,
  hauteurLigneParkingPx: 22,
  margeParkingBasPx: 6,
} as const;

export const CONFIG_RENDU_ENTITES = {
  tailleMaisonPx: 24,
  rayonMaisonPx: 5,
  largeurAlleeMaisonPx: 10,
  couleurCorpsMaison: 0xffffff,
  margeExterieureUsinePx: 3,
  ecartToitsDoubleUsinePx: 6,
  largeurUsinePx: LARGEUR_USINE_CASES * TAILLE_CASE_PX - 6,
  hauteurUsinePx: HAUTEUR_USINE_CASES * TAILLE_CASE_PX - 6,
  rayonUsinePx: 8,
  couleurParkingUsine: 0x4a525e,
  couleurMarquageParking: 0xffffff,
  alphaMarquageParking: 0.75,
  epaisseurMarquageParking: 1.5,
  nbColonnesPastillesUsine: 5,
  rayonPastilleDemandePx: 3.2,
  espacementPastillesPx: 11,
  hauteurToitUsinePx: 32,
  longueurVoiturePx: 13,
  largeurVoiturePx: 8,
  rayonVoiturePx: 3,
  decalageOmbreEntiteX: 2.5,
  decalageOmbreEntiteY: 3.5,
  alphaOmbreEntite: 0.22,
  couleurPareBriseVoiture: 0x2f3640,
  alphaPareBriseVoiture: 0.45,
  margePastillesHautPx: 10,
  diviseurMoitie: 2,
  diviseurQuart: 4,
  decalageAlleeFacteur: 0.42,
  decalagePareBriseX: 2.5,
  largeurPareBrisePx: 3.5,
  hauteurPareBrisePx: 5.5,
  rayonPareBrisePx: 1,
} as const;

export const CONFIG_DEMO_ETAPE_2 = {
  carteDemo: 'orleans' as IdentifiantCarte,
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
