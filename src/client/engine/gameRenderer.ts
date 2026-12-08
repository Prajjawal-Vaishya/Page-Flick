import {
  BOOK,
  CANCEL_SHOT_DEADZONE_PX,
  CUTTER_SIZE,
  LAUNCH,
  LOGICAL_H,
  LOGICAL_W,
  SHARPENER_COLORS,
} from '../../shared/constants';
import { getCutterById } from '../../shared/economy';
import { clamp, easeOutBack, easeOutCubic } from '../../shared/prng';
import type {
  ClassMonitorInfo,
  CutterId,
  GameMode,
  MarginStamp,
  SessionMark,
  SharpenerColor,
  TextbookData,
  TextbookPage,
} from '../../shared/types';
import { drawFlippingSpread, type FlipState } from './bookRenderer';
import { roundRectPath } from './canvasUtils';
import { drawClosedTextbookCover } from './deskRenderer';

export type ParticleKind = 'eraser' | 'water' | 'ruler' | 'direct';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: ParticleKind;
}

export interface StampOverlay {
  x: number;
  y: number;
  text: string;
  subtext: string;
  color: string;
  isHit: boolean;
  shouldFlip: boolean;
  endRunOnFinish?: boolean;
  timer: number;
  duration: number;
}

export interface RenderableScene {
  screen: 'start' | 'playing' | 'end';
  mode: GameMode;
  phase: 'aim' | 'ai_aim' | 'sliding' | 'settle' | 'revive_prompt' | 'stamp' | 'flipping';
  textbook: TextbookData;
  currentPage: TextbookPage;
  classMonitor: ClassMonitorInfo | null;
  p1ColorIdx: number;
  p1CutterId: CutterId;
  activeCutterId: CutterId;
  activeColor: SharpenerColor;
  activePlayer: 0 | 1;
  showOnboardingHint: boolean;
  clock: number;
  cutter: { x: number; y: number; angle: number };
  cutterTrail: ReadonlyArray<{ x: number; y: number }>;
  drag: { active: boolean; pullX: number; pullY: number; invalidForward: boolean };
  aiAnim: {
    timer: number;
    plan: { startX: number; pullX: number; pullY: number } | null;
  };
  stamp: StampOverlay | null;
  flip: FlipState | null;
  particles: readonly Particle[];
  sessionMarksByPage: Record<number, SessionMark[]>;
  stampsByPage: Record<number, MarginStamp[]>;
}

export function drawCutterTrail(
  ctx: CanvasRenderingContext2D,
  trail: ReadonlyArray<{ x: number; y: number }>,
  cutterId: CutterId,
): void {
  if (trail.length < 2) return;
  const item = getCutterById(cutterId);
  if (!item.trailColor) return;

  ctx.save();
  for (let i = 0; i < trail.length - 1; i++) {
    const t = (i + 1) / trail.length;
    const pt = trail[i];
    ctx.globalAlpha = t * (cutterId === 'brass' ? 0.55 : 0.42);
    ctx.fillStyle = item.trailColor;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4 + t * 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSharpener(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  colorObj: SharpenerColor,
  lifted = false,
  cutterId: CutterId = 'classic',
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const w = CUTTER_SIZE.w;
  const h = CUTTER_SIZE.h;

  ctx.fillStyle = lifted ? 'rgba(25, 13, 5, 0.34)' : 'rgba(25, 13, 5, 0.25)';
  const shOffset = lifted ? 6 : 3;
  roundRectPath(ctx, -w / 2 + 2, -h / 2 + shOffset, w, h, 6);
  ctx.fill();

  if (lifted) {
    ctx.scale(1.06, 1.06);
  }

  if (cutterId === 'brass') {
    // Brass Geometry Wedge: heavy chamfered metallic gold-brass body
    const brassGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    brassGrad.addColorStop(0, '#f3cf59');
    brassGrad.addColorStop(0.5, '#d4a017');
    brassGrad.addColorStop(1, '#8f6708');
    ctx.fillStyle = brassGrad;
    ctx.strokeStyle = '#4e3704';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -h / 2);
    ctx.lineTo(w / 2 - 2, -h / 2 + 2);
    ctx.lineTo(w / 2, h / 2 - 2);
    ctx.lineTo(-w / 2 + 4, h / 2);
    ctx.lineTo(-w / 2, h / 2 - 4);
    ctx.lineTo(-w / 2, -h / 2 + 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brushed metallic bevel & millimeter notch detail
    ctx.strokeStyle = 'rgba(255, 245, 200, 0.5)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 4, -h / 2 + 3);
    ctx.lineTo(w / 2 - 4, -h / 2 + 4);
    ctx.stroke();
  } else if (cutterId === 'neon-cyan') {
    // 90s Translucent Acrylic: semi-transparent cyan housing revealing inner pencil slot
    ctx.fillStyle = 'rgba(6, 182, 212, 0.72)';
    ctx.strokeStyle = '#0e7490';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 5.5);
    ctx.fill();
    ctx.stroke();

    // Inner visible conical pencil slot & bore
    ctx.fillStyle = 'rgba(12, 74, 110, 0.42)';
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 1, -7.5);
    ctx.lineTo(7, -3.2);
    ctx.lineTo(7, 3.2);
    ctx.lineTo(-w / 2 + 1, 7.5);
    ctx.closePath();
    ctx.fill();

    // Glossy acrylic highlight rim
    ctx.strokeStyle = 'rgba(207, 250, 254, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 5, -h / 2 + 2.5);
    ctx.lineTo(w / 2 - 5, -h / 2 + 2.5);
    ctx.stroke();
  } else if (cutterId === 'gold-crown') {
    // Backbencher Gold Edition: bright gold finish with crimson champion crest
    const goldGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    goldGrad.addColorStop(0, '#fef08a');
    goldGrad.addColorStop(0.5, '#facc15');
    goldGrad.addColorStop(1, '#ca8a04');
    ctx.fillStyle = goldGrad;
    ctx.strokeStyle = '#713f12';
    ctx.lineWidth = 1.7;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 5.5);
    ctx.fill();
    ctx.stroke();

    // Crimson side trim & grip bars
    ctx.fillStyle = '#b9382c';
    ctx.fillRect(-w / 2 + 2, -h / 2 + 2, 4, h - 4);
  } else {
    // Classic Plastic body
    const bodyGrad = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
    bodyGrad.addColorStop(0, colorObj.light);
    bodyGrad.addColorStop(0.55, colorObj.main);
    bodyGrad.addColorStop(1, colorObj.dark);
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#2b2620';
    ctx.lineWidth = 1.6;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 5.5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
    ctx.lineWidth = 1;
    [-7, -3, 1].forEach((gx) => {
      ctx.beginPath();
      ctx.moveTo(gx, -h / 2 + 2.5);
      ctx.lineTo(gx, -h / 2 + 5);
      ctx.moveTo(gx, h / 2 - 2.5);
      ctx.lineTo(gx, h / 2 - 5);
      ctx.stroke();
    });
  }

  // Steel cutting blade
  const bladeGrad = ctx.createLinearGradient(-10, -6, 6, 6);
  bladeGrad.addColorStop(0, '#f2f5f7');
  bladeGrad.addColorStop(0.5, '#bfc8ce');
  bladeGrad.addColorStop(1, '#879299');
  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = cutterId === 'neon-cyan' ? 'rgba(30, 41, 59, 0.78)' : '#3c4347';
  ctx.lineWidth = 1;
  ctx.fillRect(-11, -5.5, 18, 11);
  ctx.strokeRect(-11, -5.5, 18, 11);

  ctx.strokeStyle = '#24272a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-7, -3.5);
  ctx.lineTo(2, 3.5);
  ctx.stroke();

  if (cutterId === 'gold-crown') {
    // Crimson champion crown crest stamped on right plate
    ctx.fillStyle = '#b9382c';
    ctx.strokeStyle = '#450a0a';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(8, 3.5);
    ctx.lineTo(8, -2.5);
    ctx.lineTo(10.5, 0);
    ctx.lineTo(12, -4);
    ctx.lineTo(13.5, 0);
    ctx.lineTo(16, -2.5);
    ctx.lineTo(16, 3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    // Retaining screw
    ctx.fillStyle = cutterId === 'brass' ? '#fef3c7' : '#dfe5e8';
    ctx.strokeStyle = '#3a4044';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(11.5, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(9.5, -1.5);
    ctx.lineTo(13.5, 1.5);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawAimGuide(
  ctx: CanvasRenderingContext2D,
  startX: number,
  startY: number,
  pullX: number,
  pullY: number,
  colorObj: SharpenerColor,
  invalidForward: boolean,
): void {
  const dx = startX - pullX;
  const dy = startY - pullY;
  const dist = Math.hypot(dx, dy);

  if (invalidForward) {
    ctx.save();
    ctx.fillStyle = 'rgba(43, 38, 32, 0.85)';
    roundRectPath(ctx, startX - 58, startY - 46, 116, 24, 12);
    ctx.fill();
    ctx.fillStyle = '#fbf7ee';
    ctx.font = '700 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Pull back ↓ to flick', startX, startY - 30);
    ctx.restore();
    return;
  }

  if (dist <= CANCEL_SHOT_DEADZONE_PX) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(startX, startY, 24, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(251, 247, 238, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const clamped = Math.min(dist, LAUNCH.maxPull);
  const powerNorm = clamped / LAUNCH.maxPull;
  const ang = Math.atan2(dy, dx);
  const nearMax = powerNorm >= 0.82;

  ctx.save();

  ctx.strokeStyle = 'rgba(251, 247, 238, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(startX - Math.cos(ang) * clamped * 0.55, startY - Math.sin(ang) * clamped * 0.55);
  ctx.stroke();
  ctx.setLineDash([]);

  const dotCount = powerNorm >= 0.65 ? 6 : 5;
  const previewLen = 40 + powerNorm * 66;
  const dotFill = nearMax ? '#d14338' : '#3a3530';
  const dotStroke = nearMax ? '#fff0ec' : '#fbf7ee';

  for (let i = 1; i <= dotCount; i++) {
    const t = i / dotCount;
    const stepDist = 20 + t * previewLen;
    const px = startX + Math.cos(ang) * stepDist;
    const py = startY + Math.sin(ang) * stepDist;
    const r = 4.2 - t * 2.2;
    ctx.globalAlpha = 0.92 - t * 0.48;
    ctx.fillStyle = dotFill;
    ctx.strokeStyle = dotStroke;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.arc(startX, startY, 27, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(251, 247, 238, 0.25)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(startX, startY, 27, -Math.PI / 2, -Math.PI / 2 + powerNorm * Math.PI * 2);
  ctx.strokeStyle = nearMax ? '#d14338' : colorObj.light;
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.restore();
}

export function drawOnboardingHint(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  clock: number,
): void {
  const cycle = (clock % 1.8) / 1.8;
  const pull = Math.sin(Math.min(cycle * 1.4, 1) * Math.PI) * 52;
  const alpha = cycle < 0.78 ? 0.92 : Math.max(0, (1 - cycle) / 0.22);

  ctx.save();
  ctx.globalAlpha = alpha;

  ctx.strokeStyle = '#fbf7ee';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(sx, sy + 14);
  ctx.lineTo(sx, sy + 18 + pull);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = 'rgba(251, 247, 238, 0.92)';
  ctx.beginPath();
  ctx.arc(sx, sy + 18 + pull, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2b2620';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = 'rgba(43, 38, 32, 0.82)';
  roundRectPath(ctx, sx + 26, sy - 10, 134, 24, 12);
  ctx.fill();
  ctx.fillStyle = '#fbf7ee';
  ctx.font = '700 11.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Drag back & release', sx + 93, sy + 6);

  ctx.restore();
}

export function drawParticles(ctx: CanvasRenderingContext2D, particles: readonly Particle[]): void {
  ctx.save();
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    if (!p.active) continue;
    const t = clamp(1 - p.life / p.maxLife, 0, 1);
    ctx.globalAlpha = p.kind === 'water' ? t * 0.65 : t * 0.9;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.45 + 0.55 * t), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawStamp(ctx: CanvasRenderingContext2D, stamp: StampOverlay): void {
  const t = Math.min(1, stamp.timer / 0.16);
  const scale = t < 1 ? 1.55 - 0.55 * easeOutBack(t) : 1;
  const fade =
    stamp.timer > stamp.duration - 0.18
      ? Math.max(0, (stamp.duration - stamp.timer) / 0.18)
      : 1;

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.translate(stamp.x, stamp.y);
  ctx.rotate(-0.08);
  ctx.scale(scale, scale);

  const w = 186;
  const h = 54;
  ctx.fillStyle = 'rgba(251, 247, 238, 0.95)';
  ctx.strokeStyle = stamp.color;
  ctx.lineWidth = 3;
  roundRectPath(ctx, -w / 2, -h / 2, w, h, 8);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = stamp.color;
  ctx.lineWidth = 1;
  ctx.strokeRect(-w / 2 + 4, -h / 2 + 4, w - 8, h - 8);

  ctx.fillStyle = stamp.color;
  ctx.font = '800 15.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(stamp.text, 0, -2);

  ctx.font = '700 11px sans-serif';
  ctx.fillText(stamp.subtext, 0, 15);
  ctx.restore();
}

export function renderGameScene(
  ctx: CanvasRenderingContext2D,
  deskCacheCanvas: HTMLCanvasElement | null,
  pageCacheCanvas: HTMLCanvasElement | null,
  scene: RenderableScene,
): void {
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

  if (deskCacheCanvas) {
    ctx.drawImage(deskCacheCanvas, 0, 0, LOGICAL_W, LOGICAL_H);
  }

  if (scene.screen === 'start') {
    drawClosedTextbookCover(ctx, scene.textbook, scene.classMonitor);
    drawSharpener(
      ctx,
      264,
      LAUNCH.y,
      -0.1,
      SHARPENER_COLORS[scene.p1ColorIdx],
      false,
      scene.p1CutterId,
    );
    return;
  }

  if (scene.phase === 'flipping' && scene.flip) {
    drawFlippingSpread(
      ctx,
      scene.textbook,
      scene.flip,
      scene.sessionMarksByPage,
      scene.stampsByPage,
      scene.mode,
    );
  } else if (pageCacheCanvas) {
    ctx.drawImage(pageCacheCanvas, 0, 0, LOGICAL_W, LOGICAL_H);
  }

  if (scene.screen === 'playing') {
    if (scene.phase === 'aim' && scene.drag.active) {
      drawAimGuide(
        ctx,
        scene.cutter.x,
        scene.cutter.y,
        scene.drag.pullX,
        scene.drag.pullY,
        scene.activeColor,
        scene.drag.invalidForward,
      );
    } else if (scene.phase === 'ai_aim' && scene.aiAnim.plan && scene.aiAnim.timer > 0.35) {
      const pullProg = clamp((scene.aiAnim.timer - 0.35) / 0.62, 0, 1);
      const eased = easeOutCubic(pullProg);
      const p = scene.aiAnim.plan;
      const curPullX = p.startX + (p.pullX - p.startX) * eased;
      const curPullY = LAUNCH.y + (p.pullY - LAUNCH.y) * eased;
      drawAimGuide(ctx, p.startX, LAUNCH.y, curPullX, curPullY, scene.activeColor, false);
    }

    if (
      scene.showOnboardingHint &&
      scene.phase === 'aim' &&
      scene.activePlayer === 0 &&
      !scene.drag.active
    ) {
      drawOnboardingHint(ctx, scene.cutter.x, scene.cutter.y, scene.clock);
    }

    if (scene.phase === 'sliding') {
      drawCutterTrail(ctx, scene.cutterTrail, scene.activeCutterId);
    }

    drawParticles(ctx, scene.particles);

    let drawX = scene.cutter.x;
    let drawY = scene.cutter.y;
    let lifted = false;

    if (scene.phase === 'aim' && scene.drag.active && !scene.drag.invalidForward) {
      const dx = scene.drag.pullX - scene.cutter.x;
      const dy = scene.drag.pullY - scene.cutter.y;
      const d = Math.hypot(dx, dy);
      if (d > CANCEL_SHOT_DEADZONE_PX) {
        const pullback = Math.min(d, LAUNCH.maxPull) * 0.22;
        drawX += (dx / d) * pullback;
        drawY += (dy / d) * pullback;
        lifted = true;
      }
    } else if (scene.phase === 'ai_aim' && scene.aiAnim.plan && scene.aiAnim.timer > 0.35) {
      const pullProg = clamp((scene.aiAnim.timer - 0.35) / 0.62, 0, 1);
      const p = scene.aiAnim.plan;
      drawX = p.startX + (p.pullX - p.startX) * easeOutCubic(pullProg) * 0.22;
      drawY = LAUNCH.y + (p.pullY - LAUNCH.y) * easeOutCubic(pullProg) * 0.22;
      lifted = true;
    }

    if (scene.phase !== 'flipping') {
      drawSharpener(
        ctx,
        drawX,
        drawY,
        scene.cutter.angle,
        scene.activeColor,
        lifted,
        scene.activeCutterId,
      );
    }

    if (scene.stamp) {
      drawStamp(ctx, scene.stamp);
    }
  } else {
    drawSharpener(
      ctx,
      BOOK.spineX,
      LAUNCH.y,
      -0.1,
      SHARPENER_COLORS[scene.p1ColorIdx],
      false,
      scene.p1CutterId,
    );
  }
}
