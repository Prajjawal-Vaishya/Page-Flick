import { BOOK, CUTTER_SIZE, LAUNCH, LOGICAL_H, LOGICAL_W, SHARPENER_COLORS } from '../../shared/constants';
import { clamp, easeOutBack, easeOutCubic } from '../../shared/prng';
import type {
  ClassMonitorInfo,
  EraserObstacle,
  GameMode,
  MarginStamp,
  SessionMark,
  SharpenerColor,
  TextbookData,
  TextbookPage,
} from '../../shared/types';
import { drawBookShell, drawFlippingSpread, drawPageHalf, drawSpineShading, type FlipState } from './bookRenderer';
import { roundRectPath } from './canvasUtils';
import { drawClosedTextbookCover } from './deskRenderer';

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
  phase: 'aim' | 'ai_aim' | 'sliding' | 'stamp' | 'flipping';
  textbook: TextbookData;
  currentPage: TextbookPage;
  classMonitor: ClassMonitorInfo | null;
  p1ColorIdx: number;
  activeColor: SharpenerColor;
  activePlayer: 0 | 1;
  showOnboardingHint: boolean;
  clock: number;
  cutter: { x: number; y: number; angle: number };
  drag: { active: boolean; pullX: number; pullY: number; invalidForward: boolean };
  aiAnim: {
    timer: number;
    plan: { startX: number; pullX: number; pullY: number } | null;
  };
  stamp: StampOverlay | null;
  flip: FlipState | null;
  sessionMarksByPage: Record<number, SessionMark[]>;
  stampsByPage: Record<number, MarginStamp[]>;
}

export function drawEraser(ctx: CanvasRenderingContext2D, obs: EraserObstacle): void {
  ctx.save();
  ctx.translate(obs.x + obs.w / 2, obs.y + obs.h / 2);
  ctx.rotate(obs.angle);

  ctx.fillStyle = 'rgba(43, 32, 20, 0.22)';
  roundRectPath(ctx, -obs.w / 2 + 2, -obs.h / 2 + 3, obs.w, obs.h, 4);
  ctx.fill();

  const pinkW = obs.w * 0.66;
  ctx.fillStyle = '#e3949c';
  roundRectPath(ctx, -obs.w / 2, -obs.h / 2, pinkW + 3, obs.h, 3.5);
  ctx.fill();

  ctx.fillStyle = '#6c89a8';
  roundRectPath(ctx, -obs.w / 2 + pinkW - 2, -obs.h / 2, obs.w - pinkW + 2, obs.h, 3.5);
  ctx.fill();

  ctx.fillStyle = '#fbf7ee';
  ctx.fillRect(-obs.w / 2 + pinkW - 6, -obs.h / 2, 7, obs.h);

  ctx.strokeStyle = '#4e3f35';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, -obs.w / 2, -obs.h / 2, obs.w, obs.h, 3.5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(78, 42, 46, 0.62)';
  ctx.font = '700 7.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ERASER', -obs.w * 0.16, 2.5);

  ctx.restore();
}

export function drawSharpener(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  colorObj: SharpenerColor,
  lifted = false,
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

  const bladeGrad = ctx.createLinearGradient(-10, -6, 6, 6);
  bladeGrad.addColorStop(0, '#f2f5f7');
  bladeGrad.addColorStop(0.5, '#bfc8ce');
  bladeGrad.addColorStop(1, '#879299');
  ctx.fillStyle = bladeGrad;
  ctx.strokeStyle = '#3c4347';
  ctx.lineWidth = 1;
  ctx.fillRect(-11, -5.5, 18, 11);
  ctx.strokeRect(-11, -5.5, 18, 11);

  ctx.strokeStyle = '#24272a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-7, -3.5);
  ctx.lineTo(2, 3.5);
  ctx.stroke();

  ctx.fillStyle = '#dfe5e8';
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

  if (dist < LAUNCH.minPull) return;

  const clamped = Math.min(dist, LAUNCH.maxPull);
  const powerNorm = clamped / LAUNCH.maxPull;
  const ang = Math.atan2(dy, dx);

  ctx.save();

  ctx.strokeStyle = 'rgba(251, 247, 238, 0.45)';
  ctx.lineWidth = 2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(startX - Math.cos(ang) * clamped * 0.55, startY - Math.sin(ang) * clamped * 0.55);
  ctx.stroke();

  const previewLen = 58 + powerNorm * 165;
  ctx.strokeStyle = 'rgba(251, 247, 238, 0.86)';
  ctx.lineWidth = 2.6;
  ctx.setLineDash([6, 7]);
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(startX + Math.cos(ang) * previewLen, startY + Math.sin(ang) * previewLen);
  ctx.stroke();
  ctx.setLineDash([]);

  const tipX = startX + Math.cos(ang) * previewLen;
  const tipY = startY + Math.sin(ang) * previewLen;
  ctx.fillStyle = '#fbf7ee';
  ctx.beginPath();
  ctx.moveTo(tipX, tipY);
  ctx.lineTo(tipX - Math.cos(ang - 0.45) * 10, tipY - Math.sin(ang - 0.45) * 10);
  ctx.lineTo(tipX - Math.cos(ang + 0.45) * 10, tipY - Math.sin(ang + 0.45) * 10);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(startX, startY, 27, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(251, 247, 238, 0.25)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(startX, startY, 27, -Math.PI / 2, -Math.PI / 2 + powerNorm * Math.PI * 2);
  ctx.strokeStyle = powerNorm > 0.85 ? '#f4be55' : colorObj.light;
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

  const w = 176;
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
  deskBuffer: HTMLCanvasElement | null,
  scene: RenderableScene,
): void {
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

  if (deskBuffer) {
    ctx.drawImage(deskBuffer, 0, 0);
  }

  // On the Start screen, show the closed cloth Textbook Cover with Today's Class Monitor stamped on it
  if (scene.screen === 'start') {
    drawClosedTextbookCover(ctx, scene.textbook, scene.classMonitor);
    drawSharpener(ctx, 264, LAUNCH.y, -0.1, SHARPENER_COLORS[scene.p1ColorIdx], false);
    return;
  }

  drawBookShell(ctx, scene.textbook);

  if (scene.phase === 'flipping' && scene.flip) {
    drawFlippingSpread(
      ctx,
      scene.textbook,
      scene.flip,
      scene.sessionMarksByPage,
      scene.stampsByPage,
      scene.mode,
    );
  } else {
    const page = scene.currentPage;
    const stamps = scene.stampsByPage[page.index] ?? [];
    drawPageHalf(
      ctx,
      scene.textbook,
      page,
      'left',
      scene.sessionMarksByPage[page.index],
      stamps,
      scene.mode,
    );
    drawPageHalf(
      ctx,
      scene.textbook,
      page,
      'right',
      scene.sessionMarksByPage[page.index],
      stamps,
      scene.mode,
    );
    drawSpineShading(ctx, page.spineFactor);

    for (const obs of page.obstacles) {
      drawEraser(ctx, obs);
    }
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

    if (scene.showOnboardingHint && scene.phase === 'aim' && scene.activePlayer === 0 && !scene.drag.active) {
      drawOnboardingHint(ctx, scene.cutter.x, scene.cutter.y, scene.clock);
    }

    let drawX = scene.cutter.x;
    let drawY = scene.cutter.y;
    let lifted = false;

    if (scene.phase === 'aim' && scene.drag.active && !scene.drag.invalidForward) {
      const dx = scene.drag.pullX - scene.cutter.x;
      const dy = scene.drag.pullY - scene.cutter.y;
      const d = Math.hypot(dx, dy);
      if (d >= LAUNCH.minPull) {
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
      drawSharpener(ctx, drawX, drawY, scene.cutter.angle, scene.activeColor, lifted);
    }

    if (scene.stamp) {
      drawStamp(ctx, scene.stamp);
    }
  } else {
    drawSharpener(ctx, BOOK.spineX, LAUNCH.y, -0.1, SHARPENER_COLORS[scene.p1ColorIdx], false);
  }
}
