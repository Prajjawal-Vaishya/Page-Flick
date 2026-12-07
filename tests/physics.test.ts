import { describe, expect, it } from 'vitest';
import { BOOK } from '../src/shared/constants';
import {
  computeDeterministicSpin,
  evaluateShot,
  getDirectHitCoreRect,
  stepCutterPhysics,
  type CutterBody,
} from '../src/shared/physics';
import type { EraserObstacle, TextbookPage } from '../src/shared/types';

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

  it('awards Edge Touch (+1) in the outer margin ring of the diagram box', () => {
    const d = samplePage.diagrams[0];
    // Just inside outer border, outside inner 55% core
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
  it('simulates trajectories deterministically even after eraser ricochets', () => {
    const obstacles: EraserObstacle[] = [{ x: 380, y: 310, w: 52, h: 24, angle: 0.14 }];
    const runSim = (): CutterBody => {
      const spin = computeDeterministicSpin(1.8, 0.72);
      const body: CutterBody = { x: 395, y: 520, vx: 1.8, vy: -14.5, angle: 0, spin };
      for (let i = 0; i < 200; i++) {
        stepCutterPhysics(body, obstacles, 1.2);
        if (body.vx === 0 && body.vy === 0) break;
      }
      return body;
    };

    const a = runSim();
    const b = runSim();
    expect(a).toEqual(b);
  });

  it('applies stronger spine deflection when spineFactor increases', () => {
    const simWithSpine = (spineFactor: number): number => {
      const body: CutterBody = { x: BOOK.spineX + 5, y: 240, vx: 0.4, vy: -6.5, angle: 0, spin: 0 };
      for (let i = 0; i < 40; i++) {
        stepCutterPhysics(body, [], spineFactor);
      }
      return body.x;
    };

    const mild = simWithSpine(1.0);
    const strong = simWithSpine(1.8);
    expect(strong).not.toBe(mild);
  });
});
