import type {
  AiDifficulty,
  AiDifficultyConfig,
  DailyTwist,
  DailyTwistId,
  DiagramDefinition,
  SharpenerColor,
  SubjectInfo,
} from './types';

export const LOGICAL_W = 860;
export const LOGICAL_H = 600;
export const FIXED_DT = 1 / 60;

export const PHYSICS_SUBSTEPS = 2;
export const FRICTION_PAPER_WET = 0.984;
export const FRICTION_PAPER_DRY = 0.925;
export const FRICTION_DESK = 0.955;

export const RESTITUTION_RULER = 0.28;
export const RESTITUTION_ERASER = 0.92;

export const SPINE_BASE_HALF_WIDTH = 18;
export const SPINE_DEEP_HALF_WIDTH = 30;
export const SPINE_DEEP_FACTOR = 1.85;

export const BOOK = {
  x: 78,
  y: 34,
  w: 704,
  h: 416,
  spineX: 430,
  leftPageX: 78,
  rightPageX: 430,
  pageW: 352,
} as const;

export const LAUNCH = {
  y: 522,
  minX: BOOK.x + 36,
  maxX: BOOK.x + BOOK.w - 36,
  zoneTop: 454,
  maxPull: 128,
  minPull: 14,
  powerScale: 0.35,
} as const;

export const LAUNCH_Y = LAUNCH.y;
export const DEFAULT_SPAWN_X = BOOK.spineX;

// Keep false if the human player always launches from a fixed X spot.
// Flip to true ONLY if human players can also drag/slide their sharpener along the bottom rail.
export const ALLOW_RAIL_SLIDE = false;
export const LAUNCH_RAIL_MIN_X = LAUNCH.minX;
export const LAUNCH_RAIL_MAX_X = LAUNCH.maxX;

export const CANCEL_SHOT_DEADZONE_PX = 14;

export const CUTTER_RADIUS = 16;

export const CUTTER_SIZE = {
  w: 38,
  h: 24,
  hitRadius: CUTTER_RADIUS,
} as const;

/**
 * Linear scale (~sqrt(0.55) ≈ 0.742) producing an inner 55%-area Direct Hit bullseye core.
 */
export const DIRECT_CORE_LINEAR_RATIO = 0.742;

export const AI_DIFFICULTY_ORDER: readonly AiDifficulty[] = ['easy', 'mid', 'hard'];

export const AI_DIFFICULTIES: Record<AiDifficulty, AiDifficultyConfig> = {
  easy: {
    id: 'easy',
    personaName: 'Front Bencher',
    badge: '📖 EASY',
    shortLabel: 'Front Bencher',
    description: 'Straight shots only, gets distracted after 1 hit, mostly edge touches',
    baseHitRate: 0.38,
    directShare: 0.08,
    consecutiveHitCap: 1,
    typicalScoreRange: '4–6 pts',
    jitter: 0.085,
    allowBankShots: false,
    candidateBudget: 32,
    targetHitRate: '~38%',
  },
  mid: {
    id: 'mid',
    personaName: 'Class Topper',
    badge: '📐 MID',
    shortLabel: 'Class Topper',
    description: 'Uses basic bank shots, overthinks after 2 hits in a row',
    baseHitRate: 0.58,
    directShare: 0.22,
    consecutiveHitCap: 2,
    typicalScoreRange: '8–11 pts',
    jitter: 0.045,
    allowBankShots: true,
    candidateBudget: 40,
    targetHitRate: '~58%',
  },
  hard: {
    id: 'hard',
    personaName: 'Backbencher',
    badge: '👑 HARD',
    shortLabel: 'Backbencher',
    description: 'Full backboard & wet-skid reads, gets cocky after 3 hits',
    baseHitRate: 0.76,
    directShare: 0.44,
    consecutiveHitCap: 3,
    typicalScoreRange: '12–15 pts',
    jitter: 0.018,
    allowBankShots: true,
    candidateBudget: 48,
    targetHitRate: '~76%',
  },
};

export const AI_PERSONAS = AI_DIFFICULTIES;

export const DAILY_TWISTS: Record<DailyTwistId, DailyTwist> = {
  'water-stain': {
    id: 'water-stain',
    rotationDay: 0,
    title: 'Water Stain Period',
    shortBadge: '💧 Water Stain Period',
    rule: 'Wet paper patches spawn starting Page 3; reduced friction rewards soft flicks and rubber backstops.',
  },
  'angled-ruler': {
    id: 'angled-ruler',
    rotationDay: 1,
    title: 'Geometry Scale Period',
    shortBadge: '📐 Geometry Scale Period',
    rule: 'Diagonal wooden scales and side bank rubbers appear earlier across the spread.',
  },
  'deep-spine': {
    id: 'deep-spine',
    rotationDay: 2,
    title: 'Heavy Spine Period',
    shortBadge: '📖 Heavy Spine Period',
    rule: 'Center binding crease doubles in pull strength (1.85x), bending cross-page trajectories.',
  },
  'exam-backboard': {
    id: 'exam-backboard',
    rotationDay: 3,
    title: 'Topper Exam Period',
    shortBadge: '👑 Topper Exam Period',
    rule: 'Scale-shield + rubber backboard puzzles dominate; Direct Hits award +3 pts instead of +2.',
  },
};

export const DAILY_TWIST_ROTATION: readonly DailyTwistId[] = [
  'water-stain',
  'angled-ruler',
  'deep-spine',
  'exam-backboard',
];

export const SHARPENER_COLORS: SharpenerColor[] = [
  { id: 'red', name: 'Crimson', main: '#d9483b', light: '#ef6e62', dark: '#9e2b21', ink: '#b9382c' },
  { id: 'blue', name: 'Cobalt', main: '#2c64b5', light: '#5389d8', dark: '#1d447f', ink: '#27589c' },
  { id: 'yellow', name: 'Mustard', main: '#d89a23', light: '#f1be51', dark: '#9e6b10', ink: '#b67811' },
  { id: 'mint', name: 'Mint', main: '#369476', light: '#5cc1a0', dark: '#226650', ink: '#28765c' },
];

export const SUBJECTS: SubjectInfo[] = [
  { name: 'Science Textbook', header: 'CHAPTER 4 • NATURAL SCIENCES', coverTint: '#365445', coverSpine: '#243a2f' },
  { name: 'Physics Textbook', header: 'CHAPTER 2 • LIGHT & MOTION', coverTint: '#324861', coverSpine: '#203144' },
  { name: 'Geography Textbook', header: 'CHAPTER 7 • EARTH & MAPS', coverTint: '#594433', coverSpine: '#3d2d20' },
  { name: 'Biology Textbook', header: 'CHAPTER 5 • LIVING WORLD', coverTint: '#3d5a3b', coverSpine: '#283d27' },
  { name: 'Astronomy Textbook', header: 'CHAPTER 9 • SOLAR SYSTEM', coverTint: '#343b59', coverSpine: '#22273c' },
  { name: 'Chemistry Textbook', header: 'CHAPTER 3 • LAB & MATTER', coverTint: '#5b3943', coverSpine: '#3d242c' },
  { name: 'Geometry Textbook', header: 'CHAPTER 6 • SHAPES & SPACE', coverTint: '#48495c', coverSpine: '#2e2f3d' },
];

export const DIAGRAMS_CATALOG: DiagramDefinition[] = [
  { id: 'volcano', shortName: 'Volcano', label: 'Fig. 1 — Stratovolcano', marginNote: 'imp. for exam!' },
  { id: 'saturn', shortName: 'Saturn', label: 'Fig. 2 — Ringed Planet', marginNote: 'ice & rock rings' },
  { id: 'microscope', shortName: 'Microscope', label: 'Fig. 3 — Optical Microscope', marginNote: 'adjust focus knob' },
  { id: 'flask', shortName: 'Conical Flask', label: 'Fig. 4 — Conical Flask', marginNote: 'titration lab' },
  { id: 'frog', shortName: 'Frog Diagram', label: 'Fig. 5 — Amphibian Study', marginNote: 'ch. 5 biology' },
  { id: 'leaf', shortName: 'Leaf Venation', label: 'Fig. 6 — Leaf Venation', marginNote: 'reticulate veins' },
  { id: 'atom', shortName: 'Atom Model', label: 'Fig. 7 — Bohr Atom Model', marginNote: 'valence shell!' },
  { id: 'prism', shortName: 'Light Prism', label: 'Fig. 8 — Light Dispersion', marginNote: 'VIBGYOR beam' },
  { id: 'amoeba', shortName: 'Amoeba', label: 'Fig. 9 — Amoeba under Lens', marginNote: 'pseudopodia' },
  { id: 'compass', shortName: 'Compass Rose', label: 'Fig. 10 — Compass Rose', marginNote: 'magnetic north' },
  { id: 'rocket', shortName: 'Rocket', label: 'Fig. 11 — Two-Stage Rocket', marginNote: 'escape velocity' },
  { id: 'pyramid', shortName: 'Pyramid', label: 'Fig. 12 — Square Pyramid', marginNote: 'V = 1/3 b²h' },
];

export const FALLBACK_BOT_BENCHMATES = [
  { username: 'Class_Monitor', title: 'Official Class Monitor', skill: 0.58 },
];
