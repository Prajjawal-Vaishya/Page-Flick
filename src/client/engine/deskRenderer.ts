import { BOOK, LAUNCH, LOGICAL_H, LOGICAL_W } from '../../shared/constants';
import { mulberry32 } from '../../shared/prng';
import type { ClassMonitorInfo, TextbookData } from '../../shared/types';
import { roundRectPath } from './canvasUtils';

export function buildDeskBuffer(): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = LOGICAL_W;
  off.height = LOGICAL_H;
  const g = off.getContext('2d')!;

  const grad = g.createLinearGradient(0, 0, LOGICAL_W, LOGICAL_H);
  grad.addColorStop(0, '#8f613b');
  grad.addColorStop(0.45, '#7d512f');
  grad.addColorStop(1, '#663f22');
  g.fillStyle = grad;
  g.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  const rng = mulberry32(19980606);
  for (let i = 0; i < 65; i++) {
    const y = rng() * LOGICAL_H;
    g.strokeStyle = i % 2 === 0 ? 'rgba(56, 30, 12, 0.14)' : 'rgba(255, 226, 180, 0.06)';
    g.lineWidth = 1 + rng() * 2.5;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(
      LOGICAL_W * 0.33,
      y + (rng() - 0.5) * 14,
      LOGICAL_W * 0.66,
      y + (rng() - 0.5) * 14,
      LOGICAL_W,
      y + (rng() - 0.5) * 8,
    );
    g.stroke();
  }

  g.strokeStyle = 'rgba(42, 22, 9, 0.25)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, 456);
  g.lineTo(LOGICAL_W, 456);
  g.stroke();

  g.fillStyle = 'rgba(42, 22, 9, 0.18)';
  roundRectPath(g, LAUNCH.minX - 18, LAUNCH.y - 3, LAUNCH.maxX - LAUNCH.minX + 36, 6, 3);
  g.fill();

  // Resting wooden ruler on left edge
  g.save();
  g.translate(36, 245);
  g.rotate(-0.025);
  g.fillStyle = 'rgba(32, 16, 6, 0.28)';
  roundRectPath(g, -13, -152, 30, 310, 4);
  g.fill();
  g.fillStyle = '#d9b372';
  g.strokeStyle = '#6c4b23';
  g.lineWidth = 1.4;
  roundRectPath(g, -15, -155, 28, 310, 3);
  g.fill();
  g.stroke();
  g.strokeStyle = '#4d3518';
  g.lineWidth = 1;
  for (let t = -140; t <= 140; t += 10) {
    const major = t % 30 === 0;
    g.beginPath();
    g.moveTo(13, t);
    g.lineTo(major ? 2 : 7, t);
    g.stroke();
  }
  g.restore();

  // Resting #2 yellow hexagonal pencil on right edge
  g.save();
  g.translate(824, 248);
  g.rotate(0.03);
  g.fillStyle = 'rgba(32, 16, 6, 0.28)';
  roundRectPath(g, -4, -125, 14, 260, 4);
  g.fill();

  g.fillStyle = '#e3ae32';
  g.strokeStyle = '#5c4114';
  g.lineWidth = 1.2;
  g.fillRect(-6, -108, 12, 206);
  g.strokeRect(-6, -108, 12, 206);

  g.fillStyle = '#f2c657';
  g.fillRect(-2, -108, 4, 206);

  g.fillStyle = '#e6c79c';
  g.beginPath();
  g.moveTo(-6, -108);
  g.lineTo(0, -132);
  g.lineTo(6, -108);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = '#2b2620';
  g.beginPath();
  g.moveTo(-2.2, -123);
  g.lineTo(0, -132);
  g.lineTo(2.2, -123);
  g.closePath();
  g.fill();

  g.fillStyle = '#c2c9cd';
  g.fillRect(-6, 98, 12, 14);
  g.strokeRect(-6, 98, 12, 14);

  g.fillStyle = '#d98289';
  roundRectPath(g, -6, 112, 12, 16, 3);
  g.fill();
  g.stroke();
  g.restore();

  const vig = g.createRadialGradient(LOGICAL_W / 2, LOGICAL_H / 2, 220, LOGICAL_W / 2, LOGICAL_H / 2, 540);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(28, 13, 4, 0.28)');
  g.fillStyle = vig;
  g.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  return off;
}

/**
 * Draws the closed hardcover Textbook Front Cover on the desk during the Start screen,
 * stamping the current #1 Endless player's username directly onto the cover as "Today's Class Monitor".
 */
export function drawClosedTextbookCover(
  ctx: CanvasRenderingContext2D,
  textbook: TextbookData,
  classMonitor: ClassMonitorInfo | null,
): void {
  const coverW = 336;
  const coverH = 424;
  const coverX = 96;
  const coverY = 30;

  ctx.save();

  // Drop shadow on oak desk
  ctx.fillStyle = 'rgba(24, 12, 4, 0.48)';
  roundRectPath(ctx, coverX + 8, coverY + 12, coverW, coverH, 10);
  ctx.fill();

  // Page thickness peeking along right & bottom edges
  ctx.fillStyle = '#ede2cc';
  ctx.strokeStyle = '#baa786';
  ctx.lineWidth = 1;
  roundRectPath(ctx, coverX + 8, coverY + 4, coverW - 2, coverH - 2, 8);
  ctx.fill();
  ctx.stroke();

  // Cloth hardcover board
  ctx.fillStyle = textbook.subject.coverTint;
  ctx.strokeStyle = '#202b24';
  ctx.lineWidth = 2;
  roundRectPath(ctx, coverX, coverY, coverW, coverH, 8);
  ctx.fill();
  ctx.stroke();

  // Left stitched cloth spine band
  ctx.fillStyle = textbook.subject.coverSpine;
  roundRectPath(ctx, coverX, coverY, 34, coverH, 6);
  ctx.fill();
  ctx.strokeStyle = 'rgba(246, 226, 179, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(coverX + 34, coverY + 4);
  ctx.lineTo(coverX + 34, coverY + coverH - 4);
  ctx.stroke();

  // Embossed gold border frame on front cover
  ctx.strokeStyle = 'rgba(235, 198, 118, 0.72)';
  ctx.lineWidth = 1.6;
  roundRectPath(ctx, coverX + 46, coverY + 18, coverW - 64, coverH - 36, 6);
  ctx.stroke();

  // Subject & Edition typography
  const centerX = coverX + 34 + (coverW - 34) / 2;
  ctx.fillStyle = '#f3dfae';
  ctx.font = '700 11px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`EDITION #${textbook.dateInfo.editionNumber} • ${textbook.dateInfo.shortDate.toUpperCase()}`, centerX, coverY + 56);

  ctx.fillStyle = '#fcf6e8';
  ctx.font = '800 24px Georgia, serif';
  const words = textbook.subject.name.toUpperCase().split(' ');
  words.forEach((word, idx) => {
    ctx.fillText(word, centerX, coverY + 100 + idx * 30);
  });

  // Vintage crest divider
  ctx.strokeStyle = 'rgba(235, 198, 118, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(centerX - 64, coverY + 154);
  ctx.lineTo(centerX + 64, coverY + 154);
  ctx.stroke();

  // White paper book-plate label pasted onto the front cover
  const plateW = 228;
  const plateH = 122;
  const plateX = centerX - plateW / 2;
  const plateY = coverY + 186;

  ctx.fillStyle = '#fbf7ee';
  ctx.strokeStyle = '#c8b38d';
  ctx.lineWidth = 1.5;
  roundRectPath(ctx, plateX, plateY, plateW, plateH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(185, 56, 44, 0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(plateX + 6, plateY + 6, plateW - 12, plateH - 12);

  // Red-ink rubber stamp directly on the textbook front cover!
  ctx.save();
  ctx.translate(centerX, plateY + 34);
  ctx.rotate(-0.04);
  ctx.fillStyle = 'rgba(185, 56, 44, 0.08)';
  ctx.strokeStyle = '#b9382c';
  ctx.lineWidth = 1.8;
  roundRectPath(ctx, -92, -14, 184, 24, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b9382c';
  ctx.font = '800 10.5px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText("TODAY'S CLASS MONITOR", 0, 2);
  ctx.restore();

  if (classMonitor) {
    ctx.fillStyle = '#2b2620';
    ctx.font = '800 16px Georgia, serif';
    ctx.textAlign = 'center';
    const handle = `u/${classMonitor.username}`;
    ctx.fillText(handle.length > 20 ? `${handle.slice(0, 19)}…` : handle, centerX, plateY + 76);

    ctx.fillStyle = '#65594c';
    ctx.font = '700 11px sans-serif';
    ctx.fillText(
      `#1 Endless • ${classMonitor.score} pts • Page ${classMonitor.maxPage}`,
      centerX,
      plateY + 98,
    );
  } else {
    ctx.fillStyle = '#5c5043';
    ctx.font = 'italic 700 14px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Seat Vacant Today', centerX, plateY + 76);

    ctx.fillStyle = '#7a6c5d';
    ctx.font = '600 11px sans-serif';
    ctx.fillText('Score #1 in Endless to stamp your name!', centerX, plateY + 98);
  }

  // Bottom book imprint
  ctx.fillStyle = 'rgba(243, 223, 174, 0.78)';
  ctx.font = '600 10px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SUBREDDIT EDITION • PROPERTY OF CLASS', centerX, coverY + coverH - 34);

  ctx.restore();
}
