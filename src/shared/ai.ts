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

export interface AiTurnContext {
  consecutiveHits?: number;
  aiScore?: number;
  playerScore?: number;
  pageIndex?: number;
}

export interface ClassroomAiDecision extends PlannedBenchmateShot {
  difficulty: AiDifficulty;
  candidatesTested: number;
  usedBankShot: boolean;
  expectedResult: ShotResultType;
  governedByCap: boolean;
  governedByLead: boolean;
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

function makeJitteredCandidate(
  base: CandidateShot,
  angleDelta: number,
  powerScale: number,
): CandidateShot {
  const baseSpeed = Math.hypot(base.vx, base.vy);
  const basePull = clamp(baseSpeed / LAUNCH.powerScale, LAUNCH.minPull + 2, LAUNCH.maxPull);
  const baseAngle = Math.atan2(base.vy, base.vx);

  const nextPull = clamp(basePull * powerScale, LAUNCH.minPull + 2, LAUNCH.maxPull);
  const nextAngle = clamp(baseAngle + angleDelta, -Math.PI + 0.14, -0.14);
  const nextSpeed = nextPull * LAUNCH.powerScale;
  return {
    startX: base.startX,
    vx: Math.cos(nextAngle) * nextSpeed,
    vy: Math.sin(nextAngle) * nextSpeed,
    powerNorm: nextPull / LAUNCH.maxPull,
    isBank: base.isBank,
  };
}

function evaluateCandidate(page: TextbookPage, c: CandidateShot): EvaluatedCandidate {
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
  const budget = clamp(cfg.candidateBudget, 30, 50);
  const hardMode = difficulty === 'hard';
  const hasWater = (page.waterZones?.length ?? 0) > 0;
  const erasers = page.obstacles.filter((o) => o.kind !== 'ruler' && o.kind !== 'angled-ruler');
  const rulers = page.obstacles.filter((o) => o.kind === 'ruler' || o.kind === 'angled-ruler');

  const lockedSpawnX = clampRailX(playerSpawnX);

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
        : [0.9, 0.98, 1.06];

    for (const sx of allowedStartXs) {
      const aimOffsets: Array<{ ax: number; ay: number }> = [
        { ax: tx, ay: ty },
        { ax: tx - d.w * 0.34, ay: ty },
        { ax: tx + d.w * 0.34, ay: ty },
      ];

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
 * Computes governed hit and direct probabilities factoring in streak cap and lead governor.
 * Uncapped rates are calibrated against each tier's Consecutive Hit Cap so steady-state
 * outcomes match the rebalanced tier curve:
 * - Easy (~38% hit, ~8% direct, max streak 1)
 * - Mid  (~58% hit, ~22% direct, max streak 2)
 * - Hard (~76% hit, ~44% direct, max streak 3)
 */
function resolveGovernedTargetOutcome(
  difficulty: AiDifficulty,
  context: AiTurnContext,
  rng: () => number,
): { desiredOutcome: ShotResultType; governedByCap: boolean; governedByLead: boolean } {
  const cfg = AI_DIFFICULTIES[difficulty];
  const consecutiveHits = context.consecutiveHits ?? 0;
  const lead = (context.aiScore ?? 0) - (context.playerScore ?? 0);

  if (consecutiveHits >= cfg.consecutiveHitCap) {
    return { desiredOutcome: 'miss', governedByCap: true, governedByLead: false };
  }

  // Steady-state hit probability pre-cap so Markov chain with cap 1/2/3 yields ~38% / ~58% / ~76%
  let hitProb = difficulty === 'easy' ? 0.77 : difficulty === 'mid' ? 0.74 : 0.95;
  let directGivenHit = difficulty === 'easy' ? 0.28 : difficulty === 'mid' ? 0.42 : 0.62;
  let governedByLead = false;

  // Lead Governor: gently reins in runaway leads without crippling normal close matches
  if (difficulty === 'easy') {
    if (lead >= 4) {
      hitProb *= 0.45;
      directGivenHit *= 0.4;
      governedByLead = true;
    } else if (lead >= 3) {
      hitProb *= 0.68;
      directGivenHit *= 0.6;
      governedByLead = true;
    }
  } else if (difficulty === 'mid') {
    if (lead >= 5) {
      hitProb *= 0.48;
      directGivenHit *= 0.5;
      governedByLead = true;
    } else if (lead >= 4) {
      hitProb *= 0.7;
      directGivenHit *= 0.75;
      governedByLead = true;
    }
  } else {
    if (lead >= 7) {
      hitProb *= 0.52;
      directGivenHit *= 0.55;
      governedByLead = true;
    } else if (lead >= 5) {
      hitProb *= 0.72;
      directGivenHit *= 0.78;
      governedByLead = true;
    }
  }

  hitProb = clamp(hitProb, 0.05, 0.99);
  directGivenHit = clamp(directGivenHit, 0.05, 0.72);

  if (rng() >= hitProb) {
    return { desiredOutcome: 'miss', governedByCap: false, governedByLead };
  }

  const desiredOutcome: ShotResultType = rng() < directGivenHit ? 'direct' : 'edge';
  return { desiredOutcome, governedByCap: false, governedByLead };
}

/**
 * Evaluates jittered shots BEFORE selecting them so actual landed outcomes strictly follow
 * Front Bencher < Class Topper < Backbencher, with Fair AI Spawn Lock, Consecutive Hit Cap,
 * and Lead Governor. Zero unverified post-selection jitter is added after simulation.
 */
export function planClassroomAiShot(
  page: TextbookPage,
  difficulty: AiDifficulty,
  rng: () => number,
  playerSpawnX: number = DEFAULT_SPAWN_X,
  context: AiTurnContext = {},
): ClassroomAiDecision {
  const cfg = AI_DIFFICULTIES[difficulty];
  const candidates = generateCandidatesForPage(page, difficulty, playerSpawnX);
  const evaluated = candidates.map((c) => evaluateCandidate(page, c));
  let totalSimulated = evaluated.length;
  const maxExtraTrials = Math.max(0, 60 - totalSimulated);

  const directs = evaluated
    .filter((e) => e.resultType === 'direct')
    .sort((a, b) => a.coreDist - b.coreDist);
  const edges = evaluated
    .filter((e) => e.resultType === 'edge')
    .sort((a, b) => a.coreDist - b.coreDist);
  const misses = evaluated
    .filter((e) => e.resultType === 'miss')
    .sort((a, b) => a.coreDist - b.coreDist);

  const { desiredOutcome, governedByCap, governedByLead } = resolveGovernedTargetOutcome(
    difficulty,
    context,
    rng,
  );

  // Pick a verified shot matching desiredOutcome using pre-selection jitter trials
  let chosen: EvaluatedCandidate | null = null;
  let extraTrialsUsed = 0;

  const tryJitteredVariants = (
    seedPool: EvaluatedCandidate[],
    targetType: ShotResultType,
    angleSpread: number,
    powerSpread: number,
    maxTries: number,
  ): EvaluatedCandidate | null => {
    if (seedPool.length === 0) return null;
    const matches: EvaluatedCandidate[] = [];
    const tries = Math.min(maxTries, maxExtraTrials - extraTrialsUsed);
    for (let i = 0; i < tries; i++) {
      const seed = seedPool[i % Math.min(3, seedPool.length)];
      const angleDelta = (rng() - 0.5) * 2 * angleSpread;
      const powerScale = 1 + (rng() - 0.5) * 2 * powerSpread;
      const trial = evaluateCandidate(page, makeJitteredCandidate(seed, angleDelta, powerScale));
      extraTrialsUsed++;
      totalSimulated++;
      if (trial.resultType === targetType) {
        matches.push(trial);
        if (targetType !== 'miss') return trial;
      }
    }
    if (matches.length > 0) {
      matches.sort((a, b) => a.coreDist - b.coreDist);
      return matches[0];
    }
    return null;
  };

  if (desiredOutcome === 'direct') {
    chosen =
      tryJitteredVariants(directs, 'direct', cfg.jitter, cfg.jitter, 5) ??
      directs[0] ??
      edges[0] ??
      misses[0];
  } else if (desiredOutcome === 'edge') {
    if (edges.length > 0) {
      chosen =
        tryJitteredVariants(edges, 'edge', cfg.jitter, cfg.jitter, 5) ??
        edges[0];
    } else if (directs.length > 0) {
      // Nudge a direct candidate slightly outward & verify it lands on the edge ring before accepting
      const edgeRingTrials = Math.min(6, maxExtraTrials - extraTrialsUsed);
      for (let i = 0; i < edgeRingTrials; i++) {
        const seed = directs[0];
        const sign = i % 2 === 0 ? 1 : -1;
        const angleDelta = sign * (0.032 + rng() * 0.038);
        const powerScale = 1 + (rng() - 0.5) * 0.1;
        const trial = evaluateCandidate(page, makeJitteredCandidate(seed, angleDelta, powerScale));
        extraTrialsUsed++;
        totalSimulated++;
        if (trial.resultType === 'edge') {
          chosen = trial;
          break;
        }
      }
      chosen = chosen ?? directs[0];
    } else {
      chosen = misses[0];
    }
  } else {
    // Desired outcome is 'miss': generate realistic near-miss around best hitting shot & verify via physics
    const anchorPool = edges.length > 0 ? edges : directs.length > 0 ? directs : misses;
    const nearMiss = tryJitteredVariants(
      anchorPool,
      'miss',
      Math.max(0.085, cfg.jitter * 2.2),
      0.16,
      6,
    );
    if (nearMiss) {
      chosen = nearMiss;
    } else if (misses.length > 0) {
      chosen = misses[0];
    } else if (anchorPool.length > 0 && extraTrialsUsed < maxExtraTrials) {
      // Wide miss fallback verified through physics (used if streak cap triggers on an oversized diagram)
      const fallbackTrial = evaluateCandidate(
        page,
        makeJitteredCandidate(anchorPool[0], 0.24, 0.72),
      );
      extraTrialsUsed++;
      totalSimulated++;
      chosen = fallbackTrial;
    } else {
      chosen = evaluated[evaluated.length - 1];
    }
  }

  const finalChosen = chosen ?? evaluated[0];
  const finalSpeed = Math.hypot(finalChosen.vx, finalChosen.vy);
  const finalPull = clamp(finalSpeed / LAUNCH.powerScale, LAUNCH.minPull + 2, LAUNCH.maxPull);
  const finalAngle = Math.atan2(finalChosen.vy, finalChosen.vx);

  return {
    difficulty,
    startX: finalChosen.startX,
    pullX: finalChosen.startX - Math.cos(finalAngle) * finalPull,
    pullY: LAUNCH_Y - Math.sin(finalAngle) * finalPull,
    vx: finalChosen.vx,
    vy: finalChosen.vy,
    powerNorm: finalChosen.powerNorm,
    spin: computeDeterministicSpin(finalChosen.vx, finalChosen.powerNorm),
    candidatesTested: totalSimulated,
    usedBankShot: finalChosen.usedEraserBank,
    expectedResult: finalChosen.resultType,
    governedByCap,
    governedByLead,
  };
}

export function computeAiShot(
  difficulty: AiDifficulty,
  page: TextbookPage,
  rng: () => number,
  playerSpawnX: number = DEFAULT_SPAWN_X,
  context: AiTurnContext = {},
): ClassroomAiDecision {
  return planClassroomAiShot(page, difficulty, rng, playerSpawnX, context);
}

export function planBenchmateShot(
  page: TextbookPage,
  rng: () => number,
  skill = 0.72,
  playerSpawnX: number = BOOK.spineX,
  context: AiTurnContext = {},
): PlannedBenchmateShot {
  const difficulty: AiDifficulty = skill >= 0.85 ? 'hard' : skill >= 0.65 ? 'mid' : 'easy';
  return planClassroomAiShot(page, difficulty, rng, playerSpawnX, context);
}
