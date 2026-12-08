export type GameMode = 'duel' | 'endless' | 'passplay';

export type AiDifficulty = 'easy' | 'mid' | 'hard';

export type OfficialGrade = 'A+' | 'A' | 'B' | 'C' | 'Detention';

export type DailyTwistId = 'water-stain' | 'angled-ruler' | 'deep-spine' | 'exam-backboard';

export type PuzzleFormationId =
  | 'open'
  | 'scale-shield'
  | 'backboard-bank'
  | 'angled-ruler-bank'
  | 'wet-skid-backboard';

export type ObstacleKind = 'eraser' | 'ruler' | 'angled-ruler';

export type PageOutcome = 'direct' | 'edge' | 'opp' | 'breeze';

export type ShotResultType = 'direct' | 'edge' | 'miss';

export type FlairId = 'front_bencher' | 'streak_3' | 'class_topper' | 'backbencher';

export type MarginStampId = 'eraser' | 'spine' | 'luck' | 'fast' | 'bank';

export type CutterId = 'classic' | 'brass' | 'neon-cyan' | 'gold-crown';

export interface CutterCatalogItem {
  id: CutterId;
  name: string;
  cost: number;
  description: string;
  bodyMain: string;
  bodyLight: string;
  bodyDark: string;
  inkColor: string;
  trailColor?: string;
}

export interface PocketMoneyBreakdown {
  total: number;
  pointsCoins: number;
  victoryCoins: number;
  endlessPagesCoins: number;
  flairCoins: number;
  participationCoins: number;
}

export interface SharpenerColor {
  id: string;
  name: string;
  main: string;
  light: string;
  dark: string;
  ink: string;
}

export interface SubjectInfo {
  name: string;
  header: string;
  coverTint: string;
  coverSpine: string;
}

export interface DailyTwist {
  id: DailyTwistId;
  rotationDay: 0 | 1 | 2 | 3;
  title: string;
  shortBadge: string;
  rule: string;
}

export interface AiDifficultyConfig {
  id: AiDifficulty;
  personaName: string;
  badge: string;
  shortLabel: string;
  description: string;
  baseHitRate: number;
  directShare: number;
  consecutiveHitCap: number;
  typicalScoreRange: string;
  jitter: number;
  allowBankShots: boolean;
  candidateBudget: number;
  targetHitRate: string;
}

export interface DiagramDefinition {
  id: string;
  shortName: string;
  label: string;
  marginNote: string;
}

export interface PlacedDiagram extends DiagramDefinition {
  x: number;
  y: number;
  w: number;
  h: number;
  side: 'left' | 'right';
}

export interface DeskObstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
  kind?: ObstacleKind;
  restitution?: number;
}

export type EraserObstacle = DeskObstacle;

export interface WaterStainZone {
  type: 'water-stain';
  x: number;
  y: number;
  rx: number;
  ry: number;
  angle?: number;
}

export interface FauxTextLine {
  x: number;
  y: number;
  w: number;
  isHeading: boolean;
}

export interface PencilMark {
  x: number;
  y: number;
  hit: boolean;
  r: number;
}

export interface SessionMark {
  x: number;
  y: number;
  color: string;
}

export interface MarginStamp {
  id: string;
  stampId: MarginStampId;
  text: string;
  username: string;
  pageIndex: number;
  side: 'left' | 'right';
  createdAt: number;
}

export interface TextbookPage {
  index: number;
  pageLeftNum: number;
  pageRightNum: number;
  tierLabel: string;
  formationId?: PuzzleFormationId;
  twistId?: DailyTwistId;
  spineFactor: number;
  spineHalfWidth?: number;
  hasDeepSpine?: boolean;
  directHitPoints?: number;
  diagrams: PlacedDiagram[];
  obstacles: DeskObstacle[];
  waterZones?: WaterStainZone[];
  classroomMarks: PencilMark[];
  textLines: FauxTextLine[];
  marginNote: string;
}

export interface DailyDateInfo {
  isoDate: string;
  shortDate: string;
  fullDate: string;
  editionNumber: number;
  weekday: number;
}

export interface TextbookData {
  dateInfo: DailyDateInfo;
  subject: SubjectInfo;
  dailyTwist: DailyTwist;
  fallbackBenchmate: {
    username: string;
    title: string;
    skill: number;
  };
  pages: TextbookPage[];
  seedHash: number;
}

export interface RecordedShot {
  pageIndex: number;
  startX: number;
  vx: number;
  vy: number;
  powerNorm: number;
  spin: number;
  x: number;
  y: number;
  resultType: ShotResultType;
}

export interface DuelGhostRun {
  username: string;
  snoovatarUrl: string | null;
  score: number;
  colorIdx: number;
  shots: RecordedShot[];
  createdAt: number;
}

export interface OfficialDailyGradeRecord {
  grade: OfficialGrade;
  score: number;
  opponentScore: number;
  difficulty: AiDifficulty;
  twistId: DailyTwistId;
  completedAt: number;
}

export interface ClassMonitorInfo {
  username: string;
  snoovatarUrl: string | null;
  score: number;
  maxPage: number;
}

export interface EndlessLeaderboardEntry {
  rank: number;
  username: string;
  snoovatarUrl: string | null;
  score: number;
  maxPage: number;
  directHits: number;
}

export interface FlairDefinition {
  id: FlairId;
  text: string;
  label: string;
  description: string;
  priority: number;
  backgroundColor: `#${string}`;
  textColor: 'dark' | 'light';
}

export interface FlairAwardResult {
  newlyUnlocked: FlairDefinition[];
  activeFlair: FlairDefinition | null;
  appliedToSubreddit: boolean;
}

export interface PlayerProfile {
  username: string | null;
  displayName: string;
  snoovatarUrl: string | null;
  isLoggedIn: boolean;
  currentStreak: number;
  bestDuelScore: number;
  bestEndlessScore: number;
  bestEndlessPage: number;
  matchesPlayed: number;
  duelWins: number;
  defeatedMidAi: boolean;
  defeatedHardAi: boolean;
  unlockedFlairs: FlairId[];
  activeFlairId: FlairId | null;
  pocketMoney: number;
  unlockedCutters: CutterId[];
  equippedCutterId: CutterId;
}

export interface InitResponse {
  ok: boolean;
  isRedditConnected: boolean;
  subredditName: string | null;
  postId: string | null;
  dateInfo: DailyDateInfo;
  dailyTwist: DailyTwist;
  officialGrade: OfficialDailyGradeRecord | null;
  currentUser: PlayerProfile;
  classMonitor: ClassMonitorInfo | null;
  ghostOpponent: DuelGhostRun | null;
  endlessLeaderboard: EndlessLeaderboardEntry[];
  communityMarksByPage: Record<number, PencilMark[]>;
  marginStampsByPage: Record<number, MarginStamp[]>;
  activePlayersToday: number;
}

export interface SubmitDuelRequest {
  isoDate: string;
  score: number;
  opponentScore: number;
  difficulty?: AiDifficulty;
  colorIdx: number;
  shots: RecordedShot[];
  marks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }>;
}

export interface SubmitEndlessRequest {
  isoDate: string;
  score: number;
  pagesCleared: number;
  maxPageReached: number;
  directHits: number;
  marks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }>;
}

export interface SubmitMatchResponse {
  ok: boolean;
  profile: PlayerProfile;
  flairAward: FlairAwardResult;
  coinsEarned?: PocketMoneyBreakdown;
  officialGrade?: OfficialDailyGradeRecord | null;
  officialGradeLockedNow?: boolean;
  classMonitor: ClassMonitorInfo | null;
  endlessLeaderboard: EndlessLeaderboardEntry[];
}

export interface ShopCutterRequest {
  cutterId: CutterId;
}

export interface ShopCutterResponse {
  ok: boolean;
  profile?: PlayerProfile;
  error?: string;
}

export interface EndlessReviveRequest {
  isoDate: string;
}

export interface EndlessReviveResponse {
  ok: boolean;
  profile?: PlayerProfile;
  cost: number;
  error?: string;
}

export interface MarginStampRequest {
  isoDate: string;
  pageIndex: number;
  stampId: MarginStampId;
}

export interface MarginStampResponse {
  ok: boolean;
  stamp?: MarginStamp;
  error?: string;
}

export interface SubmitCommentRequest {
  text: string;
}

export interface SubmitCommentResponse {
  ok: boolean;
  commentId?: string;
  permalink?: string;
  fallbackToCopy?: boolean;
  error?: string;
}
