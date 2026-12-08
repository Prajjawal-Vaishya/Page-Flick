import {
  BOOK,
  DAILY_TWIST_ROTATION,
  DAILY_TWISTS,
  DIAGRAMS_CATALOG,
  FALLBACK_BOT_BENCHMATES,
  RESTITUTION_ERASER,
  RESTITUTION_RULER,
  SPINE_BASE_HALF_WIDTH,
  SPINE_DEEP_FACTOR,
  SPINE_DEEP_HALF_WIDTH,
  SUBJECTS,
} from './constants';
import { clamp, getUTCDateInfo, hashString, mulberry32 } from './prng';
import type {
  DailyDateInfo,
  DailyTwist,
  DeskObstacle,
  DiagramDefinition,
  FauxTextLine,
  PencilMark,
  PlacedDiagram,
  PuzzleFormationId,
  TextbookData,
  TextbookPage,
  WaterStainZone,
} from './types';

export function getDailyTwist(isoDate: string): DailyTwist {
  const epochMs = Date.UTC(2026, 0, 1);
  const parsed = Date.parse(`${isoDate}T00:00:00Z`);
  const dayOffset = Number.isFinite(parsed)
    ? Math.floor((parsed - epochMs) / 86400000)
    : 0;
  const idx = ((dayOffset % DAILY_TWIST_ROTATION.length) + DAILY_TWIST_ROTATION.length) %
    DAILY_TWIST_ROTATION.length;
  return DAILY_TWISTS[DAILY_TWIST_ROTATION[idx]];
}

function clampBoxToSide(
  side: 'left' | 'right',
  cx: number,
  cy: number,
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } {
  const padOuter = 24;
  const padSpine = 28;
  const minX = side === 'left' ? BOOK.leftPageX + padOuter : BOOK.spineX + padSpine;
  const maxX = side === 'left' ? BOOK.spineX - padSpine - w : BOOK.x + BOOK.w - padOuter - w;
  const minY = BOOK.y + 42;
  const maxY = BOOK.y + BOOK.h - 40 - h;
  return {
    x: Math.round(clamp(cx - w / 2, minX, maxX)),
    y: Math.round(clamp(cy - h / 2, minY, maxY)),
    w,
    h,
  };
}

function makeScaleObstacle(
  cx: number,
  cy: number,
  w: number,
  angle: number,
  kind: 'ruler' | 'angled-ruler',
  side: 'left' | 'right',
): DeskObstacle {
  const h = 16;
  const box = clampBoxToSide(side, cx, cy, w, h);
  return {
    ...box,
    angle,
    kind,
    restitution: RESTITUTION_RULER,
  };
}

function makeRubberObstacle(
  cx: number,
  cy: number,
  w: number,
  angle: number,
  side: 'left' | 'right',
): DeskObstacle {
  const h = 22;
  const box = clampBoxToSide(side, cx, cy, w, h);
  return {
    ...box,
    angle,
    kind: 'eraser',
    restitution: RESTITUTION_ERASER,
  };
}

function makeWaterZone(cx: number, cy: number, rx: number, ry: number, angle = 0): WaterStainZone {
  return {
    type: 'water-stain',
    x: Math.round(clamp(cx, BOOK.x + rx + 18, BOOK.x + BOOK.w - rx - 18)),
    y: Math.round(clamp(cy, BOOK.y + ry + 36, BOOK.y + BOOK.h - ry - 20)),
    rx: Math.round(rx),
    ry: Math.round(ry),
    angle,
  };
}

function buildFormationLayout(params: {
  formation: PuzzleFormationId;
  side: 'left' | 'right';
  d1: DiagramDefinition;
  d2?: DiagramDefinition;
  rng: () => number;
  compactDual?: boolean;
  addTwistWater?: boolean;
}): {
  diagrams: PlacedDiagram[];
  obstacles: DeskObstacle[];
  waterZones: WaterStainZone[];
} {
  const { formation, side, d1, d2, rng, compactDual = false, addTwistWater = false } = params;
  const otherSide: 'left' | 'right' = side === 'left' ? 'right' : 'left';
  const pageCenterX = side === 'left' ? BOOK.leftPageX + BOOK.pageW / 2 : BOOK.rightPageX + BOOK.pageW / 2;
  const otherCenterX =
    otherSide === 'left' ? BOOK.leftPageX + BOOK.pageW / 2 : BOOK.rightPageX + BOOK.pageW / 2;

  const diagrams: PlacedDiagram[] = [];
  const obstacles: DeskObstacle[] = [];
  const waterZones: WaterStainZone[] = [];

  if (formation === 'open') {
    const w = compactDual ? 132 : 154;
    const h = compactDual ? 104 : 118;
    const cx = pageCenterX + (rng() - 0.5) * 76;
    const cy = BOOK.y + 195 + (rng() - 0.5) * 85;
    const box = clampBoxToSide(side, cx, cy, w, h);
    diagrams.push({ ...d1, ...box, side });
    if (addTwistWater) {
      waterZones.push(makeWaterZone(box.x + box.w / 2, BOOK.y + 340, 74, 52, (rng() - 0.5) * 0.3));
    }
    return { diagrams, obstacles, waterZones };
  }

  if (formation === 'scale-shield') {
    const w = 122;
    const h = 96;
    const cx = pageCenterX + (rng() - 0.5) * 54;
    const cy = BOOK.y + 158 + (rng() - 0.5) * 46;
    const box = clampBoxToSide(side, cx, cy, w, h);
    diagrams.push({ ...d1, ...box, side });

    const scaleW = 128;
    const scaleAngle = (rng() - 0.5) * 0.14;
    const scaleY = box.y + box.h + 48;
    obstacles.push(makeScaleObstacle(box.x + box.w / 2, scaleY, scaleW, scaleAngle, 'ruler', side));

    if (addTwistWater) {
      const flankOffset = box.x + box.w / 2 > pageCenterX ? -68 : 68;
      waterZones.push(
        makeWaterZone(box.x + box.w / 2 + flankOffset, BOOK.y + 336, 72, 50, (rng() - 0.5) * 0.28),
      );
    }
    return { diagrams, obstacles, waterZones };
  }

  if (formation === 'backboard-bank') {
    const w = 108;
    const h = 86;
    const cx = pageCenterX + (rng() - 0.5) * 34;
    const cy = BOOK.y + 186 + (rng() - 0.5) * 18;
    const box = clampBoxToSide(side, cx, cy, w, h);
    diagrams.push({ ...d1, ...box, side });

    // Wide wooden scale directly below target blocking front shots
    const scaleW = 144;
    obstacles.push(
      makeScaleObstacle(
        box.x + box.w / 2,
        box.y + box.h + 44,
        scaleW,
        (rng() - 0.5) * 0.08,
        'ruler',
        side,
      ),
    );

    // Bouncy pink/blue rubber directly above target acting as rebound backboard
    obstacles.push(
      makeRubberObstacle(
        box.x + box.w / 2,
        box.y - 54,
        142,
        (rng() - 0.5) * 0.12,
        side,
      ),
    );

    if (addTwistWater) {
      const approachX = side === 'left' ? box.x + box.w / 2 + 84 : box.x + box.w / 2 - 84;
      waterZones.push(makeWaterZone(approachX, BOOK.y + 332, 70, 52, (rng() - 0.5) * 0.25));
    }
    return { diagrams, obstacles, waterZones };
  }

  if (formation === 'angled-ruler-bank') {
    // Target placed on outer/mid half of page, guarded below by a diagonal wooden scale,
    // with an angled cross-page rubber opening a Carrom-style ricochet.
    const w = 96;
    const h = 78;
    const targetCx = side === 'right' ? BOOK.spineX + 158 : BOOK.spineX - 158;
    const targetCy = BOOK.y + 144 + (rng() - 0.5) * 18;
    const box = clampBoxToSide(side, targetCx, targetCy, w, h);
    diagrams.push({ ...d1, ...box, side });

    // Diagonal wooden scale deflects straight approaches
    const rulerAngle = side === 'right' ? 0.38 : -0.38;
    obstacles.push(
      makeScaleObstacle(
        box.x + box.w / 2 + (side === 'right' ? -16 : 16),
        box.y + box.h + 52,
        136,
        rulerAngle,
        'angled-ruler',
        side,
      ),
    );

    // Angled side rubber across the spine opens cross-page Carrom ricochet
    const rubberCx = side === 'right' ? BOOK.spineX - 66 : BOOK.spineX + 66;
    const rubberAngle = side === 'right' ? -0.92 : 0.92;
    obstacles.push(
      makeRubberObstacle(
        rubberCx,
        box.y + box.h / 2 + 4,
        106,
        rubberAngle + (rng() - 0.5) * 0.06,
        otherSide,
      ),
    );

    if (addTwistWater) {
      waterZones.push(
        makeWaterZone(
          (rubberCx + (side === 'right' ? BOOK.spineX + 80 : BOOK.spineX - 80)) / 2,
          BOOK.y + 262,
          76,
          48,
          (rng() - 0.5) * 0.22,
        ),
      );
    }
    return { diagrams, obstacles, waterZones };
  }

  // 'wet-skid-backboard'
  if (compactDual && d2) {
    // Dual-target Topper layout: two compact diagrams with staggered scale shield, top rubber backboard, and wet skid lane
    const w = 86;
    const h = 72;
    const boxLeft = clampBoxToSide('left', BOOK.leftPageX + 142, BOOK.y + 168, w, h);
    const boxRight = clampBoxToSide('right', BOOK.rightPageX + 210, BOOK.y + 168, w, h);
    diagrams.push({ ...d1, ...boxLeft, side: 'left' });
    diagrams.push({ ...d2, ...boxRight, side: 'right' });

    obstacles.push(makeScaleObstacle(boxLeft.x + w / 2, boxLeft.y + h + 42, 128, -0.06, 'ruler', 'left'));
    obstacles.push(makeRubberObstacle(boxLeft.x + w / 2, boxLeft.y - 48, 108, 0.08, 'left'));

    obstacles.push(makeScaleObstacle(boxRight.x + w / 2, boxRight.y + h + 42, 128, 0.06, 'ruler', 'right'));
    obstacles.push(makeRubberObstacle(boxRight.x + w / 2, boxRight.y - 48, 108, -0.08, 'right'));

    waterZones.push(makeWaterZone(BOOK.spineX - 75, BOOK.y + 332, 72, 48, -0.15));
    waterZones.push(makeWaterZone(BOOK.spineX + 75, BOOK.y + 332, 72, 48, 0.15));
    return { diagrams, obstacles, waterZones };
  }

  const w = 102;
  const h = 82;
  const cx = pageCenterX + (rng() - 0.5) * 28;
  const cy = BOOK.y + 178;
  const box = clampBoxToSide(side, cx, cy, w, h);
  diagrams.push({ ...d1, ...box, side });

  obstacles.push(
    makeScaleObstacle(box.x + w / 2, box.y + h + 42, 138, (rng() - 0.5) * 0.1, 'ruler', side),
  );
  obstacles.push(
    makeRubberObstacle(box.x + w / 2, box.y - 52, 138, (rng() - 0.5) * 0.1, side),
  );

  // Spilled water stain in the approach lane around the scale's bypass flank
  const stainX =
    side === 'left'
      ? box.x + w / 2 + 78
      : box.x + w / 2 - 78;
  waterZones.push(makeWaterZone(stainX, BOOK.y + 318, 86, 62, (rng() - 0.5) * 0.25));
  // Subtle secondary puddle near the upper approach on opposite flank
  waterZones.push(
    makeWaterZone(otherCenterX + (side === 'left' ? -40 : 40), BOOK.y + 260, 56, 42, 0.2),
  );

  return { diagrams, obstacles, waterZones };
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

function selectDailyFormation(pageIndex: number, twistId: DailyTwist['id']): PuzzleFormationId {
  if (pageIndex <= 1) return 'open';

  if (twistId === 'angled-ruler') {
    if (pageIndex === 2) return 'scale-shield';
    if (pageIndex <= 6) return 'angled-ruler-bank';
    if (pageIndex === 7) return 'backboard-bank';
    if (pageIndex === 8) return 'angled-ruler-bank';
    return 'wet-skid-backboard';
  }

  if (twistId === 'exam-backboard') {
    if (pageIndex === 2 || pageIndex === 3) return 'scale-shield';
    if (pageIndex <= 7) return 'backboard-bank';
    return 'wet-skid-backboard';
  }

  // Standard / Water Stain / Heavy Spine progression across Pages 1–10
  if (pageIndex === 2 || pageIndex === 3) return 'scale-shield';
  if (pageIndex === 4 || pageIndex === 6) return 'backboard-bank';
  if (pageIndex === 5 || pageIndex === 8) return 'angled-ruler-bank';
  return 'wet-skid-backboard';
}

export function generateDailyTextbook(dateInfo: DailyDateInfo = getUTCDateInfo()): TextbookData {
  const rng = mulberry32(hashString(`pageflick-daily-${dateInfo.isoDate}`));
  const subject = SUBJECTS[dateInfo.weekday % SUBJECTS.length];
  const dailyTwist = getDailyTwist(dateInfo.isoDate);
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
    const formation = selectDailyFormation(p, dailyTwist.id);
    const side: 'left' | 'right' = p % 2 === 0 ? (rng() < 0.55 ? 'left' : 'right') : pages[p - 1].diagrams[0].side === 'left' ? 'right' : 'left';
    const d1 = nextDiagram();
    const d2 = p === 9 ? nextDiagram() : undefined;

    const layout = buildFormationLayout({
      formation,
      side,
      d1,
      d2,
      rng,
      compactDual: p === 9,
      addTwistWater: dailyTwist.id === 'water-stain' && p >= 2 && formation !== 'wet-skid-backboard',
    });

    const isHeavySpineTwist = dailyTwist.id === 'deep-spine' && p >= 2;
    const isFinalHeavy = p >= 7 && formation === 'wet-skid-backboard';
    const hasDeepSpine = isHeavySpineTwist || isFinalHeavy;
    const spineFactor = isHeavySpineTwist
      ? SPINE_DEEP_FACTOR
      : p >= 7
        ? 1.35
        : p >= 4
          ? 1.15
          : 1.0;
    const spineHalfWidth = hasDeepSpine ? SPINE_DEEP_HALF_WIDTH : SPINE_BASE_HALF_WIDTH;

    pages.push({
      index: p,
      pageLeftNum,
      pageRightNum,
      tierLabel: p < 3 ? 'Chapter Intro' : p < 7 ? 'Midterm Spread' : 'Final Review',
      formationId: formation,
      twistId: dailyTwist.id,
      spineFactor,
      spineHalfWidth,
      hasDeepSpine,
      directHitPoints: dailyTwist.id === 'exam-backboard' ? 3 : 2,
      diagrams: layout.diagrams,
      obstacles: layout.obstacles,
      waterZones: layout.waterZones,
      classroomMarks: buildSeededClassroomMarks(layout.diagrams, rng),
      textLines: buildFauxTextLines(layout.diagrams, rng),
      marginNote: layout.diagrams[0].marginNote,
    });
  }

  return {
    dateInfo,
    subject,
    dailyTwist,
    fallbackBenchmate,
    pages,
    seedHash: hashString(`benchmate-shots-${dateInfo.isoDate}`),
  };
}

/**
 * Generates an arbitrary page (0..∞) deterministically for Endless Exam mode.
 * Escalates cleanly through the 5 deterministic puzzle formations across 4 Endless Exam tiers.
 */
export function generateEndlessPage(isoDate: string, pageIndex: number): TextbookPage {
  const rng = mulberry32(hashString(`pageflick-endless-${isoDate}-p${pageIndex}`));
  const dailyTwist = getDailyTwist(isoDate);
  const diagPool = shuffledDiagrams(rng);
  const d1 = diagPool[0];
  const d2 = diagPool[1];

  const pageLeftNum = 10 + pageIndex * 2;
  const pageRightNum = pageLeftNum + 1;
  const side: 'left' | 'right' = pageIndex % 2 === 0 ? 'left' : 'right';

  let tierLabel = 'Warm-up';
  let formation: PuzzleFormationId = 'open';
  let spineFactor = 1.0;
  let hasDeepSpine = false;

  if (pageIndex < 2) {
    tierLabel = 'Warm-up';
    formation = 'open';
    spineFactor = 1.0;
  } else if (pageIndex < 4) {
    tierLabel = 'Warm-up';
    formation = dailyTwist.id === 'angled-ruler' && pageIndex === 3 ? 'angled-ruler-bank' : 'scale-shield';
    spineFactor = dailyTwist.id === 'deep-spine' ? SPINE_DEEP_FACTOR : 1.08;
    hasDeepSpine = dailyTwist.id === 'deep-spine';
  } else if (pageIndex < 7) {
    tierLabel = 'Classwork';
    formation =
      dailyTwist.id === 'angled-ruler'
        ? pageIndex % 2 === 0
          ? 'angled-ruler-bank'
          : 'backboard-bank'
        : pageIndex === 5
          ? 'angled-ruler-bank'
          : 'backboard-bank';
    spineFactor = dailyTwist.id === 'deep-spine' ? SPINE_DEEP_FACTOR : 1.18;
    hasDeepSpine = dailyTwist.id === 'deep-spine';
  } else if (pageIndex < 12) {
    tierLabel = 'Exam Mode';
    formation =
      pageIndex % 3 === 0
        ? 'wet-skid-backboard'
        : pageIndex % 2 === 0
          ? 'angled-ruler-bank'
          : 'backboard-bank';
    spineFactor = dailyTwist.id === 'deep-spine' ? SPINE_DEEP_FACTOR : 1.5;
    hasDeepSpine = dailyTwist.id === 'deep-spine';
  } else {
    tierLabel = 'Topper Zone';
    formation = 'wet-skid-backboard';
    spineFactor = SPINE_DEEP_FACTOR;
    hasDeepSpine = true;
  }

  const layout = buildFormationLayout({
    formation,
    side,
    d1,
    d2,
    rng,
    compactDual: pageIndex >= 12,
    addTwistWater: dailyTwist.id === 'water-stain' && pageIndex >= 2 && formation !== 'wet-skid-backboard',
  });

  return {
    index: pageIndex,
    pageLeftNum,
    pageRightNum,
    tierLabel,
    formationId: formation,
    twistId: dailyTwist.id,
    spineFactor,
    spineHalfWidth: hasDeepSpine ? SPINE_DEEP_HALF_WIDTH : SPINE_BASE_HALF_WIDTH,
    hasDeepSpine,
    directHitPoints: dailyTwist.id === 'exam-backboard' ? 3 : 2,
    diagrams: layout.diagrams,
    obstacles: layout.obstacles,
    waterZones: layout.waterZones,
    classroomMarks: buildSeededClassroomMarks(layout.diagrams, rng),
    textLines: buildFauxTextLines(layout.diagrams, rng),
    marginNote: layout.diagrams[0].marginNote,
  };
}
