import { describe, expect, it } from 'vitest';
import {
  BOOK,
  FRICTION_DESK,
  FRICTION_PAPER_DRY,
  FRICTION_PAPER_WET,
  PHYSICS_SUBSTEPS,
  RESTITUTION_ERASER,
  RESTITUTION_RULER,
  SPINE_DEEP_FACTOR,
  SPINE_DEEP_HALF_WIDTH,
} from '../src/shared/constants';
import {
  computeDeterministicSpin,
  evaluateShot,
  getDirectHitCoreRect,
  stepCutterPhysics,
  type CutterBody,
  type PhysicsStepEvents,
} from '../src/shared/physics';
import type { DeskObstacle, TextbookPage, WaterStainZone } from '../src/shared/types';

const samplePage: TextbookPage = {
  index: 0,
  pageLeftNum: 10,
  pageRightNum: 11,
  tierLabel: 'Warm-up',
  spineFactor: 1,
  diagrams: [
    {
      id: 'microscope',
      shortName: 'Microscope',
      label: 'Fig. 3 — Optical Microscope',
      marginNote: 'adjust focus knob',
      x: 150,
      y: 150,
      w: 100,
      h: 80,
      side: 'left',
    },
  ],
  obstacles: [],
  waterZones: [],
  classroomMarks: [],
  textLines: [],
  marginNote: 'adjust focus knob',
};

describe('evaluateShot', () => {
  it('awards Direct Hit (+2) inside the inner 55% core', () => {
    const core = getDirectHitCoreRect(samplePage.diagrams[0]);
    const res = evaluateShot(core.x + core.w / 2, core.y + core.h / 2, samplePage);
    expect(res.type).toBe('direct');
    expect(res.points).toBe(2);
    expect(res.diagram?.id).toBe('microscope');
  });

  it('awards Direct Hit (+3) during Topper Exam Period', () => {
    const topperPage: TextbookPage = { ...samplePage, directHitPoints: 3 };
    const core = getDirectHitCoreRect(topperPage.diagrams[0]);
    const res = evaluateShot(core.x + core.w / 2, core.y + core.h / 2, topperPage);
    expect(res.type).toBe('direct');
    expect(res.points).toBe(3);
  });

  it('awards Edge Touch (+1) in the outer margin ring of the diagram box', () => {
    const d = samplePage.diagrams[0];
    const res = evaluateShot(d.x + 3, d.y + 3, samplePage);
    expect(res.type).toBe('edge');
    expect(res.points).toBe(1);
  });

  it('awards Edge Touch (+1) when sharpener radius touches diagram edge', () => {
    const d = samplePage.diagrams[0];
    const res = evaluateShot(d.x - 10, d.y + d.h / 2, samplePage);
    expect(res.type).toBe('edge');
    expect(res.points).toBe(1);
  });

  it('returns Miss (0) when completely clear of diagrams', () => {
    const res = evaluateShot(500, 300, samplePage);
    expect(res.type).toBe('miss');
    expect(res.points).toBe(0);
    expect(res.diagram).toBeNull();
  });
});

describe('stepCutterPhysics', () => {
  it('uses PHYSICS_SUBSTEPS = 2 and expected surface friction constants', () => {
    expect(PHYSICS_SUBSTEPS).toBe(2);
    expect(FRICTION_PAPER_WET).toBe(0.984);
    expect(FRICTION_PAPER_DRY).toBe(0.925);
    expect(FRICTION_DESK).toBe(0.955);
    expect(RESTITUTION_RULER).toBe(0.28);
    expect(RESTITUTION_ERASER).toBe(0.92);
  });

  it('simulates trajectories deterministically across rulers, erasers, and water stains', () => {
    const obstacles: DeskObstacle[] = [
      { x: 380, y: 310, w: 120, h: 16, angle: 0.14, kind: 'angled-ruler' },
      { x: 350, y: 120, w: 110, h: 22, angle: -0.2, kind: 'eraser' },
    ];
    const waterZones: WaterStainZone[] = [{ type: 'water-stain', x: 400, y: 360, rx: 80, ry: 55 }];

    const runSim = (): CutterBody => {
      const spin = computeDeterministicSpin(2.4, 0.72);
      const body: CutterBody = { x: 395, y: 520, vx: 2.4, vy: -28, angle: 0, spin };
      for (let i = 0; i < 200; i++) {
        stepCutterPhysics(body, obstacles, 1.2, { waterZones });
        if (body.vx === 0 && body.vy === 0) break;
      }
      return body;
    };

    expect(runSim()).toEqual(runSim());
  });

  it('bounces strongly off bouncy rubber (0.92) vs dead-stopping off wooden scale (0.28)', () => {
    const rubber: DeskObstacle = { x: 200, y: 200, w: 120, h: 22, angle: 0, kind: 'eraser' };
    const scale: DeskObstacle = { x: 200, y: 200, w: 120, h: 16, angle: 0, kind: 'ruler' };

    const simBounce = (obs: DeskObstacle) => {
      const body: CutterBody = { x: 260, y: 255, vx: 0, vy: -20, angle: 0, spin: 0 };
      const events: PhysicsStepEvents = {
        hitEraser: false,
        hitRuler: false,
        onWetPaper: false,
        inSpine: false,
        bounced: false,
        impactX: 0,
        impactY: 0,
      };
      for (let i = 0; i < 6; i++) {
        stepCutterPhysics(body, [obs], 1.0, { events });
        if (events.bounced) break;
      }
      return { vy: body.vy, events };
    };

    const rRes = simBounce(rubber);
    const sRes = simBounce(scale);
    expect(rRes.events.hitEraser).toBe(true);
    expect(sRes.events.hitRuler).toBe(true);
    expect(rRes.vy).toBeGreaterThan(sRes.vy * 2.5);
  });

  it('glides significantly further on wet paper (0.984) than dry paper (0.925)', () => {
    const waterZones: WaterStainZone[] = [{ type: 'water-stain', x: 260, y: 245, rx: 140, ry: 195 }];
    const runSlide = (wet: boolean): number => {
      const body: CutterBody = { x: 260, y: 425, vx: 0, vy: -6.5, angle: 0, spin: 0 };
      for (let i = 0; i < 300; i++) {
        stepCutterPhysics(body, [], 1.0, { waterZones: wet ? waterZones : [] });
        if (body.vx === 0 && body.vy === 0) break;
      }
      return 425 - body.y;
    };

    const dryDist = runSlide(false);
    const wetDist = runSlide(true);
    expect(wetDist).toBeGreaterThan(dryDist * 3.0);
  });

  it('applies stronger spine deflection and downward drift with deep-spine parameters', () => {
    const simWithSpine = (spineFactor: number, spineHalfWidth: number): CutterBody => {
      const body: CutterBody = { x: BOOK.spineX + 24, y: 240, vx: 0.4, vy: -10.5, angle: 0, spin: 0 };
      for (let i = 0; i < 40; i++) {
        stepCutterPhysics(body, [], spineFactor, { spineHalfWidth });
      }
      return body;
    };

    const mild = simWithSpine(1.0, 18);
    const strong = simWithSpine(SPINE_DEEP_FACTOR, SPINE_DEEP_HALF_WIDTH);
    expect(strong.x).not.toBe(mild.x);
    expect(strong.y).toBeGreaterThan(mild.y);
  });
});
