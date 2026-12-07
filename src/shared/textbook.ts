import {
  BOOK,
  DIAGRAMS_CATALOG,
  FALLBACK_BOT_BENCHMATES,
  SUBJECTS,
} from './constants';
import { clamp, getUTCDateInfo, hashString, mulberry32 } from './prng';
import type {
  DailyDateInfo,
  DiagramDefinition,
  EraserObstacle,
  FauxTextLine,
  PencilMark,
  PlacedDiagram,
  TextbookData,
  TextbookPage,
} from './types';

function makeEraserNear(
  box: { x: number; y: number; w: number; h: number },
  side: 'left' | 'right',
  rng: () => number,
  extraOffsetY = 0,
): EraserObstacle {
  const ew = 52;
  const eh = 24;
  const offset = (rng() - 0.5) * 48;
  let ex = box.x + box.w / 2 - ew / 2 + offset;
  const minX = side === 'left' ? BOOK.leftPageX + 24 : BOOK.spineX + 26;
  const maxX = side === 'left' ? BOOK.spineX - 26 - ew : BOOK.x + BOOK.w - 24 - ew;
  ex = clamp(ex, minX, maxX);
  const ey = clamp(box.y + box.h + 36 + extraOffsetY + rng() * 24, BOOK.y + 116, BOOK.y + BOOK.h - 52);
  return { x: Math.round(ex), y: Math.round(ey), w: ew, h: eh, angle: (rng() - 0.5) * 0.28 };
}

function makeLaneEraser(side: 'left' | 'right', rng: () => number, yPos: number): EraserObstacle {
  const ew = 48;
  const eh = 22;
  const minX = side === 'left' ? BOOK.leftPageX + 34 : BOOK.spineX + 34;
  const maxX = side === 'left' ? BOOK.spineX - 34 - ew : BOOK.x + BOOK.w - 34 - ew;
  const ex = minX + rng() * Math.max(8, maxX - minX);
  return {
    x: Math.round(ex),
    y: Math.round(clamp(yPos, BOOK.y + 92, BOOK.y + BOOK.h - 48)),
    w: ew,
    h: eh,
    angle: (rng() - 0.5) * 0.34,
  };
}

function placeRectOnSide(
  side: 'left' | 'right',
  w: number,
  h: number,
  yMin: number,
  yMax: number,
  rng: () => number,
  edgeBias = 0,
): { x: number; y: number; w: number; h: number } {
  const padOuter = 24;
  const padSpine = 28;
  const minX = side === 'left' ? BOOK.leftPageX + padOuter : BOOK.spineX + padSpine;
  const maxX = side === 'left' ? BOOK.spineX - padSpine - w : BOOK.x + BOOK.w - padOuter - w;

  let rx: number;
  if (edgeBias > 0) {
    rx =
      side === 'left'
        ? minX + rng() * (maxX - minX) * (1 - edgeBias * 0.58)
        : maxX - rng() * (maxX - minX) * (1 - edgeBias * 0.58);
  } else {
    rx = minX + rng() * Math.max(10, maxX - minX);
  }
  const ry = yMin + rng() * Math.max(8, yMax - yMin - h);
  return { x: Math.round(rx), y: Math.round(ry), w, h };
}

export function buildFauxTextLines(diagrams: PlacedDiagram[], rng: () => number): FauxTextLine[] {
  const lines: FauxTextLine[] = [];
  const pad = 12;

  const makeColumn = (colX: number, colW: number) => {
    let y = BOOK.y + 52;
    const maxY = BOOK.y + BOOK.h - 32;
    let paraCount = 0;

    while (y < maxY) {
      let segStart = colX;
      let segEnd = colX + colW - (paraCount === 3 ? 45 + rng() * 60 : rng() * 14);
      let blocked = false;

      for (const d of diagrams) {
        const dyTop = d.y - pad;
        const dyBot = d.y + d.h + 22;
        if (y >= dyTop && y <= dyBot) {
          const dxL = d.x - pad;
          const dxR = d.x + d.w + pad;
          if (dxL <= segStart && dxR >= segEnd) {
            blocked = true;
          } else if (dxL > segStart + 42 && dxL < segEnd) {
            segEnd = dxL - 4;
          } else if (dxR < segEnd - 42 && dxR > segStart) {
            segStart = dxR + 4;
          } else if (dxL < segEnd && dxR > segStart) {
            blocked = true;
          }
        }
      }

      if (!blocked && segEnd - segStart > 34) {
        lines.push({
          x: segStart,
          y,
          w: segEnd - segStart,
          isHeading: paraCount === 0 && rng() < 0.3,
        });
      }

      paraCount++;
      if (paraCount >= 4) {
        paraCount = 0;
        y += 18;
      } else {
        y += 11;
      }
    }
  };

  makeColumn(BOOK.leftPageX + 24, BOOK.pageW - 52);
  makeColumn(BOOK.rightPageX + 28, BOOK.pageW - 52);
  return lines;
}

function buildSeededClassroomMarks(diagrams: PlacedDiagram[], rng: () => number): PencilMark[] {
  const marks: PencilMark[] = [];
  const markCount = 6 + Math.floor(rng() * 5);
  for (let m = 0; m < markCount; m++) {
    const target = diagrams[m % diagrams.length];
    const cx = target.x + target.w / 2;
    const cy = target.y + target.h / 2;
    const mx = clamp(cx + (rng() - 0.5) * 2 * target.w * 0.95, BOOK.x + 18, BOOK.x + BOOK.w - 18);
    const my = clamp(cy + (rng() - 0.5) * 2 * target.h * 0.95, BOOK.y + 38, BOOK.y + BOOK.h - 24);
    marks.push({
      x: mx,
      y: my,
      hit: mx >= target.x && mx <= target.x + target.w && my >= target.y && my <= target.y + target.h,
      r: 2 + rng() * 1.4,
    });
  }
  return marks;
}

function shuffledDiagrams(rng: () => number): DiagramDefinition[] {
  const pool = [...DIAGRAMS_CATALOG];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

export function generateDailyTextbook(dateInfo: DailyDateInfo = getUTCDateInfo()): TextbookData {
  const rng = mulberry32(hashString(`pageflick-daily-${dateInfo.isoDate}`));
  const subject = SUBJECTS[dateInfo.weekday % SUBJECTS.length];
  const fallbackBenchmate = FALLBACK_BOT_BENCHMATES[Math.floor(rng() * FALLBACK_BOT_BENCHMATES.length)];
  const pool = shuffledDiagrams(rng);

  let poolCursor = 0;
  const nextDiagram = (): DiagramDefinition => {
    const item = pool[poolCursor % pool.length];
    poolCursor++;
    return item;
  };

  const pages: TextbookPage[] = [];

  for (let p = 0; p < 10; p++) {
    const pageLeftNum = 10 + p * 2;
    const pageRightNum = pageLeftNum + 1;
    const diagrams: PlacedDiagram[] = [];
    const obstacles: EraserObstacle[] = [];
    const chooseSide = (): 'left' | 'right' => (rng() < 0.5 ? 'left' : 'right');

    if (p === 0) {
      const side = chooseSide();
      const d = nextDiagram();
      const box = placeRectOnSide(side, 168, 128, BOOK.y + 125, BOOK.y + 335, rng, 0);
      diagrams.push({ ...d, ...box, side });
    } else if (p <= 2) {
      const side = p % 2 === 0 ? 'left' : 'right';
      const d = nextDiagram();
      const box = placeRectOnSide(side, 146 - p * 5, 114 - p * 3, BOOK.y + 92, BOOK.y + 345, rng, 0);
      diagrams.push({ ...d, ...box, side });
    } else if (p === 3 || p === 4) {
      const side = chooseSide();
      const d = nextDiagram();
      const box = placeRectOnSide(side, 122, 98, BOOK.y + 72, BOOK.y + 315, rng, 0.3);
      diagrams.push({ ...d, ...box, side });
      if (p === 4) {
        obstacles.push(makeEraserNear(box, side, rng));
      }
    } else if (p === 5 || p === 6) {
      const d1 = nextDiagram();
      const d2 = nextDiagram();
      const box1 = placeRectOnSide('left', 104, 84, BOOK.y + 68, BOOK.y + 250, rng, 0.5);
      const box2 = placeRectOnSide('right', 104, 84, BOOK.y + 165, BOOK.y + 355, rng, 0.5);
      diagrams.push({ ...d1, ...box1, side: 'left' });
      diagrams.push({ ...d2, ...box2, side: 'right' });
      if (p === 6) {
        obstacles.push(makeEraserNear(box2, 'right', rng));
      }
    } else if (p === 7 || p === 8) {
      const side = p === 7 ? 'left' : 'right';
      const d = nextDiagram();
      const box = placeRectOnSide(side, 94, 78, BOOK.y + 56, BOOK.y + 230, rng, 0.85);
      diagrams.push({ ...d, ...box, side });
      obstacles.push(makeEraserNear(box, side, rng));
    } else {
      const d1 = nextDiagram();
      const d2 = nextDiagram();
      const box1 = placeRectOnSide('left', 86, 72, BOOK.y + 58, BOOK.y + 195, rng, 0.9);
      const box2 = placeRectOnSide('right', 86, 72, BOOK.y + 58, BOOK.y + 205, rng, 0.9);
      diagrams.push({ ...d1, ...box1, side: 'left' });
      diagrams.push({ ...d2, ...box2, side: 'right' });
      obstacles.push(makeEraserNear(box1, 'left', rng));
      obstacles.push(makeEraserNear(box2, 'right', rng));
    }

    pages.push({
      index: p,
      pageLeftNum,
      pageRightNum,
      tierLabel: p < 3 ? 'Chapter Intro' : p < 7 ? 'Midterm Spread' : 'Final Review',
      spineFactor: p >= 7 ? 1.2 : 1.0,
      diagrams,
      obstacles,
      classroomMarks: buildSeededClassroomMarks(diagrams, rng),
      textLines: buildFauxTextLines(diagrams, rng),
      marginNote: diagrams[0].marginNote,
    });
  }

  return {
    dateInfo,
    subject,
    fallbackBenchmate,
    pages,
    seedHash: hashString(`benchmate-shots-${dateInfo.isoDate}`),
  };
}

/**
 * Generates an arbitrary page (0..∞) deterministically for Endless Exam mode.
 * Implements all 4 escalation tiers from Concept Documentation:
 * - Pages 1-3: Warm-up (large targets, 0 obstacles)
 * - Pages 4-7: Classwork (medium targets, 1 eraser)
 * - Pages 8-12: Exam Mode (compact corner targets, 2 erasers, stronger spine pull)
 * - Pages 13+: Topper Zone (tight ricochet lanes, 2-3 erasers, strongest spine pull)
 */
export function generateEndlessPage(isoDate: string, pageIndex: number): TextbookPage {
  const rng = mulberry32(hashString(`pageflick-endless-${isoDate}-p${pageIndex}`));
  const diagPool = shuffledDiagrams(rng);
  const d1 = diagPool[0];
  const d2 = diagPool[1];

  const pageLeftNum = 10 + pageIndex * 2;
  const pageRightNum = pageLeftNum + 1;
  const diagrams: PlacedDiagram[] = [];
  const obstacles: EraserObstacle[] = [];

  let tierLabel = 'Warm-up';
  let spineFactor = 1.0;

  if (pageIndex < 3) {
    tierLabel = 'Warm-up';
    const side: 'left' | 'right' = rng() < 0.5 ? 'left' : 'right';
    const w = 156 - pageIndex * 10;
    const h = 120 - pageIndex * 7;
    const box = placeRectOnSide(side, w, h, BOOK.y + 110, BOOK.y + 340, rng, 0);
    diagrams.push({ ...d1, ...box, side });
  } else if (pageIndex < 7) {
    tierLabel = 'Classwork';
    spineFactor = 1.15;
    const step = pageIndex - 3;
    const side: 'left' | 'right' = pageIndex % 2 === 0 ? 'left' : 'right';
    const w = 118 - step * 4;
    const h = 94 - step * 3;
    const box = placeRectOnSide(side, w, h, BOOK.y + 72, BOOK.y + 300, rng, 0.35);
    diagrams.push({ ...d1, ...box, side });
    obstacles.push(makeEraserNear(box, side, rng));
  } else if (pageIndex < 12) {
    tierLabel = 'Exam Mode';
    spineFactor = 1.5;
    const step = pageIndex - 7;
    const w = Math.max(84, 96 - step * 3);
    const h = Math.max(68, 78 - step * 2);
    const side: 'left' | 'right' = rng() < 0.5 ? 'left' : 'right';
    const otherSide: 'left' | 'right' = side === 'left' ? 'right' : 'left';
    const box = placeRectOnSide(side, w, h, BOOK.y + 54, BOOK.y + 210, rng, 0.82);
    diagrams.push({ ...d1, ...box, side });
    obstacles.push(makeEraserNear(box, side, rng));
    obstacles.push(makeLaneEraser(otherSide, rng, BOOK.y + 220 + rng() * 90));
  } else {
    tierLabel = 'Topper Zone';
    spineFactor = 1.8;
    const depth = Math.min(8, pageIndex - 12);
    const w = Math.max(68, 82 - depth * 2);
    const h = Math.max(56, 66 - depth * 1.5);
    const box1 = placeRectOnSide('left', w, h, BOOK.y + 52, BOOK.y + 185, rng, 0.92);
    const box2 = placeRectOnSide('right', w, h, BOOK.y + 52, BOOK.y + 185, rng, 0.92);
    diagrams.push({ ...d1, ...box1, side: 'left' });
    diagrams.push({ ...d2, ...box2, side: 'right' });
    obstacles.push(makeEraserNear(box1, 'left', rng));
    obstacles.push(makeEraserNear(box2, 'right', rng));
    if (pageIndex >= 15) {
      obstacles.push(makeLaneEraser(rng() < 0.5 ? 'left' : 'right', rng, BOOK.y + 285));
    }
  }

  return {
    index: pageIndex,
    pageLeftNum,
    pageRightNum,
    tierLabel,
    spineFactor,
    diagrams,
    obstacles,
    classroomMarks: buildSeededClassroomMarks(diagrams, rng),
    textLines: buildFauxTextLines(diagrams, rng),
    marginNote: diagrams[0].marginNote,
  };
}
