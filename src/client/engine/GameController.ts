import { clampRailX, computeAiShot } from '../../shared/ai';
import {
  AI_DIFFICULTIES,
  ALLOW_RAIL_SLIDE,
  BOOK,
  CANCEL_SHOT_DEADZONE_PX,
  DEFAULT_SPAWN_X,
  FIXED_DT,
  LAUNCH,
  LAUNCH_Y,
  LOGICAL_H,
  LOGICAL_W,
  SHARPENER_COLORS,
} from '../../shared/constants';
import { ENDLESS_REVIVE_COST, getCutterById } from '../../shared/economy';
import {
  computeDeterministicSpin,
  evaluateShot,
  isInsideBookBounds,
  stepCutterPhysics,
  type PhysicsStepEvents,
  type PlannedBenchmateShot,
} from '../../shared/physics';
import { clamp, mulberry32 } from '../../shared/prng';
import type { ShotHighlight } from '../../shared/scorecard';
import { generateDailyTextbook, generateEndlessPage } from '../../shared/textbook';
import type {
  AiDifficulty,
  ClassMonitorInfo,
  CutterId,
  DailyDateInfo,
  DuelGhostRun,
  GameMode,
  MarginStamp,
  PageOutcome,
  PencilMark,
  PlayerProfile,
  RecordedShot,
  SessionMark,
  SharpenerColor,
  TextbookData,
  TextbookPage,
} from '../../shared/types';
import { buildPageCacheCanvas, type FlipState } from './bookRenderer';
import { getClampedDpr, mapClientPointToLogical, resizeCanvasToContainer } from './canvasUtils';
import { buildDeskCacheCanvas } from './deskRenderer';
import {
  renderGameScene,
  type Particle,
  type ParticleKind,
  type StampOverlay,
} from './gameRenderer';
import { SoundEngine } from './sound';

const MAX_PARTICLES = 20;
const POST_SETTLE_BEAT_SECONDS = 0.18;
const MAX_PULL_DIST = 105;
const MIN_LAUNCH_SPEED = CANCEL_SHOT_DEADZONE_PX * LAUNCH.powerScale;
const MAX_LAUNCH_SPEED = LAUNCH.maxPull * LAUNCH.powerScale;
const MIN_UPWARD_VY = -1.5;

export function isForcedLandscape(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia('(max-width: 900px) and (orientation: portrait)').matches;
}

export interface HudSnapshot {
  screen: 'start' | 'playing' | 'end';
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  p1Name: string;
  p1Snoovatar: string | null;
  p1Color: SharpenerColor;
  p1Score: number;
  p2Name: string;
  p2Snoovatar: string | null;
  p2Color: SharpenerColor;
  p2Score: number;
  activePlayer: 0 | 1;
  pageNumber: number;
  totalPages: number | null;
  tierLabel: string;
  twistBadge: string;
  consecutiveMisses: number;
  bullseyeStreak: number;
  pageOutcomes: PageOutcome[];
  muted: boolean;
}

export interface MissPromptEvent {
  pageIndex: number;
  pageNumber: number;
  diagramShortName: string;
}

export interface EndlessReviveEvent {
  pageIndex: number;
  pageNumber: number;
  score: number;
  tierLabel: string;
  reviveCost: number;
}

export interface MatchSummary {
  mode: GameMode;
  aiDifficulty: AiDifficulty;
  p1Name: string;
  p1Snoovatar: string | null;
  p1Score: number;
  p1Stats: { direct: number; edge: number; misses: number };
  p2Name: string;
  p2Snoovatar: string | null;
  p2Score: number;
  p2Stats: { direct: number; edge: number; misses: number };
  pageOutcomes: PageOutcome[];
  endlessPagesCleared: number;
  endlessMaxPageReached: number;
  endlessPeakStreak: number;
  endlessFailedPageIndex: number | null;
  highlight: ShotHighlight | null;
  recordedShots: RecordedShot[];
  recordedMarks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }>;
  isBotOpponent: boolean;
}

export interface ControllerCallbacks {
  onHudChange: (hud: HudSnapshot) => void;
  onBannerChange: (text: string | null) => void;
  onMissPrompt: (prompt: MissPromptEvent | null) => void;
  onEndlessRevivePrompt?: (event: EndlessReviveEvent | null) => void;
  onMatchEnd: (summary: MatchSummary) => void;
  onRequestPageCommunity?: (pageIndex: number) => void;
}

export class GameController {
  private canvas: HTMLCanvasElement;
  private stageWrap: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private deskCacheCanvas: HTMLCanvasElement | null = null;
  private pageCacheCanvas: HTMLCanvasElement | null = null;
  private pageCacheKey = '';
  private currentDpr = 1;
  public readonly sound = new SoundEngine();

  private callbacks: ControllerCallbacks;
  public textbook: TextbookData;
  private endlessPages = new Map<number, TextbookPage>();
  private communityMarksByPage: Record<number, PencilMark[]> = {};
  private stampsByPage: Record<number, MarginStamp[]> = {};

  private currentUser: PlayerProfile | null = null;
  private classMonitor: ClassMonitorInfo | null = null;

  private screen: 'start' | 'playing' | 'end' = 'start';
  private mode: GameMode = 'duel';
  private aiDifficulty: AiDifficulty = 'mid';
  private phase: 'aim' | 'ai_aim' | 'sliding' | 'settle' | 'revive_prompt' | 'stamp' | 'flipping' = 'aim';
  private p1ColorIdx = 0;
  private p2ColorIdx = 1;
  private p1CutterId: CutterId = 'classic';
  private pageIndex = 0;
  private activePlayer: 0 | 1 = 0;
  private scores: [number, number] = [0, 0];
  private stats = [
    { direct: 0, edge: 0, misses: 0 },
    { direct: 0, edge: 0, misses: 0 },
  ];
  private pageOutcomes: PageOutcome[] = [];
  private consecutiveMisses = 0;
  private aiConsecutiveHits = 0;
  private endlessBullseyeStreak = 0;
  private endlessPeakStreak = 0;
  private endlessReviveUsed = false;
  private pendingReviveStampPos: { x: number; y: number } | null = null;
  private cutterTrail: Array<{ x: number; y: number }> = [];
  private aiRng = mulberry32(12345);
  private particleRng = mulberry32(9911);
  private showOnboardingHint = true;

  private recordedShots: RecordedShot[] = [];
  private recordedMarks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }> = [];
  private p1HitHighlights: ShotHighlight[] = [];
  private sessionMarksByPage: Record<number, SessionMark[]> = {};

  private currentTurnSpawnX: number = DEFAULT_SPAWN_X;
  private activePointerId: number | null = null;
  private dragOrigin = { x: 0, y: 0 };
  private dragCurrent = { x: 0, y: 0 };
  private isAiming = false;
  private lockedAim = { vx: 0, vy: 0, powerRatio: 0, isLockedMax: false };

  private cutter: { x: number; y: number; vx: number; vy: number; angle: number; spin: number } = {
    x: DEFAULT_SPAWN_X,
    y: LAUNCH_Y,
    vx: 0,
    vy: 0,
    angle: 0,
    spin: 0,
  };
  private drag: {
    active: boolean;
    pointerId: number | null;
    pullX: number;
    pullY: number;
    invalidForward: boolean;
  } = {
    active: false,
    pointerId: null,
    pullX: DEFAULT_SPAWN_X,
    pullY: LAUNCH_Y,
    invalidForward: false,
  };
  private currentLaunchMeta: { startX: number; powerNorm: number } = {
    startX: DEFAULT_SPAWN_X,
    powerNorm: 0,
  };

  private aiAnim: { timer: number; plan: PlannedBenchmateShot | null } = { timer: 0, plan: null };
  private settleTimer = 0;
  private wetTickCounter = 0;
  private stamp: StampOverlay | null = null;
  private flip: FlipState | null = null;
  private bannerTimer = 0;
  private clock = 0;

  private particles: Particle[] = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2,
    life: 0,
    maxLife: 0.4,
    color: '#e5929c',
    kind: 'eraser',
  }));
  private particleCursor = 0;

  private stepEvents: PhysicsStepEvents = {
    hitEraser: false,
    hitRuler: false,
    onWetPaper: false,
    inSpine: false,
    bounced: false,
    impactX: 0,
    impactY: 0,
  };

  private rafId = 0;
  private lastTimestamp = 0;
  private accumulator = 0;
  private isPausedHidden = false;
  private destroyed = false;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    stageWrap: HTMLElement,
    dateInfo: DailyDateInfo,
    callbacks: ControllerCallbacks,
  ) {
    this.canvas = canvas;
    this.stageWrap = stageWrap;
    this.ctx = canvas.getContext('2d')!;
    this.callbacks = callbacks;
    this.textbook = generateDailyTextbook(dateInfo);
    this.currentDpr = getClampedDpr();
    this.deskCacheCanvas = buildDeskCacheCanvas(this.currentDpr);

    this.attachEvents();
    this.resizeCanvas();
    this.emitHud();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    window.removeEventListener('resize', this.resizeCanvas);
    window.removeEventListener('orientationchange', this.onOrientationChange);
    window.removeEventListener('blur', this.resetAimState);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  public syncServerData(params: {
    dateInfo: DailyDateInfo;
    currentUser: PlayerProfile;
    classMonitor: ClassMonitorInfo | null;
    ghostOpponent: DuelGhostRun | null;
    communityMarksByPage: Record<number, PencilMark[]>;
    marginStampsByPage: Record<number, MarginStamp[]>;
  }): void {
    if (params.dateInfo.isoDate !== this.textbook.dateInfo.isoDate) {
      this.textbook = generateDailyTextbook(params.dateInfo);
      this.endlessPages.clear();
    }
    this.currentUser = params.currentUser;
    this.p1CutterId = params.currentUser.equippedCutterId ?? 'classic';
    this.classMonitor = params.classMonitor;
    this.communityMarksByPage = params.communityMarksByPage;
    this.stampsByPage = params.marginStampsByPage;

    for (const page of this.textbook.pages) {
      const serverMarks = this.communityMarksByPage[page.index];
      if (serverMarks && serverMarks.length > 0) {
        page.classroomMarks = [...serverMarks, ...page.classroomMarks.slice(0, 4)];
      }
    }

    this.invalidatePageCache();
    this.emitHud();
  }

  public mergePageCommunity(pageIndex: number, marks: PencilMark[], stamps: MarginStamp[]): void {
    if (marks.length > 0) {
      this.communityMarksByPage[pageIndex] = marks;
      const endlessPage = this.endlessPages.get(pageIndex);
      if (endlessPage) {
        endlessPage.classroomMarks = [...marks, ...endlessPage.classroomMarks.slice(0, 4)];
      }
    }
    if (stamps.length > 0) {
      this.stampsByPage[pageIndex] = stamps;
    }
    if (pageIndex === this.pageIndex) {
      this.invalidatePageCache();
    }
  }

  public addLiveMarginStamp(stamp: MarginStamp): void {
    const existing = this.stampsByPage[stamp.pageIndex] ?? [];
    this.stampsByPage[stamp.pageIndex] = [stamp, ...existing.filter((s) => s.id !== stamp.id)].slice(0, 12);
    this.sound.playPencilDoodle();
    if (stamp.pageIndex === this.pageIndex) {
      this.invalidatePageCache();
    }
  }

  public get isCoverOpen(): boolean {
    return this.screen === 'start';
  }

  public setP1ColorIndex(idx: number): void {
    this.p1ColorIdx = idx;
    this.p2ColorIdx = (idx + 1) % SHARPENER_COLORS.length;
    this.emitHud();
  }

  public setEquippedCutter(cutterId: CutterId): void {
    this.p1CutterId = cutterId;
    this.emitHud();
  }

  public setAiDifficulty(difficulty: AiDifficulty): void {
    this.aiDifficulty = difficulty;
    this.emitHud();
  }

  public toggleMute(): boolean {
    this.sound.unlock();
    this.sound.setMuted(!this.sound.muted);
    this.emitHud();
    return this.sound.muted;
  }

  public returnToCover(): void {
    this.screen = 'start';
    this.phase = 'aim';
    this.resetAimState();
    this.bannerTimer = 0;
    this.callbacks.onBannerChange(null);
    this.callbacks.onMissPrompt(null);
    this.callbacks.onEndlessRevivePrompt?.(null);
    this.emitHud();
  }

  public startMatch(mode: GameMode, aiDifficulty?: AiDifficulty): void {
    this.sound.unlock();
    if (aiDifficulty) {
      this.aiDifficulty = aiDifficulty;
    }
    this.mode = mode;
    this.screen = 'playing';
    this.pageIndex = 0;
    this.activePlayer = 0;
    this.scores = [0, 0];
    this.stats = [
      { direct: 0, edge: 0, misses: 0 },
      { direct: 0, edge: 0, misses: 0 },
    ];
    this.pageOutcomes = [];
    this.consecutiveMisses = 0;
    this.aiConsecutiveHits = 0;
    this.endlessBullseyeStreak = 0;
    this.endlessPeakStreak = 0;
    this.endlessReviveUsed = false;
    this.pendingReviveStampPos = null;
    this.cutterTrail = [];
    this.aiRng = mulberry32(
      this.textbook.seedHash ^ (this.aiDifficulty === 'hard' ? 0x9e37 : this.aiDifficulty === 'mid' ? 0x517c : 0x1337),
    );
    this.recordedShots = [];
    this.recordedMarks = [];
    this.p1HitHighlights = [];
    this.sessionMarksByPage = {};
    this.stamp = null;
    this.flip = null;
    this.settleTimer = 0;
    this.showOnboardingHint = true;
    for (const p of this.particles) p.active = false;

    if (mode === 'endless') {
      this.endlessPages.clear();
      this.getPage(0);
    }

    this.p2ColorIdx = (this.p1ColorIdx + 1) % SHARPENER_COLORS.length;
    this.invalidatePageCache();
    this.callbacks.onMissPrompt(null);
    this.callbacks.onEndlessRevivePrompt?.(null);
    this.prepareTurn();
  }

  /**
   * Confirms a one-time Extra Chance revive in Endless Exam on the current page.
   */
  public confirmEndlessRevive(): void {
    if (this.screen !== 'playing' || this.mode !== 'endless' || this.phase !== 'revive_prompt') {
      return;
    }
    this.endlessReviveUsed = true;
    this.pendingReviveStampPos = null;
    this.callbacks.onEndlessRevivePrompt?.(null);
    this.prepareTurn();
    this.showBanner(`⚡ Extra Chance! Page ${this.pageIndex + 1} continues!`, 2.0);
  }

  /**
   * Declines Extra Chance (or handles insufficient balance) and ends the Endless run.
   */
  public declineEndlessRevive(): void {
    if (this.screen !== 'playing' || this.mode !== 'endless' || this.phase !== 'revive_prompt') {
      return;
    }
    const stampPos = this.pendingReviveStampPos ?? {
      x: BOOK.spineX,
      y: BOOK.y + BOOK.h / 2,
    };
    this.pendingReviveStampPos = null;
    this.callbacks.onEndlessRevivePrompt?.(null);
    this.triggerEndlessExamOverStamp(stampPos.x, stampPos.y);
  }

  private invalidatePageCache(): void {
    this.pageCacheKey = '';
  }

  private ensurePageCache(page: TextbookPage): void {
    const stamps = this.stampsByPage[page.index] ?? [];
    const marks = this.sessionMarksByPage[page.index] ?? [];
    const nextKey = `${this.textbook.dateInfo.isoDate}|${this.mode}|${page.index}|${stamps.length}|${marks.length}|${this.currentDpr}`;
    if (nextKey === this.pageCacheKey && this.pageCacheCanvas) {
      return;
    }
    this.pageCacheCanvas = buildPageCacheCanvas({
      textbook: this.textbook,
      page,
      sessionMarks: marks,
      marginStamps: stamps,
      mode: this.mode,
      dpr: this.currentDpr,
      existingCanvas: this.pageCacheCanvas,
    });
    this.pageCacheKey = nextKey;
  }

  private emitParticles(kind: ParticleKind, x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % MAX_PARTICLES;

      const ang = this.particleRng() * Math.PI * 2;
      const spd = kind === 'water' ? 0.6 + this.particleRng() * 1.4 : 1.4 + this.particleRng() * 3.1;
      p.active = true;
      p.x = x + (this.particleRng() - 0.5) * 8;
      p.y = y + (this.particleRng() - 0.5) * 8;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.kind = kind;
      p.life = 0;
      p.maxLife = kind === 'water' ? 0.34 : 0.42;
      p.size = kind === 'ruler' ? 2.4 : kind === 'direct' ? 2.8 : 2.6;
      if (kind === 'eraser') {
        p.color = i % 2 === 0 ? '#e5929c' : '#d26b79';
      } else if (kind === 'ruler') {
        p.color = i % 2 === 0 ? '#d9b372' : '#b28240';
      } else if (kind === 'water') {
        p.color = 'rgba(116, 174, 214, 0.8)';
      } else {
        p.color = i % 2 === 0 ? '#c9382c' : '#ea5d4f';
      }
    }
  }

  private updateParticles(dt: number): void {
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        continue;
      }
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.92;
      p.vy *= 0.92;
    }
  }

  private getPage(index: number): TextbookPage {
    if (this.mode !== 'endless') {
      return this.textbook.pages[index] || this.textbook.pages[0];
    }
    let page = this.endlessPages.get(index);
    if (!page) {
      page = generateEndlessPage(this.textbook.dateInfo.isoDate, index);
      const serverMarks = this.communityMarksByPage[index];
      if (serverMarks && serverMarks.length > 0) {
        page.classroomMarks = [...serverMarks, ...page.classroomMarks.slice(0, 4)];
      } else {
        this.callbacks.onRequestPageCommunity?.(index);
      }
      this.endlessPages.set(index, page);
    }
    return page;
  }

  private getPlayerDisplayName(idx: 0 | 1): string {
    if (idx === 0) {
      if (this.mode === 'passplay') return 'Player 1';
      return this.currentUser?.isLoggedIn && this.currentUser.username
        ? `u/${this.currentUser.username}`
        : 'You';
    }
    if (this.mode === 'passplay') return 'Player 2';
    if (this.mode === 'endless') {
      return this.classMonitor ? `u/${this.classMonitor.username}` : 'Target: Pg 10';
    }
    return AI_DIFFICULTIES[this.aiDifficulty].personaName;
  }

  private getActiveColor(): SharpenerColor {
    if (this.activePlayer === 0 && this.p1CutterId !== 'classic') {
      const custom = getCutterById(this.p1CutterId);
      return {
        id: custom.id,
        name: custom.name,
        main: custom.bodyMain,
        light: custom.bodyLight,
        dark: custom.bodyDark,
        ink: custom.inkColor,
      };
    }
    return SHARPENER_COLORS[this.activePlayer === 0 ? this.p1ColorIdx : this.p2ColorIdx];
  }

  private getActiveCutterId(): CutterId {
    return this.activePlayer === 0 ? this.p1CutterId : 'classic';
  }

  private showBanner(text: string, duration = 2.0): void {
    this.bannerTimer = duration;
    this.callbacks.onBannerChange(text);
  }

  private emitHud(): void {
    const page = this.getPage(this.pageIndex);
    this.callbacks.onHudChange({
      screen: this.screen,
      mode: this.mode,
      aiDifficulty: this.aiDifficulty,
      p1Name: this.getPlayerDisplayName(0),
      p1Snoovatar: this.mode === 'passplay' ? null : (this.currentUser?.snoovatarUrl ?? null),
      p1Color: SHARPENER_COLORS[this.p1ColorIdx],
      p1Score: this.scores[0],
      p2Name: this.getPlayerDisplayName(1),
      p2Snoovatar: this.mode === 'endless' ? (this.classMonitor?.snoovatarUrl ?? null) : null,
      p2Color: SHARPENER_COLORS[this.p2ColorIdx],
      p2Score: this.mode === 'endless' ? (this.classMonitor?.score ?? 0) : this.scores[1],
      activePlayer: this.activePlayer,
      pageNumber: this.pageIndex + 1,
      totalPages: this.mode === 'endless' ? null : 10,
      tierLabel: page.tierLabel,
      twistBadge: this.textbook.dailyTwist.shortBadge,
      consecutiveMisses: this.consecutiveMisses,
      bullseyeStreak: this.endlessBullseyeStreak,
      pageOutcomes: [...this.pageOutcomes],
      muted: this.sound.muted,
    });
  }

  private prepareTurn(): void {
    this.currentTurnSpawnX = DEFAULT_SPAWN_X;
    this.cutter.x = this.currentTurnSpawnX;
    this.cutter.y = LAUNCH_Y;
    this.cutter.vx = 0;
    this.cutter.vy = 0;
    this.cutter.angle = 0;
    this.cutter.spin = 0;
    this.cutterTrail = [];
    this.resetAimState();
    this.stamp = null;
    this.settleTimer = 0;
    this.wetTickCounter = 0;

    this.emitHud();

    if (this.mode === 'duel' && this.activePlayer === 1) {
      this.phase = 'ai_aim';
      this.canvas.classList.add('is-locked');
      const page = this.getPage(this.pageIndex);
      const plan = computeAiShot(
        this.aiDifficulty,
        page,
        this.aiRng,
        this.currentTurnSpawnX,
        {
          consecutiveHits: this.aiConsecutiveHits,
          aiScore: this.scores[1],
          playerScore: this.scores[0],
          pageIndex: this.pageIndex,
        },
      );
      this.cutter.x = plan.startX;
      this.aiAnim = { timer: 0, plan };
      const cfg = AI_DIFFICULTIES[this.aiDifficulty];
      this.showBanner(`${cfg.personaName} (${cfg.badge}) is lining up...`, 1.25);
    } else {
      this.phase = 'aim';
      this.canvas.classList.remove('is-locked');
      const page = this.getPage(this.pageIndex);
      const label =
        this.mode === 'passplay'
          ? `${this.getPlayerDisplayName(this.activePlayer)}'s Turn`
          : this.mode === 'endless'
            ? `Page ${this.pageIndex + 1} (${page.tierLabel}) — Don't miss!`
            : `Page ${this.pageIndex + 1}/10 — Hit the diagram`;
      this.showBanner(label, 1.8);
    }
  }

  private launchSharpener(startX: number, vx: number, vy: number, powerNorm: number, spin: number): void {
    this.currentLaunchMeta = { startX, powerNorm };
    this.cutter.vx = vx;
    this.cutter.vy = vy;
    this.cutter.spin = spin;
    this.cutterTrail = [{ x: this.cutter.x, y: this.cutter.y }];
    this.phase = 'sliding';
    this.drag.active = false;
    this.canvas.classList.remove('is-dragging');
    this.sound.playSlide(powerNorm);
  }

  private triggerEndlessExamOverStamp(stampX: number, stampY: number): void {
    this.phase = 'stamp';
    this.stamp = {
      x: stampX,
      y: stampY,
      text: '🔔 EXAM OVER!',
      subtext: `Cleared ${this.pageIndex} ${this.pageIndex === 1 ? 'page' : 'pages'} • ${this.scores[0]} pts`,
      color: '#9c2c22',
      isHit: false,
      shouldFlip: false,
      endRunOnFinish: true,
      timer: 0,
      duration: 0.92,
    };
  }

  private resolveStoppedShot(): void {
    const page = this.getPage(this.pageIndex);
    const result = evaluateShot(this.cutter.x, this.cutter.y, page);
    const activeColor = this.getActiveColor();
    const onBook = isInsideBookBounds(this.cutter.x, this.cutter.y);

    if (onBook) {
      const list = this.sessionMarksByPage[page.index] ?? [];
      list.push({ x: this.cutter.x, y: this.cutter.y, color: activeColor.ink });
      this.sessionMarksByPage[page.index] = list;
      this.invalidatePageCache();
    }

    if (this.activePlayer === 0) {
      if (this.mode === 'duel') {
        this.recordedShots.push({
          pageIndex: page.index,
          startX: this.currentLaunchMeta.startX,
          vx: this.lastLaunchVx,
          vy: this.lastLaunchVy,
          powerNorm: this.currentLaunchMeta.powerNorm,
          spin: this.lastLaunchSpin,
          x: this.cutter.x,
          y: this.cutter.y,
          resultType: result.type,
        });
      }
      if (onBook) {
        this.recordedMarks.push({
          pageIndex: page.index,
          x: this.cutter.x,
          y: this.cutter.y,
          hit: result.type !== 'miss',
        });
      }
    }

    const stampX = clamp(this.cutter.x, BOOK.x + 98, BOOK.x + BOOK.w - 98);
    const stampY = clamp(this.cutter.y - 36, BOOK.y + 42, BOOK.y + BOOK.h - 42);

    if (result.type === 'direct' || result.type === 'edge') {
      const isDirect = result.type === 'direct';
      this.scores[this.activePlayer] += result.points;
      if (isDirect) {
        this.stats[this.activePlayer].direct++;
        this.emitParticles('direct', this.cutter.x, this.cutter.y, 8);
      } else {
        this.stats[this.activePlayer].edge++;
      }

      this.consecutiveMisses = 0;
      if (this.activePlayer === 1) {
        this.aiConsecutiveHits++;
      }

      if (this.mode === 'endless') {
        if (isDirect) {
          this.endlessBullseyeStreak++;
          this.endlessPeakStreak = Math.max(this.endlessPeakStreak, this.endlessBullseyeStreak);
        } else {
          this.endlessBullseyeStreak = 0;
        }
      }

      if (this.activePlayer === 0 && result.diagram) {
        this.p1HitHighlights.push({
          pageIndex: page.index,
          diagramShortName: result.diagram.shortName,
          resultType: result.type,
        });
      }

      if (this.mode !== 'endless') {
        this.pageOutcomes[this.pageIndex] =
          this.activePlayer === 0 ? (isDirect ? 'direct' : 'edge') : 'opp';
      }

      this.callbacks.onMissPrompt(null);
      this.sound.playHit(isDirect);
      this.emitHud();

      this.phase = 'stamp';
      this.stamp = {
        x: stampX,
        y: stampY,
        text: isDirect ? `✓ DIRECT HIT! +${result.points}` : '✓ EDGE TOUCH! +1',
        subtext:
          this.mode === 'endless'
            ? isDirect && this.endlessBullseyeStreak >= 2
              ? `🔥 ${this.endlessBullseyeStreak}x Bullseye Streak!`
              : `Page ${this.pageIndex + 1} cleared!`
            : `${this.getPlayerDisplayName(this.activePlayer)} flips the page`,
        color: activeColor.ink,
        isHit: true,
        shouldFlip: true,
        timer: 0,
        duration: 0.76,
      };
    } else {
      this.stats[this.activePlayer].misses++;
      this.consecutiveMisses++;
      if (this.activePlayer === 1) {
        this.aiConsecutiveHits = 0;
      }
      this.sound.playMiss();
      this.emitHud();

      if (this.activePlayer === 0) {
        const primaryDiag = page.diagrams[0]?.shortName ?? 'Diagram';
        this.callbacks.onMissPrompt({
          pageIndex: page.index,
          pageNumber: page.index + 1,
          diagramShortName: primaryDiag,
        });
      }

      if (this.mode === 'endless') {
        if (!this.endlessReviveUsed) {
          this.phase = 'revive_prompt';
          this.pendingReviveStampPos = { x: stampX, y: stampY };
          this.callbacks.onEndlessRevivePrompt?.({
            pageIndex: page.index,
            pageNumber: page.index + 1,
            score: this.scores[0],
            tierLabel: page.tierLabel,
            reviveCost: ENDLESS_REVIVE_COST,
          });
          return;
        }
        this.triggerEndlessExamOverStamp(stampX, stampY);
        return;
      }

      const breezeTriggered = this.consecutiveMisses >= 4;
      if (breezeTriggered) {
        this.pageOutcomes[this.pageIndex] = 'breeze';
      }

      this.phase = 'stamp';
      this.stamp = {
        x: stampX,
        y: stampY,
        text: breezeTriggered ? 'BREEZE FLIPPED!' : '✗ MISS!',
        subtext: breezeTriggered
          ? '4 misses — onto next page'
          : `Turn passes to ${this.getPlayerDisplayName((1 - this.activePlayer) as 0 | 1)}`,
        color: '#8f3228',
        isHit: false,
        shouldFlip: breezeTriggered,
        timer: 0,
        duration: breezeTriggered ? 0.92 : 0.72,
      };
    }
  }

  private advanceAfterStamp(): void {
    if (!this.stamp) return;
    const wasHit = this.stamp.isHit;
    const shouldFlip = this.stamp.shouldFlip;
    const endRun = Boolean(this.stamp.endRunOnFinish);
    this.stamp = null;

    if (endRun) {
      this.finishMatch();
      return;
    }

    if (!wasHit) {
      this.activePlayer = (1 - this.activePlayer) as 0 | 1;
    }

    if (shouldFlip) {
      if (this.mode !== 'endless' && this.pageIndex >= 9) {
        this.finishMatch();
        return;
      }
      this.consecutiveMisses = 0;
      if (this.activePlayer === 1) {
        this.aiConsecutiveHits++;
      }
      const fromPage = this.getPage(this.pageIndex);
      const toPage = this.getPage(this.pageIndex + 1);
      this.phase = 'flipping';
      this.flip = { fromPage, toPage, progress: 0 };
      this.sound.playPageFlip();
    } else {
      this.prepareTurn();
    }
  }

  private pickBestHighlight(): ShotHighlight | null {
    if (this.mode === 'endless') {
      const failedPage = this.getPage(this.pageIndex);
      return {
        pageIndex: this.pageIndex,
        diagramShortName: failedPage.diagrams[0]?.shortName ?? 'Diagram',
        resultType: 'miss',
      };
    }

    if (this.p1HitHighlights.length === 0) return null;
    const sorted = [...this.p1HitHighlights].sort((a, b) => {
      const scoreA = (a.resultType === 'direct' ? 100 : 0) + a.pageIndex;
      const scoreB = (b.resultType === 'direct' ? 100 : 0) + b.pageIndex;
      return scoreB - scoreA;
    });
    return sorted[0];
  }

  private finishMatch(): void {
    this.screen = 'end';
    this.phase = 'aim';
    this.canvas.classList.remove('is-locked');
    this.callbacks.onBannerChange(null);
    this.sound.playSchoolBell();
    this.emitHud();

    const summary: MatchSummary = {
      mode: this.mode,
      aiDifficulty: this.aiDifficulty,
      p1Name: this.getPlayerDisplayName(0),
      p1Snoovatar: this.mode === 'passplay' ? null : (this.currentUser?.snoovatarUrl ?? null),
      p1Score: this.scores[0],
      p1Stats: { ...this.stats[0] },
      p2Name: this.getPlayerDisplayName(1),
      p2Snoovatar: null,
      p2Score: this.scores[1],
      p2Stats: { ...this.stats[1] },
      pageOutcomes: [...this.pageOutcomes],
      endlessPagesCleared: this.mode === 'endless' ? this.pageIndex : 0,
      endlessMaxPageReached: this.mode === 'endless' ? this.pageIndex + 1 : 10,
      endlessPeakStreak: this.endlessPeakStreak,
      endlessFailedPageIndex: this.mode === 'endless' ? this.pageIndex : null,
      highlight: this.pickBestHighlight(),
      recordedShots: [...this.recordedShots],
      recordedMarks: [...this.recordedMarks],
      isBotOpponent: this.mode === 'duel',
    };

    this.callbacks.onMatchEnd(summary);
  }

  private lastLaunchVx = 0;
  private lastLaunchVy = 0;
  private lastLaunchSpin = 0;

  private updateSimulation(dt: number): void {
    this.clock += dt;
    this.updateParticles(dt);

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.callbacks.onBannerChange(null);
      }
    }

    if (this.screen !== 'playing') return;

    if (this.phase === 'ai_aim' && this.aiAnim.plan) {
      this.aiAnim.timer += dt;
      if (this.aiAnim.timer >= 1.05) {
        const p = this.aiAnim.plan;
        this.lastLaunchVx = p.vx;
        this.lastLaunchVy = p.vy;
        this.lastLaunchSpin = p.spin;
        this.launchSharpener(p.startX, p.vx, p.vy, p.powerNorm, p.spin);
      }
    } else if (this.phase === 'sliding') {
      const page = this.getPage(this.pageIndex);
      stepCutterPhysics(this.cutter, page.obstacles, page.spineFactor, {
        waterZones: page.waterZones,
        spineHalfWidth: page.spineHalfWidth,
        events: this.stepEvents,
      });

      this.cutterTrail.push({ x: this.cutter.x, y: this.cutter.y });
      if (this.cutterTrail.length > 8) {
        this.cutterTrail.shift();
      }

      if (this.stepEvents.hitEraser) {
        this.sound.playEraserBounce();
        this.emitParticles('eraser', this.stepEvents.impactX, this.stepEvents.impactY, 5);
      }
      if (this.stepEvents.hitRuler) {
        this.sound.playRulerClack();
        this.emitParticles('ruler', this.stepEvents.impactX, this.stepEvents.impactY, 5);
      }
      if (this.stepEvents.onWetPaper) {
        this.wetTickCounter++;
        if (this.wetTickCounter % 4 === 1) {
          this.emitParticles('water', this.cutter.x, this.cutter.y, 2);
          this.sound.playWetSwish();
        }
      }

      if (this.cutter.vx === 0 && this.cutter.vy === 0) {
        // 180ms post-settle beat before stamping result & flipping page
        this.phase = 'settle';
        this.settleTimer = POST_SETTLE_BEAT_SECONDS;
      }
    } else if (this.phase === 'settle') {
      this.settleTimer -= dt;
      if (this.settleTimer <= 0) {
        this.resolveStoppedShot();
      }
    } else if (this.phase === 'stamp' && this.stamp) {
      this.stamp.timer += dt;
      if (this.stamp.timer >= this.stamp.duration) {
        this.advanceAfterStamp();
      }
    } else if (this.phase === 'flipping' && this.flip) {
      this.flip.progress += dt / 0.56;
      if (this.flip.progress >= 1) {
        this.pageIndex++;
        this.flip = null;
        this.invalidatePageCache();
        this.prepareTurn();
      }
    }
  }

  private loop = (ts: number): void => {
    if (this.destroyed || this.isPausedHidden) return;
    if (!this.lastTimestamp) this.lastTimestamp = ts;
    const frameDt = Math.min(0.05, (ts - this.lastTimestamp) / 1000);
    this.lastTimestamp = ts;

    this.accumulator += frameDt;
    while (this.accumulator >= FIXED_DT) {
      this.updateSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    const currentPage = this.getPage(this.pageIndex);
    if (!this.isCoverOpen && this.phase !== 'flipping') {
      this.ensurePageCache(currentPage);
    }

    this.render(currentPage);

    this.rafId = requestAnimationFrame(this.loop);
  };

  private render(currentPage: TextbookPage): void {
    // Hide the launch sharpener whenever isCoverOpen (screen === 'start') is true
    renderGameScene(this.ctx, this.deskCacheCanvas, this.pageCacheCanvas, {
      screen: this.isCoverOpen ? 'start' : this.screen,
      mode: this.mode,
      phase: this.phase,
      textbook: this.textbook,
      currentPage,
      classMonitor: this.classMonitor,
      p1ColorIdx: this.p1ColorIdx,
      p1CutterId: this.p1CutterId,
      activeCutterId: this.getActiveCutterId(),
      activeColor: this.getActiveColor(),
      activePlayer: this.activePlayer,
      showOnboardingHint: this.showOnboardingHint,
      clock: this.clock,
      cutter: this.cutter,
      cutterTrail: this.cutterTrail,
      drag: this.drag,
      aiAnim: this.aiAnim,
      stamp: this.stamp,
      flip: this.flip,
      particles: this.particles,
      sessionMarksByPage: this.sessionMarksByPage,
      stampsByPage: this.stampsByPage,
    });
  }

  private onVisibilityChange = (): void => {
    if (this.destroyed) return;
    if (document.hidden) {
      this.resetAimState();
      this.isPausedHidden = true;
      cancelAnimationFrame(this.rafId);
      this.sound.suspend();
    } else if (this.isPausedHidden) {
      this.isPausedHidden = false;
      this.lastTimestamp = 0;
      this.accumulator = 0;
      this.sound.resume();
      this.rafId = requestAnimationFrame(this.loop);
    }
  };

  private onOrientationChange = (): void => {
    this.resetAimState();
    this.resizeCanvas();
    this.deskCacheCanvas = buildDeskCacheCanvas(this.currentDpr);
    this.invalidatePageCache();
  };

  public resizeCanvas = (): void => {
    const sized = resizeCanvasToContainer(this.canvas, this.stageWrap);
    this.ctx.setTransform(sized.scaleX, 0, 0, sized.scaleY, 0, 0);

    if (sized.dpr !== this.currentDpr || !this.deskCacheCanvas) {
      this.currentDpr = sized.dpr;
      this.deskCacheCanvas = buildDeskCacheCanvas(sized.dpr);
      this.invalidatePageCache();
    }
  };

  private canPlayerAim(): boolean {
    if (this.screen !== 'playing' || this.phase !== 'aim') return false;
    if (this.mode === 'duel' && this.activePlayer === 1) return false;
    return true;
  }

  private toLogicalCoords(clientX: number, clientY: number): { x: number; y: number } {
    return mapClientPointToLogical(
      clientX,
      clientY,
      this.canvas.getBoundingClientRect(),
      isForcedLandscape(),
    );
  }

  private resetAimState = (): void => {
    this.activePointerId = null;
    this.isAiming = false;
    this.lockedAim = { vx: 0, vy: 0, powerRatio: 0, isLockedMax: false };
    this.drag.active = false;
    this.drag.pointerId = null;
    this.drag.invalidForward = false;
    this.canvas.classList.remove('is-dragging');
  };

  private onPointerDown = (e: PointerEvent): void => {
    if (!this.canPlayerAim() || this.activePointerId !== null) return;

    e.preventDefault();
    this.sound.unlock();
    this.activePointerId = e.pointerId;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if synthetic pointer event
    }

    const pos = this.toLogicalCoords(e.clientX, e.clientY);
    if (ALLOW_RAIL_SLIDE && pos.y >= LAUNCH.zoneTop && pos.y <= LOGICAL_H) {
      this.currentTurnSpawnX = clampRailX(pos.x);
      this.cutter.x = this.currentTurnSpawnX;
    }

    this.showOnboardingHint = false;
    this.dragOrigin = pos;
    this.dragCurrent = pos;
    this.isAiming = true;
    this.lockedAim = { vx: 0, vy: 0, powerRatio: 0, isLockedMax: false };

    this.drag.active = true;
    this.drag.pointerId = e.pointerId;
    this.drag.pullX = this.cutter.x;
    this.drag.pullY = this.cutter.y;
    this.drag.invalidForward = false;
    this.canvas.classList.add('is-dragging');
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.isAiming || e.pointerId !== this.activePointerId) return;

    e.preventDefault();
    this.dragCurrent = this.toLogicalCoords(e.clientX, e.clientY);

    // Relative pull vector: player can press anywhere on screen (even top/center) and pull back
    const rawDx = this.dragOrigin.x - this.dragCurrent.x;
    const rawDy = this.dragOrigin.y - this.dragCurrent.y;
    const rawDist = Math.hypot(rawDx, rawDy);

    if (rawDist <= CANCEL_SHOT_DEADZONE_PX) {
      this.lockedAim = { vx: 0, vy: 0, powerRatio: 0, isLockedMax: false };
      this.drag.pullX = this.cutter.x;
      this.drag.pullY = this.cutter.y;
      this.drag.invalidForward = false;
      return;
    }

    // Clamp magnitude to MAX_PULL_DIST so crossing the screen edge locks cleanly at 100% power
    const clampedDist = Math.min(rawDist, MAX_PULL_DIST);
    const powerRatio = clamp(
      (clampedDist - CANCEL_SHOT_DEADZONE_PX) / (MAX_PULL_DIST - CANCEL_SHOT_DEADZONE_PX),
      0.01,
      1,
    );
    const speed = MIN_LAUNCH_SPEED + powerRatio * (MAX_LAUNCH_SPEED - MIN_LAUNCH_SPEED);
    const vx = (rawDx / rawDist) * speed;
    const vy = (rawDy / rawDist) * speed;

    if (vy > MIN_UPWARD_VY) {
      this.lockedAim = { vx: 0, vy: 0, powerRatio: 0, isLockedMax: false };
      this.drag.invalidForward = true;
      return;
    }

    this.lockedAim = {
      vx,
      vy,
      powerRatio,
      isLockedMax: rawDist >= MAX_PULL_DIST,
    };

    const visualPull =
      CANCEL_SHOT_DEADZONE_PX + powerRatio * (LAUNCH.maxPull - CANCEL_SHOT_DEADZONE_PX);
    this.drag.pullX = this.cutter.x - (rawDx / rawDist) * visualPull;
    this.drag.pullY = this.cutter.y - (rawDy / rawDist) * visualPull;
    this.drag.invalidForward = false;
  };

  private finishAim(e: PointerEvent, isCancel: boolean): void {
    if (!this.isAiming || e.pointerId !== this.activePointerId) return;

    try {
      if (this.canvas.hasPointerCapture?.(e.pointerId)) {
        this.canvas.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic pointer event
    }

    const { vx, vy, powerRatio } = this.lockedAim;
    const wasInvalid = this.drag.invalidForward;
    this.resetAimState();

    // Safe recovery on OS gesture interrupt, forward push, or deadzone release
    if (isCancel || wasInvalid || powerRatio <= 0 || vy > MIN_UPWARD_VY) return;

    const spin = computeDeterministicSpin(vx, powerRatio);
    this.lastLaunchVx = vx;
    this.lastLaunchVy = vy;
    this.lastLaunchSpin = spin;
    this.launchSharpener(this.currentTurnSpawnX, vx, vy, powerRatio, spin);
  }

  private onPointerUp = (e: PointerEvent): void => {
    this.finishAim(e, false);
  };

  private onPointerCancel = (e: PointerEvent): void => {
    this.finishAim(e, true);
  };

  private attachEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove, { passive: false });
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    window.addEventListener('resize', this.resizeCanvas);
    window.addEventListener('orientationchange', this.onOrientationChange);
    window.addEventListener('blur', this.resetAimState);
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.resizeCanvas();
      });
      this.resizeObserver.observe(this.stageWrap);
    }
  }
}
