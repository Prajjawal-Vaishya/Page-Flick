export type GameMode = 'duel' | 'endless' | 'passplay';

export type PageOutcome = 'direct' | 'edge' | 'opp' | 'breeze';

export type ShotResultType = 'direct' | 'edge' | 'miss';

export type FlairId = 'backbencher' | 'streak_3' | 'school_topper';

export type MarginStampId = 'eraser' | 'spine' | 'luck' | 'fast';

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

export interface EraserObstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  angle: number;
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
  spineFactor: number;
  diagrams: PlacedDiagram[];
  obstacles: EraserObstacle[];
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
  unlockedFlairs: FlairId[];
  activeFlairId: FlairId | null;
}

export interface InitResponse {
  ok: boolean;
  isRedditConnected: boolean;
  subredditName: string | null;
  postId: string | null;
  dateInfo: DailyDateInfo;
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
  classMonitor: ClassMonitorInfo | null;
  endlessLeaderboard: EndlessLeaderboardEntry[];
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
