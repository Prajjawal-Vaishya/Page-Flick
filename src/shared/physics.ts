import {
  BOOK,
  CUTTER_SIZE,
  DIRECT_CORE_LINEAR_RATIO,
  FRICTION_DESK,
  FRICTION_PAPER_DRY,
  FRICTION_PAPER_WET,
  LAUNCH,
  LOGICAL_H,
  LOGICAL_W,
  PHYSICS_SUBSTEPS,
  RESTITUTION_ERASER,
  RESTITUTION_RULER,
  SPINE_BASE_HALF_WIDTH,
} from './constants';
import { clamp } from './prng';
import type {
  DeskObstacle,
  PlacedDiagram,
  ShotResultType,
  TextbookPage,
  WaterStainZone,
} from './types';

export interface CutterBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
}

export interface PhysicsStepEvents {
  hitEraser: boolean;
  hitRuler: boolean;
  onWetPaper: boolean;
  inSpine: boolean;
  bounced: boolean;
  impactX: number;
  impactY: number;
}

export interface PhysicsSurfaceOptions {
  waterZones?: WaterStainZone[];
  spineHalfWidth?: number;
  events?: PhysicsStepEvents;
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

export function isInsideWaterStain(x: number, y: number, zone: WaterStainZone): boolean {
  const ang = -(zone.angle ?? 0);
  const dx = x - zone.x;
  const dy = y - zone.y;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;
  const rx = Math.max(1, zone.rx);
  const ry = Math.max(1, zone.ry);
  return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1;
}

export function isPointOnWetPaper(x: number, y: number, waterZones?: WaterStainZone[]): boolean {
  if (!waterZones || waterZones.length === 0) return false;
  if (!isInsideBookBounds(x, y)) return false;
  for (const zone of waterZones) {
    if (isInsideWaterStain(x, y, zone)) return true;
  }
  return false;
}

export function getObstacleRestitution(obs: DeskObstacle): number {
  if (typeof obs.restitution === 'number') return obs.restitution;
  if (obs.kind === 'ruler' || obs.kind === 'angled-ruler') return RESTITUTION_RULER;
  return RESTITUTION_ERASER;
}

/**
 * Deterministic fixed-timestep physics step shared across live play, AI simulation, and ghost replays.
 * Uses PHYSICS_SUBSTEPS = 2 with rotated OBB collision math and zero Math.random() calls.
 */
export function stepCutterPhysics(
  body: CutterBody,
  obstacles: DeskObstacle[],
  spineFactor = 1,
  surfaceOptions?: PhysicsSurfaceOptions,
): boolean {
  const events = surfaceOptions?.events;
  if (events) {
    events.hitEraser = false;
    events.hitRuler = false;
    events.onWetPaper = false;
    events.inSpine = false;
    events.bounced = false;
    events.impactX = body.x;
    events.impactY = body.y;
  }

  if (body.vx === 0 && body.vy === 0 && body.spin === 0) {
    return false;
  }

  const spineHalfWidth = surfaceOptions?.spineHalfWidth ?? SPINE_BASE_HALF_WIDTH;
  const waterZones = surfaceOptions?.waterZones;
  let anyBounce = false;

  for (let sub = 0; sub < PHYSICS_SUBSTEPS; sub++) {
    body.x += body.vx / PHYSICS_SUBSTEPS;
    body.y += body.vy / PHYSICS_SUBSTEPS;
    body.angle += body.spin / PHYSICS_SUBSTEPS;

    const onBook = isInsideBookBounds(body.x, body.y);

    // Subtle drag bump when crossing the raised bottom paper lip
    if (Math.abs(body.y - (BOOK.y + BOOK.h)) < 7 && body.x >= BOOK.x && body.x <= BOOK.x + BOOK.w) {
      const lipDrag = Math.pow(0.965, 1 / PHYSICS_SUBSTEPS);
      body.vx *= lipDrag;
      body.vy *= lipDrag;
    }

    const onWetPaper = onBook && isPointOnWetPaper(body.x, body.y, waterZones);
    if (onWetPaper && events) {
      events.onWetPaper = true;
    }

    const frameFriction = onBook
      ? onWetPaper
        ? FRICTION_PAPER_WET
        : FRICTION_PAPER_DRY
      : FRICTION_DESK;
    const subFriction = Math.pow(frameFriction, 1 / PHYSICS_SUBSTEPS);
    body.vx *= subFriction;
    body.vy *= subFriction;
    body.spin *= Math.pow(0.94, 1 / PHYSICS_SUBSTEPS);

    // Center-spine gutter crease: pulls cross-page shots inward and adds subtle downward drift
    if (onBook) {
      const distToSpine = body.x - BOOK.spineX;
      if (Math.abs(distToSpine) < spineHalfWidth) {
        if (events) events.inSpine = true;
        body.vx *= Math.pow(0.968, 1 / PHYSICS_SUBSTEPS);
        body.vy *= Math.pow(0.972, 1 / PHYSICS_SUBSTEPS);
        if (Math.abs(distToSpine) > 0.25) {
          body.vx -= Math.sign(distToSpine) * ((0.048 * spineFactor) / PHYSICS_SUBSTEPS);
        }
        body.vy += (0.03 * spineFactor) / PHYSICS_SUBSTEPS;
        body.spin += ((body.vx >= 0 ? 1 : -1) * 0.008 * spineFactor) / PHYSICS_SUBSTEPS;
      }
    }

    // Rotated OBB collisions against rulers and bouncy rubber erasers
    if (obstacles.length > 0) {
      const r = CUTTER_SIZE.hitRadius;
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

        if (distSq < r * r) {
          let nLocalX = 0;
          let nLocalY = 0;
          let dist = Math.sqrt(distSq);

          if (dist < 0.0001) {
            // Center penetrated inside OBB: resolve along shallowest penetration axis
            const penX = halfW - Math.abs(lx);
            const penY = halfH - Math.abs(ly);
            if (penX < penY) {
              nLocalX = lx >= 0 ? 1 : -1;
              dist = 0;
            } else {
              nLocalY = ly >= 0 ? 1 : -1;
              dist = 0;
            }
          } else {
            nLocalX = diffX / dist;
            nLocalY = diffY / dist;
          }

          const cosW = Math.cos(obs.angle);
          const sinW = Math.sin(obs.angle);
          const nx = nLocalX * cosW - nLocalY * sinW;
          const ny = nLocalX * sinW + nLocalY * cosW;

          const overlap = r - dist + 0.35;
          body.x += nx * overlap;
          body.y += ny * overlap;

          const vn = body.vx * nx + body.vy * ny;
          if (vn < 0) {
            const restitution = getObstacleRestitution(obs);
            const vt = nx * body.vy - ny * body.vx;
            body.vx -= (1 + restitution) * vn * nx;
            body.vy -= (1 + restitution) * vn * ny;
            body.spin += clamp(vt * 0.015, -0.14, 0.14);
            anyBounce = true;

            if (events) {
              events.bounced = true;
              events.impactX = body.x - nx * r * 0.7;
              events.impactY = body.y - ny * r * 0.7;
              if (obs.kind === 'ruler' || obs.kind === 'angled-ruler') {
                events.hitRuler = true;
              } else {
                events.hitEraser = true;
              }
            }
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
  }

  const speed = Math.hypot(body.vx, body.vy);
  if (speed < 0.17) {
    body.vx = 0;
    body.vy = 0;
    body.spin = 0;
  }

  return anyBounce;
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
 * - Direct Hit (+2, or +3 on Topper Exam Period): center settles inside the inner 55% core
 * - Edge Touch (+1): sharpener circle overlaps the outer illustration frame
 * - Miss (0): lands on text, margin, or off-book
 */
export function evaluateShot(x: number, y: number, page: TextbookPage): ShotEvaluation {
  let best: ShotEvaluation = { type: 'miss', points: 0, diagram: null };
  const r = CUTTER_SIZE.hitRadius;
  const directPts = page.directHitPoints ?? 2;

  for (const d of page.diagrams) {
    const core = getDirectHitCoreRect(d);
    const inCore = x >= core.x && x <= core.x + core.w && y >= core.y && y <= core.y + core.h;
    if (inCore) {
      return { type: 'direct', points: directPts, diagram: d };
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
  return clamp((vx / 32) * 0.045 * (0.4 + powerNorm), -0.06, 0.06);
}

/**
 * Simulates a shot to rest on a TextbookPage using stepCutterPhysics().
 */
export function simulatePageShot(
  page: TextbookPage,
  startX: number,
  vx: number,
  vy: number,
  powerNorm: number,
  maxSteps = 260,
): { body: CutterBody; evalResult: ShotEvaluation; bounced: boolean; hitEraser: boolean; hitRuler: boolean } {
  const body: CutterBody = {
    x: startX,
    y: LAUNCH.y,
    vx,
    vy,
    angle: 0,
    spin: computeDeterministicSpin(vx, powerNorm),
  };

  let bounced = false;
  let hitEraser = false;
  let hitRuler = false;
  const events: PhysicsStepEvents = {
    hitEraser: false,
    hitRuler: false,
    onWetPaper: false,
    inSpine: false,
    bounced: false,
    impactX: body.x,
    impactY: body.y,
  };

  for (let step = 0; step < maxSteps; step++) {
    stepCutterPhysics(body, page.obstacles, page.spineFactor, {
      waterZones: page.waterZones,
      spineHalfWidth: page.spineHalfWidth,
      events,
    });
    if (events.bounced) bounced = true;
    if (events.hitEraser) hitEraser = true;
    if (events.hitRuler) hitRuler = true;
    if (body.vx === 0 && body.vy === 0) break;
  }

  return {
    body,
    evalResult: evaluateShot(body.x, body.y, page),
    bounced,
    hitEraser,
    hitRuler,
  };
}
