import { BOOK, LOGICAL_H, LOGICAL_W } from '../../shared/constants';
import { easeInOutCubic } from '../../shared/prng';
import type {
  DeskObstacle,
  GameMode,
  MarginStamp,
  SessionMark,
  TextbookData,
  TextbookPage,
  WaterStainZone,
} from '../../shared/types';
import { createOffscreenLayer, getClampedDpr, roundRectPath } from './canvasUtils';
import { drawIllustration } from './illustrations';

export interface FlipState {
  fromPage: TextbookPage;
  toPage: TextbookPage;
  progress: number;
}

export function drawBookShell(ctx: CanvasRenderingContext2D, textbook: TextbookData): void {
  ctx.save();
  ctx.fillStyle = 'rgba(28, 14, 5, 0.42)';
  roundRectPath(ctx, BOOK.x - 4, BOOK.y + 8, BOOK.w + 12, BOOK.h + 10, 10);
  ctx.fill();

  ctx.fillStyle = textbook.subject.coverTint;
  ctx.strokeStyle = textbook.subject.coverSpine;
  ctx.lineWidth = 2;
  roundRectPath(ctx, BOOK.x - 8, BOOK.y - 5, BOOK.w + 16, BOOK.h + 14, 7);
  ctx.fill();
  ctx.stroke();

  for (let i = 4; i >= 1; i--) {
    ctx.fillStyle = i % 2 === 0 ? '#dfd2b9' : '#eee3cd';
    ctx.strokeStyle = '#bda989';
    ctx.lineWidth = 0.8;
    ctx.fillRect(BOOK.x - i * 1.1, BOOK.y + i * 1.4, BOOK.w + i * 2.2, BOOK.h + i * 1.1);
    ctx.strokeRect(BOOK.x - i * 1.1, BOOK.y + i * 1.4, BOOK.w + i * 2.2, BOOK.h + i * 1.1);
  }

  ctx.fillStyle = '#fbf7ee';
  ctx.strokeStyle = '#bfa989';
  ctx.lineWidth = 1.2;
  ctx.fillRect(BOOK.x, BOOK.y, BOOK.w, BOOK.h);
  ctx.strokeRect(BOOK.x, BOOK.y, BOOK.w, BOOK.h);
  ctx.restore();
}

export function drawSpineShading(
  ctx: CanvasRenderingContext2D,
  spineFactor = 1,
  hasDeepSpine = false,
): void {
  const halfSpan = hasDeepSpine ? 52 : 36;
  const intensity = Math.min(0.46, (hasDeepSpine ? 0.29 : 0.22) * spineFactor);
  const spineGrad = ctx.createLinearGradient(BOOK.spineX - halfSpan, 0, BOOK.spineX + halfSpan, 0);
  spineGrad.addColorStop(0, 'rgba(74, 54, 34, 0)');
  spineGrad.addColorStop(0.35, hasDeepSpine ? 'rgba(60, 42, 24, 0.14)' : 'rgba(74, 54, 34, 0.08)');
  spineGrad.addColorStop(0.49, `rgba(48, 33, 18, ${intensity})`);
  spineGrad.addColorStop(0.51, `rgba(48, 33, 18, ${intensity})`);
  spineGrad.addColorStop(0.65, hasDeepSpine ? 'rgba(60, 42, 24, 0.14)' : 'rgba(74, 54, 34, 0.08)');
  spineGrad.addColorStop(1, 'rgba(74, 54, 34, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(BOOK.spineX - halfSpan, BOOK.y, halfSpan * 2, BOOK.h);

  ctx.strokeStyle = hasDeepSpine ? 'rgba(48, 32, 18, 0.55)' : 'rgba(62, 44, 26, 0.34)';
  ctx.lineWidth = hasDeepSpine ? 1.5 : 1;
  ctx.beginPath();
  ctx.moveTo(BOOK.spineX, BOOK.y);
  ctx.lineTo(BOOK.spineX, BOOK.y + BOOK.h);
  ctx.stroke();

  if (hasDeepSpine) {
    ctx.strokeStyle = 'rgba(72, 50, 30, 0.25)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(BOOK.spineX - 28, BOOK.y + 8);
    ctx.lineTo(BOOK.spineX - 28, BOOK.y + BOOK.h - 8);
    ctx.moveTo(BOOK.spineX + 28, BOOK.y + 8);
    ctx.lineTo(BOOK.spineX + 28, BOOK.y + BOOK.h - 8);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

export function drawWaterStain(ctx: CanvasRenderingContext2D, zone: WaterStainZone): void {
  ctx.save();
  ctx.translate(zone.x, zone.y);
  ctx.rotate(zone.angle ?? 0);

  // Soft translucent wet paper stain wash
  const grad = ctx.createRadialGradient(0, 0, Math.min(zone.rx, zone.ry) * 0.2, 0, 0, Math.max(zone.rx, zone.ry));
  grad.addColorStop(0, 'rgba(130, 186, 224, 0.14)');
  grad.addColorStop(0.72, 'rgba(122, 178, 218, 0.22)');
  grad.addColorStop(0.95, 'rgba(92, 148, 188, 0.30)');
  grad.addColorStop(1, 'rgba(92, 148, 188, 0.04)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(0, 0, zone.rx, zone.ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer water-stain drying ring + subtle highlight ripple
  ctx.strokeStyle = 'rgba(84, 136, 178, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, zone.rx - 1, zone.ry - 1, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(-zone.rx * 0.14, -zone.ry * 0.12, zone.rx * 0.62, zone.ry * 0.56, 0, -2.5, -0.5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(56, 102, 140, 0.52)';
  ctx.font = '700 8.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('WET SKID', 0, 3);

  ctx.restore();
}

export function drawWoodenScale(ctx: CanvasRenderingContext2D, obs: DeskObstacle): void {
  ctx.save();
  ctx.translate(obs.x + obs.w / 2, obs.y + obs.h / 2);
  ctx.rotate(obs.angle);

  // Drop shadow on paper
  ctx.fillStyle = 'rgba(38, 24, 10, 0.24)';
  roundRectPath(ctx, -obs.w / 2 + 2, -obs.h / 2 + 3, obs.w, obs.h, 3);
  ctx.fill();

  // Beveled golden oak wood body
  const woodGrad = ctx.createLinearGradient(0, -obs.h / 2, 0, obs.h / 2);
  woodGrad.addColorStop(0, '#e3be7d');
  woodGrad.addColorStop(0.5, '#d1a25c');
  woodGrad.addColorStop(1, '#b58440');
  ctx.fillStyle = woodGrad;
  ctx.strokeStyle = '#62431c';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, -obs.w / 2, -obs.h / 2, obs.w, obs.h, 2.5);
  ctx.fill();
  ctx.stroke();

  // Crisp millimeter ticks along the top edge
  ctx.strokeStyle = 'rgba(64, 42, 16, 0.72)';
  ctx.lineWidth = 0.85;
  const startX = -obs.w / 2 + 6;
  const endX = obs.w / 2 - 6;
  let tickIdx = 0;
  for (let tx = startX; tx <= endX; tx += 4) {
    const isMajor = tickIdx % 5 === 0;
    const isMid = tickIdx % 2 === 0;
    const len = isMajor ? 6.5 : isMid ? 4.2 : 2.8;
    ctx.beginPath();
    ctx.moveTo(tx, -obs.h / 2);
    ctx.lineTo(tx, -obs.h / 2 + len);
    ctx.stroke();
    tickIdx++;
  }

  ctx.fillStyle = 'rgba(68, 44, 16, 0.55)';
  ctx.font = '700 7px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('15 CM', 0, obs.h / 2 - 3);

  ctx.restore();
}

export function drawBouncyRubber(ctx: CanvasRenderingContext2D, obs: DeskObstacle): void {
  ctx.save();
  ctx.translate(obs.x + obs.w / 2, obs.y + obs.h / 2);
  ctx.rotate(obs.angle);

  ctx.fillStyle = 'rgba(43, 32, 20, 0.22)';
  roundRectPath(ctx, -obs.w / 2 + 2, -obs.h / 2 + 3, obs.w, obs.h, 4);
  ctx.fill();

  const pinkW = obs.w * 0.66;
  ctx.fillStyle = '#e5929c';
  roundRectPath(ctx, -obs.w / 2, -obs.h / 2, pinkW + 3, obs.h, 3.5);
  ctx.fill();

  ctx.fillStyle = '#6284ab';
  roundRectPath(ctx, -obs.w / 2 + pinkW - 2, -obs.h / 2, obs.w - pinkW + 2, obs.h, 3.5);
  ctx.fill();

  // White paper sleeve divider
  ctx.fillStyle = '#fbf7ee';
  ctx.fillRect(-obs.w / 2 + pinkW - 6, -obs.h / 2, 7, obs.h);

  ctx.strokeStyle = '#4e3f35';
  ctx.lineWidth = 1.4;
  roundRectPath(ctx, -obs.w / 2, -obs.h / 2, obs.w, obs.h, 3.5);
  ctx.stroke();

  ctx.fillStyle = 'rgba(78, 36, 42, 0.68)';
  ctx.font = '700 7.5px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('RUBBER', -obs.w * 0.16, 2.5);

  ctx.restore();
}

export function drawDeskObstacle(ctx: CanvasRenderingContext2D, obs: DeskObstacle): void {
  if (obs.kind === 'ruler' || obs.kind === 'angled-ruler') {
    drawWoodenScale(ctx, obs);
  } else {
    drawBouncyRubber(ctx, obs);
  }
}

function drawMarginDoodles(
  ctx: CanvasRenderingContext2D,
  page: TextbookPage,
  side: 'left' | 'right',
  stamps: MarginStamp[],
  mode: GameMode,
): void {
  const sideStamps = stamps.filter((s, idx) =>
    s.side ? s.side === side : idx % 2 === (side === 'left' ? 0 : 1),
  );

  const displayed = sideStamps.slice(0, 2);
  if (displayed.length > 0) {
    displayed.forEach((stamp, idx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(76, 70, 62, 0.58)';
      ctx.font = 'italic 600 10px Georgia, serif';
      ctx.textAlign = side === 'left' ? 'left' : 'right';

      const anchorX = side === 'left' ? BOOK.leftPageX + 22 : BOOK.x + BOOK.w - 22;
      const anchorY = idx === 0 ? BOOK.y + BOOK.h - 36 : BOOK.y + 43;
      const tilt = side === 'left' ? -0.045 : 0.04;

      ctx.translate(anchorX, anchorY);
      ctx.rotate(tilt);
      const userTag = stamp.username.startsWith('u/') ? stamp.username : `u/${stamp.username}`;
      const doodle = `✎ ${userTag}: "${stamp.text}"`;
      ctx.fillText(doodle, 0, 0);
      ctx.restore();
    });
  } else {
    ctx.save();
    ctx.fillStyle = 'rgba(86, 82, 76, 0.42)';
    ctx.font = 'italic 10.5px Georgia, serif';
    ctx.textAlign = 'center';
    if (side === 'left') {
      ctx.translate(BOOK.leftPageX + 74, BOOK.y + BOOK.h - 38);
      ctx.rotate(-0.06);
      ctx.fillText(`✎ ${page.marginNote}`, 0, 0);
    } else {
      ctx.translate(BOOK.x + BOOK.w - 64, BOOK.y + BOOK.h - 38);
      ctx.rotate(0.05);
      const label = mode === 'endless' ? `★ ${page.tierLabel}` : `★ Page ${page.index + 1}/10`;
      ctx.fillText(label, 0, 0);
    }
    ctx.restore();
  }
}

export function drawPageHalf(
  ctx: CanvasRenderingContext2D,
  textbook: TextbookData,
  page: TextbookPage,
  side: 'left' | 'right',
  sessionMarks: SessionMark[] | undefined,
  marginStamps: MarginStamp[],
  mode: GameMode,
): void {
  ctx.save();
  const clipX = side === 'left' ? BOOK.leftPageX : BOOK.rightPageX;
  ctx.beginPath();
  ctx.rect(clipX, BOOK.y, BOOK.pageW, BOOK.h);
  ctx.clip();

  ctx.fillStyle = '#7a6c5d';
  ctx.font = '700 9.5px Georgia, serif';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  const headerText =
    side === 'left'
      ? textbook.subject.header
      : mode === 'endless'
        ? `ENDLESS EXAM • ${page.tierLabel.toUpperCase()} • PG ${page.index + 1}`
        : `${textbook.dailyTwist.title.toUpperCase()} • #${textbook.dateInfo.editionNumber}`;

  ctx.fillText(
    headerText,
    side === 'left' ? BOOK.leftPageX + 24 : BOOK.x + BOOK.w - 24,
    BOOK.y + 24,
  );

  ctx.strokeStyle = 'rgba(122, 108, 93, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(clipX + 20, BOOK.y + 31);
  ctx.lineTo(clipX + BOOK.pageW - 20, BOOK.y + 31);
  ctx.stroke();

  for (const ln of page.textLines) {
    if (side === 'left' && ln.x >= BOOK.spineX) continue;
    if (side === 'right' && ln.x < BOOK.spineX) continue;
    ctx.fillStyle = ln.isHeading ? 'rgba(75, 65, 55, 0.34)' : 'rgba(110, 98, 84, 0.21)';
    ctx.fillRect(ln.x, ln.y, ln.w, ln.isHeading ? 4 : 2.3);
  }

  // Water stains render underneath diagrams and props
  if (page.waterZones) {
    for (const wz of page.waterZones) {
      drawWaterStain(ctx, wz);
    }
  }

  for (const diag of page.diagrams) {
    if (diag.side === side) {
      drawIllustration(ctx, diag);
    }
  }

  for (const m of page.classroomMarks) {
    if (side === 'left' && m.x >= BOOK.spineX) continue;
    if (side === 'right' && m.x < BOOK.spineX) continue;
    ctx.fillStyle = m.hit ? 'rgba(74, 88, 76, 0.25)' : 'rgba(92, 85, 78, 0.2)';
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  }

  if (sessionMarks) {
    for (const sm of sessionMarks) {
      if (side === 'left' && sm.x >= BOOK.spineX) continue;
      if (side === 'right' && sm.x < BOOK.spineX) continue;
      ctx.strokeStyle = sm.color;
      ctx.globalAlpha = 0.45;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sm.x - 4, sm.y - 4);
      ctx.lineTo(sm.x + 4, sm.y + 4);
      ctx.moveTo(sm.x + 4, sm.y - 4);
      ctx.lineTo(sm.x - 4, sm.y + 4);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  drawMarginDoodles(ctx, page, side, marginStamps, mode);

  ctx.fillStyle = '#5c5043';
  ctx.font = '700 11.5px Georgia, serif';
  ctx.textAlign = side === 'left' ? 'left' : 'right';
  ctx.fillText(
    String(side === 'left' ? page.pageLeftNum : page.pageRightNum),
    side === 'left' ? BOOK.leftPageX + 22 : BOOK.x + BOOK.w - 22,
    BOOK.y + BOOK.h - 14,
  );

  ctx.restore();
}

/**
 * Layer 2 Offscreen Cache: Renders the static open book spread (shell, both pages,
 * deep-spine shadow, water-stain rings, wooden scales with millimeter ticks,
 * bouncy rubbers, margin stamps, and vector illustrations) once per page turn.
 */
export function buildPageCacheCanvas(params: {
  textbook: TextbookData;
  page: TextbookPage;
  sessionMarks: SessionMark[] | undefined;
  marginStamps: MarginStamp[];
  mode: GameMode;
  dpr?: number;
  existingCanvas?: HTMLCanvasElement | null;
}): HTMLCanvasElement {
  const dpr = params.dpr ?? getClampedDpr();
  const targetW = Math.round(LOGICAL_W * dpr);
  const targetH = Math.round(LOGICAL_H * dpr);

  let canvas = params.existingCanvas ?? null;
  let ctx: CanvasRenderingContext2D;
  if (!canvas || canvas.width !== targetW || canvas.height !== targetH) {
    const layer = createOffscreenLayer(LOGICAL_W, LOGICAL_H, dpr);
    canvas = layer.canvas;
    ctx = layer.ctx;
  } else {
    ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
  }

  drawBookShell(ctx, params.textbook);
  drawPageHalf(ctx, params.textbook, params.page, 'left', params.sessionMarks, params.marginStamps, params.mode);
  drawPageHalf(ctx, params.textbook, params.page, 'right', params.sessionMarks, params.marginStamps, params.mode);
  drawSpineShading(ctx, params.page.spineFactor, Boolean(params.page.hasDeepSpine));

  for (const obs of params.page.obstacles) {
    drawDeskObstacle(ctx, obs);
  }

  return canvas;
}

export function drawFlippingSpread(
  ctx: CanvasRenderingContext2D,
  textbook: TextbookData,
  flip: FlipState,
  sessionMarksByPage: Record<number, SessionMark[]>,
  stampsByPage: Record<number, MarginStamp[]>,
  mode: GameMode,
): void {
  const { fromPage, toPage, progress } = flip;
  const p = easeInOutCubic(progress);
  const angle = p * Math.PI;
  const cosA = Math.cos(angle);

  drawBookShell(ctx, textbook);

  drawPageHalf(
    ctx,
    textbook,
    fromPage,
    'left',
    sessionMarksByPage[fromPage.index],
    stampsByPage[fromPage.index] ?? [],
    mode,
  );
  drawPageHalf(
    ctx,
    textbook,
    toPage,
    'right',
    sessionMarksByPage[toPage.index],
    stampsByPage[toPage.index] ?? [],
    mode,
  );

  const shadowWidth = Math.sin(angle) * 58;
  if (cosA >= 0) {
    const g = ctx.createLinearGradient(BOOK.spineX, 0, BOOK.spineX + shadowWidth + 12, 0);
    g.addColorStop(0, 'rgba(42, 28, 15, 0.28)');
    g.addColorStop(1, 'rgba(42, 28, 15, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(BOOK.spineX, BOOK.y, shadowWidth + 12, BOOK.h);
  } else {
    const g = ctx.createLinearGradient(BOOK.spineX, 0, BOOK.spineX - shadowWidth - 12, 0);
    g.addColorStop(0, 'rgba(42, 28, 15, 0.28)');
    g.addColorStop(1, 'rgba(42, 28, 15, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(BOOK.spineX - shadowWidth - 12, BOOK.y, shadowWidth + 12, BOOK.h);
  }

  ctx.save();
  ctx.translate(BOOK.spineX, 0);
  ctx.scale(Math.max(0.015, Math.abs(cosA)), 1);
  ctx.translate(-BOOK.spineX, 0);

  if (cosA >= 0) {
    ctx.fillStyle = '#fbf7ee';
    ctx.fillRect(BOOK.rightPageX, BOOK.y, BOOK.pageW, BOOK.h);
    drawPageHalf(
      ctx,
      textbook,
      fromPage,
      'right',
      sessionMarksByPage[fromPage.index],
      stampsByPage[fromPage.index] ?? [],
      mode,
    );
    ctx.fillStyle = `rgba(60, 42, 24, ${(1 - cosA) * 0.14})`;
    ctx.fillRect(BOOK.rightPageX, BOOK.y, BOOK.pageW, BOOK.h);
  } else {
    ctx.fillStyle = '#fbf7ee';
    ctx.fillRect(BOOK.leftPageX, BOOK.y, BOOK.pageW, BOOK.h);
    drawPageHalf(
      ctx,
      textbook,
      toPage,
      'left',
      sessionMarksByPage[toPage.index],
      stampsByPage[toPage.index] ?? [],
      mode,
    );
    ctx.fillStyle = `rgba(60, 42, 24, ${(1 - Math.abs(cosA)) * 0.14})`;
    ctx.fillRect(BOOK.leftPageX, BOOK.y, BOOK.pageW, BOOK.h);
  }

  ctx.restore();
  drawSpineShading(ctx, toPage.spineFactor, Boolean(toPage.hasDeepSpine));
}
