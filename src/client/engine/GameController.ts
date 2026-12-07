import { BOOK, FIXED_DT, LAUNCH, LOGICAL_H, LOGICAL_W, SHARPENER_COLORS } from '../../shared/constants';
import {
  computeDeterministicSpin,
  evaluateShot,
  isInsideBookBounds,
  planBenchmateShot,
  stepCutterPhysics,
  type PlannedBenchmateShot,
} from '../../shared/physics';
import { clamp, mulberry32 } from '../../shared/prng';
import type { ShotHighlight } from '../../shared/scorecard';
import { generateDailyTextbook, generateEndlessPage } from '../../shared/textbook';
import type {
  ClassMonitorInfo,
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
import type { FlipState } from './bookRenderer';
import { buildDeskBuffer } from './deskRenderer';
import { renderGameScene, type StampOverlay } from './gameRenderer';
import { SoundEngine } from './sound';

export interface HudSnapshot {
  screen: 'start' | 'playing' | 'end';
  mode: GameMode;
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
  totalPages: number | null; // null for Endless
  tierLabel: string;
  consecutiveMisses: number;
  bullseyeStreak: number;
  muted: boolean;
}

export interface MissPromptEvent {
  pageIndex: number;
  pageNumber: number;
  diagramShortName: string;
}

export interface MatchSummary {
  mode: GameMode;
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
  onMatchEnd: (summary: MatchSummary) => void;
  onRequestPageCommunity?: (pageIndex: number) => void;
}

export class GameController {
  private canvas: HTMLCanvasElement;
  private stageWrap: HTMLElement;
  private ctx: CanvasRenderingContext2D;
  private deskBuffer: HTMLCanvasElement | null = null;
  public readonly sound = new SoundEngine();

  private callbacks: ControllerCallbacks;
  public textbook: TextbookData;
  private endlessPages = new Map<number, TextbookPage>();
  private communityMarksByPage: Record<number, PencilMark[]> = {};
  private stampsByPage: Record<number, MarginStamp[]> = {};

  private currentUser: PlayerProfile | null = null;
  private classMonitor: ClassMonitorInfo | null = null;
  private ghostOpponent: DuelGhostRun | null = null;
  private ghostShotsByPage = new Map<number, RecordedShot[]>();
  private ghostCursorByPage = new Map<number, number>();

  private screen: 'start' | 'playing' | 'end' = 'start';
  private mode: GameMode = 'duel';
  private phase: 'aim' | 'ai_aim' | 'sliding' | 'stamp' | 'flipping' = 'aim';
  private p1ColorIdx = 0;
  private p2ColorIdx = 1;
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
  private aiRng = mulberry32(12345);
  private showOnboardingHint = true;

  private recordedShots: RecordedShot[] = [];
  private recordedMarks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }> = [];
  private p1HitHighlights: ShotHighlight[] = [];
  private sessionMarksByPage: Record<number, SessionMark[]> = {};

  private cutter: { x: number; y: number; vx: number; vy: number; angle: number; spin: number } = {
    x: BOOK.spineX,
    y: LAUNCH.y,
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
    pullX: BOOK.spineX,
    pullY: LAUNCH.y,
    invalidForward: false,
  };
  private currentLaunchMeta: { startX: number; powerNorm: number } = { startX: BOOK.spineX, powerNorm: 0 };

  private aiAnim: { timer: number; plan: PlannedBenchmateShot | null } = { timer: 0, plan: null };
  private stamp: StampOverlay | null = null;
  private flip: FlipState | null = null;
  private bannerTimer = 0;
  private clock = 0;

  private rafId = 0;
  private lastTimestamp = 0;
  private accumulator = 0;
  private destroyed = false;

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
    this.deskBuffer = buildDeskBuffer();

    this.attachEvents();
    this.resizeCanvas();
    this.emitHud();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('resize', this.resizeCanvas);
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
    this.classMonitor = params.classMonitor;
    this.ghostOpponent = params.ghostOpponent;
    this.communityMarksByPage = params.communityMarksByPage;
    this.stampsByPage = params.marginStampsByPage;

    // Merge server community marks onto daily textbook pages
    for (const page of this.textbook.pages) {
      const serverMarks = this.communityMarksByPage[page.index];
      if (serverMarks && serverMarks.length > 0) {
        page.classroomMarks = [...serverMarks, ...page.classroomMarks.slice(0, 4)];
      }
    }

    // Index real Redditor ghost shots by page for exact playback
    this.ghostShotsByPage.clear();
    if (this.ghostOpponent) {
      for (const shot of this.ghostOpponent.shots) {
        const list = this.ghostShotsByPage.get(shot.pageIndex) ?? [];
        list.push(shot);
        this.ghostShotsByPage.set(shot.pageIndex, list);
      }
    }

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
  }

  public addLiveMarginStamp(stamp: MarginStamp): void {
    const existing = this.stampsByPage[stamp.pageIndex] ?? [];
    this.stampsByPage[stamp.pageIndex] = [stamp, ...existing.filter((s) => s.id !== stamp.id)].slice(0, 12);
    this.sound.playPencilDoodle();
  }

  public setP1ColorIndex(idx: number): void {
    this.p1ColorIdx = idx;
    this.p2ColorIdx =
      this.ghostOpponent && this.ghostOpponent.colorIdx !== idx
        ? this.ghostOpponent.colorIdx
        : (idx + 1) % SHARPENER_COLORS.length;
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
    this.drag.active = false;
    this.bannerTimer = 0;
    this.callbacks.onBannerChange(null);
    this.callbacks.onMissPrompt(null);
    this.emitHud();
  }

  public startMatch(mode: GameMode): void {
    this.sound.unlock();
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
    this.aiRng = mulberry32(this.textbook.seedHash);
    this.ghostCursorByPage.clear();
    this.recordedShots = [];
    this.recordedMarks = [];
    this.p1HitHighlights = [];
    this.sessionMarksByPage = {};
    this.stamp = null;
    this.flip = null;
    this.showOnboardingHint = true;

    if (mode === 'endless') {
      this.endlessPages.clear();
      this.getPage(0);
    }

    this.p2ColorIdx =
      mode === 'duel' && this.ghostOpponent && this.ghostOpponent.colorIdx !== this.p1ColorIdx
        ? this.ghostOpponent.colorIdx
        : (this.p1ColorIdx + 1) % SHARPENER_COLORS.length;

    this.callbacks.onMissPrompt(null);
    this.prepareTurn();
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
    if (this.ghostOpponent) {
      return `u/${this.ghostOpponent.username}`;
    }
    return `u/${this.textbook.fallbackBenchmate.username}`;
  }

  private getActiveColor(): SharpenerColor {
    return SHARPENER_COLORS[this.activePlayer === 0 ? this.p1ColorIdx : this.p2ColorIdx];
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
      p1Name: this.getPlayerDisplayName(0),
      p1Snoovatar: this.mode === 'passplay' ? null : (this.currentUser?.snoovatarUrl ?? null),
      p1Color: SHARPENER_COLORS[this.p1ColorIdx],
      p1Score: this.scores[0],
      p2Name: this.getPlayerDisplayName(1),
      p2Snoovatar:
        this.mode === 'duel'
          ? (this.ghostOpponent?.snoovatarUrl ?? null)
          : this.mode === 'endless'
            ? (this.classMonitor?.snoovatarUrl ?? null)
            : null,
      p2Color: SHARPENER_COLORS[this.p2ColorIdx],
      p2Score: this.mode === 'endless' ? (this.classMonitor?.score ?? 0) : this.scores[1],
      activePlayer: this.activePlayer,
      pageNumber: this.pageIndex + 1,
      totalPages: this.mode === 'endless' ? null : 10,
      tierLabel: page.tierLabel,
      consecutiveMisses: this.consecutiveMisses,
      bullseyeStreak: this.endlessBullseyeStreak,
      muted: this.sound.muted,
    });
  }

  private prepareTurn(): void {
    this.cutter.x = BOOK.spineX;
    this.cutter.y = LAUNCH.y;
    this.cutter.vx = 0;
    this.cutter.vy = 0;
    this.cutter.angle = 0;
    this.cutter.spin = 0;
    this.drag.active = false;
    this.stamp = null;

    this.emitHud();

    if (this.mode === 'duel' && this.activePlayer === 1) {
      this.phase = 'ai_aim';
      this.canvas.classList.add('is-locked');
      const page = this.getPage(this.pageIndex);
      const plan = this.resolveOpponentShot(page);
      this.cutter.x = plan.startX;
      this.aiAnim = { timer: 0, plan };
      const oppName = this.getPlayerDisplayName(1);
      this.showBanner(
        this.ghostOpponent
          ? `${oppName}'s recorded flick...`
          : `${oppName} is lining up...`,
        1.25,
      );
    } else {
      this.phase = 'aim';
      this.canvas.classList.remove('is-locked');
      const label =
        this.mode === 'passplay'
          ? `${this.getPlayerDisplayName(this.activePlayer)}'s Turn`
          : this.mode === 'endless'
            ? `Page ${this.pageIndex + 1} (${this.getPage(this.pageIndex).tierLabel}) — Don't miss!`
            : 'Your Turn — Hit the diagram';
      this.showBanner(label, 1.8);
    }
  }

  private resolveOpponentShot(page: TextbookPage): PlannedBenchmateShot {
    const ghostShots = this.ghostShotsByPage.get(page.index);
    const cursor = this.ghostCursorByPage.get(page.index) ?? 0;
    if (ghostShots && cursor < ghostShots.length) {
      const rec = ghostShots[cursor];
      this.ghostCursorByPage.set(page.index, cursor + 1);
      return {
        startX: clamp(rec.startX, LAUNCH.minX, LAUNCH.maxX),
        pullX: rec.startX - rec.vx / LAUNCH.powerScale,
        pullY: LAUNCH.y - rec.vy / LAUNCH.powerScale,
        vx: rec.vx,
        vy: rec.vy,
        powerNorm: rec.powerNorm,
        spin: rec.spin,
      };
    }

    return planBenchmateShot(
      page,
      this.aiRng,
      this.textbook.fallbackBenchmate.skill,
      this.aiConsecutiveHits,
    );
  }

  private launchSharpener(startX: number, vx: number, vy: number, powerNorm: number, spin: number): void {
    this.currentLaunchMeta = { startX, powerNorm };
    this.cutter.vx = vx;
    this.cutter.vy = vy;
    this.cutter.spin = spin;
    this.phase = 'sliding';
    this.drag.active = false;
    this.canvas.classList.remove('is-dragging');
    this.sound.playSlide(powerNorm);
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
    }

    // Record P1's shot for Duel ghost uploads + community pencil marks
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
      if (isDirect) this.stats[this.activePlayer].direct++;
      else this.stats[this.activePlayer].edge++;

      this.consecutiveMisses = 0;
      if (this.activePlayer === 1) this.aiConsecutiveHits++;
      else this.aiConsecutiveHits = 0;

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
        text: isDirect ? '✓ DIRECT HIT! +2' : '✓ EDGE TOUCH! +1',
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
      // Miss!
      this.stats[this.activePlayer].misses++;
      this.consecutiveMisses++;
      this.aiConsecutiveHits = 0;
      this.sound.playMiss();
      this.emitHud();

      // Trigger Class Margin Stamp opportunity whenever a human player misses
      if (this.activePlayer === 0) {
        const primaryDiag = page.diagrams[0]?.shortName ?? 'Diagram';
        this.callbacks.onMissPrompt({
          pageIndex: page.index,
          pageNumber: page.index + 1,
          diagramShortName: primaryDiag,
        });
      }

      if (this.mode === 'endless') {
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
    // Prefer Direct Hits on the latest (hardest) page for great "Beat my 14 pts on Page 7's Microscope" lines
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
      p1Name: this.getPlayerDisplayName(0),
      p1Snoovatar: this.mode === 'passplay' ? null : (this.currentUser?.snoovatarUrl ?? null),
      p1Score: this.scores[0],
      p1Stats: { ...this.stats[0] },
      p2Name: this.getPlayerDisplayName(1),
      p2Snoovatar: this.mode === 'duel' ? (this.ghostOpponent?.snoovatarUrl ?? null) : null,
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
      isBotOpponent: this.mode === 'duel' && !this.ghostOpponent,
    };

    this.callbacks.onMatchEnd(summary);
  }

  private lastLaunchVx = 0;
  private lastLaunchVy = 0;
  private lastLaunchSpin = 0;

  private updateSimulation(dt: number): void {
    this.clock += dt;

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) {
        this.callbacks.onBannerChange(null);
      }
    }

    if (this.screen !== 'playing') return;

    if (this.phase === 'ai_aim' && this.aiAnim.plan) {
      this.aiAnim.timer += dt;
      if (this.aiAnim.timer >= 1.08) {
        const p = this.aiAnim.plan;
        this.lastLaunchVx = p.vx;
        this.lastLaunchVy = p.vy;
        this.lastLaunchSpin = p.spin;
        this.launchSharpener(p.startX, p.vx, p.vy, p.powerNorm, p.spin);
      }
    } else if (this.phase === 'sliding') {
      const page = this.getPage(this.pageIndex);
      const bounced = stepCutterPhysics(this.cutter, page.obstacles, page.spineFactor);
      if (bounced) {
        this.sound.playBounce();
      }
      if (this.cutter.vx === 0 && this.cutter.vy === 0) {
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
        this.prepareTurn();
      }
    }
  }

  private loop = (ts: number): void => {
    if (this.destroyed) return;
    if (!this.lastTimestamp) this.lastTimestamp = ts;
    const frameDt = Math.min(0.05, (ts - this.lastTimestamp) / 1000);
    this.lastTimestamp = ts;

    this.accumulator += frameDt;
    while (this.accumulator >= FIXED_DT) {
      this.updateSimulation(FIXED_DT);
      this.accumulator -= FIXED_DT;
    }

    renderGameScene(this.ctx, this.deskBuffer, {
      screen: this.screen,
      mode: this.mode,
      phase: this.phase,
      textbook: this.textbook,
      currentPage: this.getPage(this.pageIndex),
      classMonitor: this.classMonitor,
      p1ColorIdx: this.p1ColorIdx,
      activeColor: this.getActiveColor(),
      activePlayer: this.activePlayer,
      showOnboardingHint: this.showOnboardingHint,
      clock: this.clock,
      cutter: this.cutter,
      drag: this.drag,
      aiAnim: this.aiAnim,
      stamp: this.stamp,
      flip: this.flip,
      sessionMarksByPage: this.sessionMarksByPage,
      stampsByPage: this.stampsByPage,
    });

    this.rafId = requestAnimationFrame(this.loop);
  };

  public resizeCanvas = (): void => {
    const rect = this.stageWrap.getBoundingClientRect();
    const availW = Math.max(260, rect.width);
    const availH = Math.max(200, rect.height);
    const targetRatio = LOGICAL_W / LOGICAL_H;

    let cssW = availW;
    let cssH = availW / targetRatio;
    if (cssH > availH) {
      cssH = availH;
      cssW = availH * targetRatio;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.style.width = `${Math.floor(cssW)}px`;
    this.canvas.style.height = `${Math.floor(cssH)}px`;
    this.canvas.width = Math.round(LOGICAL_W * dpr);
    this.canvas.height = Math.round(LOGICAL_H * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  private clientToLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  }

  private onPointerDown = (e: PointerEvent): void => {
    if (this.screen !== 'playing' || this.phase !== 'aim') return;
    if (this.mode === 'duel' && this.activePlayer === 1) return;

    this.sound.unlock();
    const pt = this.clientToLogical(e.clientX, e.clientY);
    const distToCutter = Math.hypot(pt.x - this.cutter.x, pt.y - this.cutter.y);
    const inLaunchStrip = pt.y >= LAUNCH.zoneTop && pt.y <= LOGICAL_H;
    if (distToCutter > 64 && !inLaunchStrip) return;

    if (distToCutter > 42 && inLaunchStrip) {
      this.cutter.x = clamp(pt.x, LAUNCH.minX, LAUNCH.maxX);
    }

    this.showOnboardingHint = false;
    this.drag.active = true;
    this.drag.pointerId = e.pointerId;
    this.drag.pullX = this.cutter.x;
    this.drag.pullY = this.cutter.y;
    this.drag.invalidForward = false;
    this.canvas.classList.add('is-dragging');
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.drag.active || e.pointerId !== this.drag.pointerId) return;
    const pt = this.clientToLogical(e.clientX, e.clientY);
    this.drag.pullX = pt.x;
    this.drag.pullY = pt.y;
    this.drag.invalidForward = pt.y < this.cutter.y - 14;
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (!this.drag.active || e.pointerId !== this.drag.pointerId) return;
    this.drag.active = false;
    this.drag.pointerId = null;
    this.canvas.classList.remove('is-dragging');

    if (this.drag.invalidForward) return;

    const dx = this.cutter.x - this.drag.pullX;
    const dy = this.cutter.y - this.drag.pullY;
    const dist = Math.hypot(dx, dy);
    if (dist < LAUNCH.minPull) return;

    const clamped = Math.min(dist, LAUNCH.maxPull);
    const speed = clamped * LAUNCH.powerScale;
    const ang = Math.atan2(dy, dx);
    const vx = Math.cos(ang) * speed;
    const vy = Math.sin(ang) * speed;
    const powerNorm = clamped / LAUNCH.maxPull;
    const spin = computeDeterministicSpin(vx, powerNorm);

    this.lastLaunchVx = vx;
    this.lastLaunchVy = vy;
    this.lastLaunchSpin = spin;
    this.launchSharpener(this.cutter.x, vx, vy, powerNorm, spin);
  };

  private attachEvents(): void {
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('resize', this.resizeCanvas);
  }
}
