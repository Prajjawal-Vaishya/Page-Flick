import { BOOK } from '../../shared/constants';
import { easeInOutCubic } from '../../shared/prng';
import type { GameMode, MarginStamp, SessionMark, TextbookData, TextbookPage } from '../../shared/types';
import { roundRectPath } from './canvasUtils';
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

export function drawSpineShading(ctx: CanvasRenderingContext2D, spineFactor = 1): void {
  const intensity = Math.min(0.38, 0.24 * spineFactor);
  const spineGrad = ctx.createLinearGradient(BOOK.spineX - 36, 0, BOOK.spineX + 36, 0);
  spineGrad.addColorStop(0, 'rgba(74, 54, 34, 0)');
  spineGrad.addColorStop(0.38, 'rgba(74, 54, 34, 0.08)');
  spineGrad.addColorStop(0.49, `rgba(54, 38, 22, ${intensity})`);
  spineGrad.addColorStop(0.51, `rgba(54, 38, 22, ${intensity})`);
  spineGrad.addColorStop(0.62, 'rgba(74, 54, 34, 0.08)');
  spineGrad.addColorStop(1, 'rgba(74, 54, 34, 0)');
  ctx.fillStyle = spineGrad;
  ctx.fillRect(BOOK.spineX - 36, BOOK.y, 72, BOOK.h);

  ctx.strokeStyle = 'rgba(62, 44, 26, 0.34)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(BOOK.spineX, BOOK.y);
  ctx.lineTo(BOOK.spineX, BOOK.y + BOOK.h);
  ctx.stroke();
}

function drawMarginDoodles(
  ctx: CanvasRenderingContext2D,
  page: TextbookPage,
  side: 'left' | 'right',
  stamps: MarginStamp[],
  mode: GameMode,
): void {
  const sideStamps = stamps.filter((s, idx) => (s.side ? s.side === side : idx % 2 === (side === 'left' ? 0 : 1)));

  // Show up to 2 community margin doodles on each page half, neatly tucked into top/bottom margin pockets
  const displayed = sideStamps.slice(0, 2);
  if (displayed.length > 0) {
    displayed.forEach((stamp, idx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(76, 70, 62, 0.56)';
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
    // Fallback classic textbook margin pencil note when no community stamp yet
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
        : `EDITION #${textbook.dateInfo.editionNumber} • ${textbook.dateInfo.shortDate.toUpperCase()}`;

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
  drawSpineShading(ctx, toPage.spineFactor);
}
