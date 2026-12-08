import {
  AI_DIFFICULTIES,
  ALLOW_RAIL_SLIDE,
  BOOK,
  DEFAULT_SPAWN_X,
  FRICTION_DESK,
  FRICTION_PAPER_DRY,
  LAUNCH,
  LAUNCH_RAIL_MAX_X,
  LAUNCH_RAIL_MIN_X,
  LAUNCH_Y,
  RESTITUTION_ERASER,
} from './constants';
import {
  computeDeterministicSpin,
  simulatePageShot,
  type PlannedBenchmateShot,
} from './physics';
import { clamp } from './prng';
import type { AiDifficulty, DeskObstacle, PlacedDiagram, ShotResultType, TextbookPage } from './types';

interface CandidateShot {
  startX: number;
  vx: number;
  vy: number;
  powerNorm: number;
  isBank: boolean;
}

export interface EvaluatedCandidate extends CandidateShot {
  resultType: ShotResultType;
  coreDist: number;
  score: number;
  usedEraserBank: boolean;
}

export interface ClassroomAiDecision extends PlannedBenchmateShot {
  difficulty: AiDifficulty;
  candidatesTested: number;
  usedBankShot: boolean;
  expectedResult: ShotResultType;
}

export function clampRailX(x: number): number {
  return Math.max(LAUNCH_RAIL_MIN_X, Math.min(LAUNCH_RAIL_MAX_X, x));
}

function estimatePullForPath(totalDist: number, hasWater: boolean, factor = 1): number {
  const deskDist = 74;
  const paperDist = Math.max(0, totalDist - deskDist);
  const drySpeed = deskDist * (1 - FRICTION_DESK) + paperDist * (1 - FRICTION_PAPER_DRY) + 0.25;
  const speed = (hasWater ? drySpeed * 0.84 : drySpeed) * factor;
  return clamp(speed / LAUNCH.powerScale, LAUNCH.minPull + 4, LAUNCH.maxPull);
}

function makeCandidate(
  startX: number,
  aimX: number,
  aimY: number,
  pull: number,
  isBank: boolean,
): CandidateShot {
  const clampedStartX = clampRailX(startX);
  const clampedPull = clamp(pull, LAUNCH.minPull + 2, LAUNCH.maxPull);
  const dx = aimX - clampedStartX;
  const dy = aimY - LAUNCH_Y;
  const ang = Math.atan2(dy, dx);
  const speed = clampedPull * LAUNCH.powerScale;
  return {
    startX: clampedStartX,
    vx: Math.cos(ang) * speed,
    vy: Math.sin(ang) * speed,
    powerNorm: clampedPull / LAUNCH.maxPull,
    isBank,
  };
}

function buildRubberBankCandidates(
  diagram: PlacedDiagram,
  rubber: DeskObstacle,
  allowedStartXs: number[],
  hasWater: boolean,
  hardMode: boolean,
): CandidateShot[] {
  const results: CandidateShot[] = [];
  const ex = rubber.x + rubber.w / 2;
  const ey = rubber.y + rubber.h / 2;
  const tx = diagram.x + diagram.w / 2;
  const ty = diagram.y + diagram.h / 2;

  const nx = -Math.sin(rubber.angle);
  const ny = Math.cos(rubber.angle);
  const dTarget = (tx - ex) * nx + (ty - ey) * ny;

  const mirrorX = tx - 2 * dTarget * nx;
  const mirrorY = ty - 2 * dTarget * ny;

  const ux = Math.cos(rubber.angle);
  const uy = Math.sin(rubber.angle);

  for (const sx of allowedStartXs) {
    // 1. Specular mirror-reflected bank shot from legal spawn(s)
    const rdx = mirrorX - sx;
    const rdy = mirrorY - LAUNCH_Y;
    const denom = rdx * uy - rdy * ux;
    if (Math.abs(denom) > 0.001) {
      const t = ((ex - sx) * uy - (ey - LAUNCH_Y) * ux) / denom;
      if (t > 0.05 && t < 1.5) {
        const hitX = sx + rdx * t;
        const hitY = LAUNCH_Y + rdy * t;
        const alongRubber = (hitX - ex) * ux + (hitY - ey) * uy;
        if (Math.abs(alongRubber) <= rubber.w * 0.68 && hitY < LAUNCH_Y - 40) {
          const leg1 = Math.hypot(hitX - sx, hitY - LAUNCH_Y);
          const leg2 = Math.hypot(tx - hitX, ty - hitY);
          const totalEff = leg1 + leg2 / RESTITUTION_ERASER;
          const mults = hardMode ? [0.88, 0.96, 1.04, 1.12] : [0.95, 1.04];
          for (const mult of mults) {
            results.push(makeCandidate(sx, hitX, hitY, estimatePullForPath(totalEff, hasWater, mult), true));
          }
        }
      }
    }

    // 2. Direct offset sweeps along the rubber backboard face from legal spawn(s)
    const leg1 = Math.hypot(ex - sx, ey - LAUNCH_Y);
    const leg2 = Math.hypot(tx - ex, ty - ey);
    const totalEff = leg1 + leg2 / RESTITUTION_ERASER;
    const offsets = hardMode ? [-0.45, -0.25, 0, 0.25, 0.45] : [-0.32, 0, 0.32];
    const powerMults = hardMode ? [0.9, 0.98, 1.08] : [0.98, 1.06];
    for (const off of offsets) {
      for (const mult of powerMults) {
        results.push(
          makeCandidate(
            sx,
            ex + ux * rubber.w * off,
            ey + uy * rubber.w * off,
            estimatePullForPath(totalEff, hasWater, mult),
            true,
          ),
        );
      }
    }
  }

  return results;
}

function generateCandidatesForPage(
  page: TextbookPage,
  difficulty: AiDifficulty,
  playerSpawnX: number,
): CandidateShot[] {
  const cfg = AI_DIFFICULTIES[difficulty];
  const budget = clamp(cfg.candidateBudget, 30, 60);
  const hardMode = difficulty === 'hard';
  const hasWater = (page.waterZones?.length ?? 0) > 0;
  const erasers = page.obstacles.filter((o) => o.kind !== 'ruler' && o.kind !== 'angled-ruler');
  const rulers = page.obstacles.filter((o) => o.kind === 'ruler' || o.kind === 'angled-ruler');

  const lockedSpawnX = clampRailX(playerSpawnX);

  // Strict fairness: bot uses exact human spawn X unless rail-sliding is enabled for both
  const allowedStartXs = ALLOW_RAIL_SLIDE
    ? [
        clampRailX(lockedSpawnX - 140),
        clampRailX(lockedSpawnX - 70),
        lockedSpawnX,
        clampRailX(lockedSpawnX + 70),
        clampRailX(lockedSpawnX + 140),
      ]
    : [lockedSpawnX];

  const raw: CandidateShot[] = [];

  for (const d of page.diagrams) {
    const tx = d.x + d.w / 2;
    const ty = d.y + d.h / 2;

    const powerFactors = hasWater
      ? hardMode
        ? [0.66, 0.8, 0.92, 1.04, 1.15]
        : [0.76, 0.94, 1.1]
      : hardMode
        ? [0.86, 0.94, 1.0, 1.08, 1.16]
        : [0.92, 1.0, 1.08];

    // 1. Direct & angled bypass shots strictly from legal spawn(s)
    for (const sx of allowedStartXs) {
      const aimOffsets: Array<{ ax: number; ay: number }> = [
        { ax: tx, ay: ty },
        { ax: tx - d.w * 0.28, ay: ty },
        { ax: tx + d.w * 0.28, ay: ty },
      ];

      // Flank aim offsets around blocking rulers (same spawn X, curving past scale edge)
      for (const ruler of rulers) {
        const rcx = ruler.x + ruler.w / 2;
        const rcy = ruler.y + ruler.h / 2;
        const leftFlankX = rcx - ruler.w * 0.55 - 20;
        const rightFlankX = rcx + ruler.w * 0.55 + 20;
        const scaleT = (ty - LAUNCH_Y) / Math.min(-40, rcy - LAUNCH_Y);
        aimOffsets.push(
          { ax: sx + (leftFlankX - sx) * scaleT, ay: ty },
          { ax: sx + (rightFlankX - sx) * scaleT, ay: ty },
          { ax: sx + (leftFlankX - sx) * scaleT * 0.9, ay: ty },
          { ax: sx + (rightFlankX - sx) * scaleT * 0.9, ay: ty },
        );
      }

      if (hardMode && page.spineFactor >= 1.35) {
        aimOffsets.push(
          { ax: tx + (tx > sx ? 14 : -14), ay: ty - 14 },
          { ax: tx + (tx > sx ? 24 : -24), ay: ty - 18 },
        );
      }

      for (const aim of aimOffsets) {
        const dist = Math.hypot(aim.ax - sx, aim.ay - LAUNCH_Y);
        for (const pf of powerFactors) {
          raw.push(makeCandidate(sx, aim.ax, aim.ay, estimatePullForPath(dist, hasWater, pf), false));
        }
      }
    }

    // 2. Explicit rubber bank-shot candidates from the SAME legal spawn(s) (Mid & Hard AI only)
    if (cfg.allowBankShots) {
      for (const rubber of erasers) {
        raw.push(...buildRubberBankCandidates(d, rubber, allowedStartXs, hasWater, hardMode));
      }
    }
  }

  const deduped: CandidateShot[] = [];
  for (const c of raw) {
    const duplicate = deduped.some(
      (e) =>
        Math.abs(e.startX - c.startX) < 4 &&
        Math.abs(e.vx - c.vx) < 0.75 &&
        Math.abs(e.vy - c.vy) < 0.75,
    );
    if (!duplicate) {
      deduped.push(c);
    }
  }

  if (deduped.length > budget) {
    const bankShots = deduped.filter((c) => c.isBank);
    const straightShots = deduped.filter((c) => !c.isBank);
    const keptBank = bankShots.slice(0, Math.min(bankShots.length, Math.floor(budget * 0.48)));
    const keptStraight = straightShots.slice(0, budget - keptBank.length);
    return [...keptStraight, ...keptBank];
  }

  // Pad to >= 30 candidates strictly using allowedStartXs
  let padIdx = 0;
  const targetDiag = page.diagrams[0];
  while (deduped.length < 30 && targetDiag) {
    const sx = allowedStartXs[padIdx % allowedStartXs.length];
    const tx = targetDiag.x + targetDiag.w / 2 + ((padIdx % 5) - 2) * 18;
    const ty = targetDiag.y + targetDiag.h / 2;
    const dist = Math.hypot(tx - sx, ty - LAUNCH_Y);
    const pf = 0.8 + Math.floor(padIdx / 5) * 0.08;
    deduped.push(makeCandidate(sx, tx, ty, estimatePullForPath(dist, hasWater, pf), false));
    padIdx++;
  }

  return deduped;
}

/**
 * Evaluates 30–60 candidate shots from the legal spawn coordinate(s) through stepCutterPhysics()
 * and picks a shot matching the chosen Classroom AI difficulty's persona, bank-shot skill, and jitter profile.
 */
export function planClassroomAiShot(
  page: TextbookPage,
  difficulty: AiDifficulty,
  rng: () => number,
  playerSpawnX: number = DEFAULT_SPAWN_X,
): ClassroomAiDecision {
  const cfg = AI_DIFFICULTIES[difficulty];
  const candidates = generateCandidatesForPage(page, difficulty, playerSpawnX);

  const evaluated: EvaluatedCandidate[] = candidates.map((c) => {
    const sim = simulatePageShot(page, c.startX, c.vx, c.vy, c.powerNorm);
    const nearest = page.diagrams.reduce((bestDist, d) => {
      const dist = Math.hypot(sim.body.x - (d.x + d.w / 2), sim.body.y - (d.y + d.h / 2));
      return Math.min(bestDist, dist);
    }, Infinity);

    const typeScore =
      sim.evalResult.type === 'direct' ? 240 : sim.evalResult.type === 'edge' ? 110 : 0;
    const bankBonus = c.isBank && sim.hitEraser && sim.evalResult.type !== 'miss' ? 18 : 0;
    const score = typeScore + bankBonus - nearest * 1.1;

    return {
      ...c,
      resultType: sim.evalResult.type,
      coreDist: nearest,
      score,
      usedEraserBank: sim.hitEraser && c.isBank,
    };
  });

  evaluated.sort((a, b) => b.score - a.score);

  let chosen = evaluated[0];
  if (difficulty === 'easy') {
    const edgePool = evaluated.filter((e) => e.resultType === 'edge');
    const hitPool = evaluated.filter((e) => e.resultType !== 'miss');
    if (edgePool.length > 0) {
      chosen = edgePool[Math.floor(rng() * Math.min(2, edgePool.length))];
    } else if (hitPool.length > 0) {
      chosen = hitPool[Math.floor(rng() * Math.min(2, hitPool.length))];
    }
  } else if (difficulty === 'mid') {
    const hitPool = evaluated.filter((e) => e.resultType !== 'miss');
    if (hitPool.length > 0) {
      const topSlice = Math.min(6, hitPool.length);
      chosen = hitPool[Math.floor(rng() * topSlice)];
    }
  } else {
    const directPool = evaluated.filter((e) => e.resultType === 'direct');
    if (directPool.length > 0) {
      chosen = directPool[0];
    }
  }

  const baseSpeed = Math.hypot(chosen.vx, chosen.vy);
  const basePull = clamp(baseSpeed / LAUNCH.powerScale, LAUNCH.minPull + 2, LAUNCH.maxPull);
  const baseAngle = Math.atan2(chosen.vy, chosen.vx);

  const angleJitter =
    difficulty === 'easy'
      ? (rng() - 0.5) * 2 * (cfg.jitter * 0.85)
      : difficulty === 'mid'
        ? (rng() - 0.5) * 2 * (cfg.jitter * 1.15)
        : (rng() - 0.5) * 2 * (cfg.jitter * 1.25);
  const powerJitterScale =
    difficulty === 'easy'
      ? 1 + (rng() - 0.5) * 2 * (cfg.jitter * 0.9)
      : difficulty === 'mid'
        ? 1 + (rng() - 0.5) * 2 * (cfg.jitter * 1.45)
        : 1 + (rng() - 0.5) * 2 * (cfg.jitter * 1.25);

  const finalPull = clamp(basePull * powerJitterScale, LAUNCH.minPull + 2, LAUNCH.maxPull);
  const finalAngle = clamp(baseAngle + angleJitter, -Math.PI + 0.14, -0.14);
  const finalSpeed = finalPull * LAUNCH.powerScale;
  const finalVx = Math.cos(finalAngle) * finalSpeed;
  const finalVy = Math.sin(finalAngle) * finalSpeed;
  const finalPowerNorm = finalPull / LAUNCH.maxPull;

  return {
    difficulty,
    startX: chosen.startX,
    pullX: chosen.startX - Math.cos(finalAngle) * finalPull,
    pullY: LAUNCH_Y - Math.sin(finalAngle) * finalPull,
    vx: finalVx,
    vy: finalVy,
    powerNorm: finalPowerNorm,
    spin: computeDeterministicSpin(finalVx, finalPowerNorm),
    candidatesTested: evaluated.length,
    usedBankShot: chosen.usedEraserBank,
    expectedResult: chosen.resultType,
  };
}

/**
 * Alias matching patch specification signature `computeAiShot(difficulty, page, rng, playerSpawnX)`.
 */
export function computeAiShot(
  difficulty: AiDifficulty,
  page: TextbookPage,
  rng: () => number,
  playerSpawnX: number = DEFAULT_SPAWN_X,
): ClassroomAiDecision {
  return planClassroomAiShot(page, difficulty, rng, playerSpawnX);
}

export function planBenchmateShot(
  page: TextbookPage,
  rng: () => number,
  skill = 0.72,
  playerSpawnX: number = BOOK.spineX,
): PlannedBenchmateShot {
  const difficulty: AiDifficulty = skill >= 0.85 ? 'hard' : skill >= 0.65 ? 'mid' : 'easy';
  return planClassroomAiShot(page, difficulty, rng, playerSpawnX);
}
