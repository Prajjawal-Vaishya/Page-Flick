import { BOOK, CUTTER_SIZE, DIRECT_CORE_LINEAR_RATIO, LAUNCH, LOGICAL_W, LOGICAL_H } from './constants';
import { clamp } from './prng';
import type { EraserObstacle, PlacedDiagram, ShotResultType, TextbookPage } from './types';

export interface CutterBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
}

export interface ShotEvaluation {
  type: ShotResultType;
  points: number;
  diagram: PlacedDiagram | null;
}

export interface PlannedBenchmateShot {
  startX: number;
  pullX: number;
  pullY: number;
  vx: number;
  vy: number;
  powerNorm: number;
  spin: number;
}

export function isInsideBookBounds(x: number, y: number): boolean {
  return x >= BOOK.x && x <= BOOK.x + BOOK.w && y >= BOOK.y && y <= BOOK.y + BOOK.h;
}

/**
 * Deterministic fixed-timestep physics step shared between live play and ghost playback.
 * Avoids any non-deterministic Math.random() calls so replays match pixel-for-pixel.
 */
export function stepCutterPhysics(
  body: CutterBody,
  obstacles: EraserObstacle[],
  spineFactor = 1,
): boolean {
  body.x += body.vx;
  body.y += body.vy;
  body.angle += body.spin;

  const onBook = isInsideBookBounds(body.x, body.y);

  // Subtle drag bump when crossing the raised bottom paper lip
  if (Math.abs(body.y - (BOOK.y + BOOK.h)) < 7 && body.x >= BOOK.x && body.x <= BOOK.x + BOOK.w) {
    body.vx *= 0.965;
    body.vy *= 0.965;
  }

  // Dual-surface friction: polished wooden desk slides farther than paper pages
  const friction = onBook ? 0.964 : 0.982;
  body.vx *= friction;
  body.vy *= friction;
  body.spin *= 0.94;

  // Center-spine gutter crease: slows and laterally deflects angled shots
  if (onBook) {
    const distToSpine = body.x - BOOK.spineX;
    if (Math.abs(distToSpine) < 18) {
      body.vx *= 0.968;
      body.vy *= 0.972;
      body.vx -= Math.sign(distToSpine || 1) * 0.045 * spineFactor;
      body.spin += (body.vx > 0 ? 1 : -1) * 0.008 * spineFactor;
    }
  }

  let bounced = false;
  if (obstacles.length > 0) {
    for (const obs of obstacles) {
      const cx = obs.x + obs.w / 2;
      const cy = obs.y + obs.h / 2;
      const cos = Math.cos(-obs.angle);
      const sin = Math.sin(-obs.angle);
      const dx = body.x - cx;
      const dy = body.y - cy;
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      const halfW = obs.w / 2;
      const halfH = obs.h / 2;
      const clampedX = clamp(lx, -halfW, halfW);
      const clampedY = clamp(ly, -halfH, halfH);
      const diffX = lx - clampedX;
      const diffY = ly - clampedY;
      const distSq = diffX * diffX + diffY * diffY;
      const r = CUTTER_SIZE.hitRadius;

      if (distSq < r * r) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nLocalX = diffX / dist;
        const nLocalY = diffY / dist;
        const cosW = Math.cos(obs.angle);
        const sinW = Math.sin(obs.angle);
        const nx = nLocalX * cosW - nLocalY * sinW;
        const ny = nLocalX * sinW + nLocalY * cosW;

        const overlap = r - dist + 0.5;
        body.x += nx * overlap;
        body.y += ny * overlap;

        const vn = body.vx * nx + body.vy * ny;
        if (vn < 0) {
          const restitution = 0.72;
          const vt = nx * body.vy - ny * body.vx;
          body.vx -= (1 + restitution) * vn * nx;
          body.vy -= (1 + restitution) * vn * ny;
          body.spin += clamp(vt * 0.015, -0.14, 0.14);
          bounced = true;
        }
      }
    }
  }

  // Desk outer boundaries
  const margin = 16;
  if (body.x < margin) {
    body.x = margin;
    body.vx = Math.abs(body.vx) * 0.35;
  } else if (body.x > LOGICAL_W - margin) {
    body.x = LOGICAL_W - margin;
    body.vx = -Math.abs(body.vx) * 0.35;
  }
  if (body.y < margin) {
    body.y = margin;
    body.vy = Math.abs(body.vy) * 0.35;
  } else if (body.y > LOGICAL_H - margin) {
    body.y = LOGICAL_H - margin;
    body.vy = -Math.abs(body.vy) * 0.35;
  }

  const speed = Math.hypot(body.vx, body.vy);
  if (speed < 0.17) {
    body.vx = 0;
    body.vy = 0;
    body.spin = 0;
  }

  return bounced;
}

/**
 * Computes the inner 55%-area Direct Hit core bounding box for a diagram.
 */
export function getDirectHitCoreRect(d: PlacedDiagram): { x: number; y: number; w: number; h: number } {
  const coreW = d.w * DIRECT_CORE_LINEAR_RATIO;
  const coreH = d.h * DIRECT_CORE_LINEAR_RATIO;
  return {
    x: d.x + (d.w - coreW) / 2,
    y: d.y + (d.h - coreH) / 2,
    w: coreW,
    h: coreH,
  };
}

/**
 * Evaluates resting sharpener position against page diagrams:
 * - Direct Hit (+2): center settles inside the inner 55% core
 * - Edge Touch (+1): sharpener circle overlaps the outer illustration frame
 * - Miss (0): lands on text, margin, or off-book
 */
export function evaluateShot(x: number, y: number, page: TextbookPage): ShotEvaluation {
  let best: ShotEvaluation = { type: 'miss', points: 0, diagram: null };
  const r = CUTTER_SIZE.hitRadius;

  for (const d of page.diagrams) {
    const core = getDirectHitCoreRect(d);
    const inCore = x >= core.x && x <= core.x + core.w && y >= core.y && y <= core.y + core.h;
    if (inCore) {
      return { type: 'direct', points: 2, diagram: d };
    }

    const closestX = clamp(x, d.x, d.x + d.w);
    const closestY = clamp(y, d.y, d.y + d.h);
    const dist = Math.hypot(x - closestX, y - closestY);
    if (dist <= r) {
      best = { type: 'edge', points: 1, diagram: d };
    }
  }

  return best;
}

/**
 * Computes deterministic spin for a flick from launch geometry.
 */
export function computeDeterministicSpin(vx: number, powerNorm: number): number {
  return clamp((vx / 22) * 0.045 * (0.4 + powerNorm), -0.06, 0.06);
}

/**
 * Plans a realistic fallback shot for the Class Monitor Bot (or when a ghost runs out of recorded shots).
 */
export function planBenchmateShot(
  page: TextbookPage,
  rng: () => number,
  skill: number,
  consecutiveHits: number,
): PlannedBenchmateShot {
  const target = page.diagrams[Math.floor(rng() * page.diagrams.length)];
  let hitChance = skill - page.index * 0.022 - (consecutiveHits >= 2 ? 0.25 : 0);
  hitChance = clamp(hitChance, 0.28, 0.68);

  const roll = rng();
  let aimX = target.x + target.w / 2;
  let aimY = target.y + target.h / 2;

  if (roll < hitChance * 0.56) {
    aimX += (rng() - 0.5) * target.w * 0.42;
    aimY += (rng() - 0.5) * target.h * 0.42;
  } else if (roll < hitChance) {
    const ang = rng() * Math.PI * 2;
    aimX += Math.cos(ang) * (target.w * 0.47);
    aimY += Math.sin(ang) * (target.h * 0.47);
  } else {
    const ang = rng() * Math.PI * 2;
    const missDist = Math.max(target.w, target.h) * 0.68 + 18 + rng() * 34;
    aimX = clamp(aimX + Math.cos(ang) * missDist, BOOK.x + 26, BOOK.x + BOOK.w - 26);
    aimY = clamp(aimY + Math.sin(ang) * missDist, BOOK.y + 42, BOOK.y + BOOK.h - 26);
  }

  const startX = clamp(aimX + (rng() - 0.5) * 110, LAUNCH.minX + 12, LAUNCH.maxX - 12);
  const startY = LAUNCH.y;
  const dirAngle = Math.atan2(aimY - startY, aimX - startX);
  const desiredDist = Math.hypot(aimX - startX, aimY - startY);

  let low: number = 24;
  let high: number = LAUNCH.maxPull;
  let bestPull: number = 70;
  for (let iter = 0; iter < 11; iter++) {
    const mid = (low + high) / 2;
    const speed = mid * LAUNCH.powerScale;
    const sim: CutterBody = {
      x: startX,
      y: startY,
      vx: Math.cos(dirAngle) * speed,
      vy: Math.sin(dirAngle) * speed,
      angle: 0,
      spin: 0,
    };
    for (let step = 0; step < 240; step++) {
      stepCutterPhysics(sim, [], page.spineFactor);
      if (sim.vx === 0 && sim.vy === 0) break;
    }
    const traveled = Math.hypot(sim.x - startX, sim.y - startY);
    bestPull = mid;
    if (traveled < desiredDist) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const vx = Math.cos(dirAngle) * bestPull * LAUNCH.powerScale;
  const vy = Math.sin(dirAngle) * bestPull * LAUNCH.powerScale;
  const powerNorm = bestPull / LAUNCH.maxPull;

  return {
    startX,
    pullX: startX - Math.cos(dirAngle) * bestPull,
    pullY: startY - Math.sin(dirAngle) * bestPull,
    vx,
    vy,
    powerNorm,
    spin: computeDeterministicSpin(vx, powerNorm),
  };
}
