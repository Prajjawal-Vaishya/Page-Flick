import { describe, expect, it } from 'vitest';
import { computeAiShot, planClassroomAiShot } from '../src/shared/ai';
import { ALLOW_RAIL_SLIDE, DEFAULT_SPAWN_X } from '../src/shared/constants';
import { simulatePageShot } from '../src/shared/physics';
import { getUTCDateInfo, mulberry32 } from '../src/shared/prng';
import { generateDailyTextbook, generateEndlessPage } from '../src/shared/textbook';

describe('Classroom AI Headless Solver', () => {
  it('spawns AI strictly at the human player spawn X when rail sliding is disabled', () => {
    expect(ALLOW_RAIL_SLIDE).toBe(false);
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-12-08T00:00:00Z')));
    const page = book.pages[5];
    const shot = computeAiShot('hard', page, mulberry32(20261208), DEFAULT_SPAWN_X);
    expect(shot.startX).toBe(DEFAULT_SPAWN_X);

    const customShot = computeAiShot('mid', page, mulberry32(20261208), 400);
    expect(customShot.startX).toBe(400);
  });
  it('tests 30–60 candidates deterministically through stepCutterPhysics()', () => {
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-12-08T00:00:00Z')));
    const page = book.pages[5];

    const d1 = planClassroomAiShot(page, 'hard', mulberry32(101));
    const d2 = planClassroomAiShot(page, 'hard', mulberry32(101));
    expect(d1).toEqual(d2);
    expect(d1.candidatesTested).toBeGreaterThanOrEqual(30);
    expect(d1.candidatesTested).toBeLessThanOrEqual(60);

    const easy = planClassroomAiShot(page, 'easy', mulberry32(101));
    expect(easy.candidatesTested).toBeGreaterThanOrEqual(30);
    expect(easy.candidatesTested).toBeLessThanOrEqual(60);
    expect(easy.usedBankShot).toBe(false);
  });

  it('uses explicit rubber bank-shot vectors on backboard-bank or angled-ruler-bank puzzles', () => {
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-01T00:00:00Z')));
    const bankPages = book.pages.filter(
      (p) => p.formationId === 'backboard-bank' || p.formationId === 'angled-ruler-bank',
    );
    expect(bankPages.length).toBeGreaterThanOrEqual(2);
    const anyBank = bankPages.some(
      (p) => planClassroomAiShot(p, 'hard', mulberry32(313)).usedBankShot,
    );
    expect(anyBank).toBe(true);
  });

  it('guarantees every page across all 4 Daily Twists and Endless 1–16 is solvable', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'];
    const misses: string[] = [];
    for (const d of dates) {
      const book = generateDailyTextbook(getUTCDateInfo(new Date(`${d}T00:00:00Z`)));
      for (const page of book.pages) {
        const decision = planClassroomAiShot(page, 'hard', mulberry32(777));
        if (decision.expectedResult === 'miss') {
          misses.push(`DAILY ${d} p${page.index} ${page.formationId} diag=${JSON.stringify(page.diagrams[0])} obs=${JSON.stringify(page.obstacles)}`);
        }
      }
    }

    for (let idx = 0; idx < 16; idx++) {
      const ePage = generateEndlessPage('2026-12-08', idx);
      const decision = planClassroomAiShot(ePage, 'hard', mulberry32(777 + idx));
      if (decision.expectedResult === 'miss') {
        misses.push(`ENDLESS p${idx} ${ePage.formationId} diag=${JSON.stringify(ePage.diagrams[0])} obs=${JSON.stringify(ePage.obstacles)}`);
      }
    }
    expect(misses).toEqual([]);
  });

  it('calibrates ascending Easy (~48%), Mid (~72%), and Hard (~90%) hit rates across daily pages', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'];
    const simulateRate = (difficulty: 'easy' | 'mid' | 'hard') => {
      let hits = 0;
      let directs = 0;
      let total = 0;
      let seed = 1;
      for (const d of dates) {
        const book = generateDailyTextbook(getUTCDateInfo(new Date(`${d}T00:00:00Z`)));
        for (const page of book.pages) {
          for (let trial = 0; trial < 3; trial++) {
            const rng = mulberry32(seed++);
            const shot = planClassroomAiShot(page, difficulty, rng);
            const outcome = simulatePageShot(page, shot.startX, shot.vx, shot.vy, shot.powerNorm);
            total++;
            if (outcome.evalResult.type !== 'miss') hits++;
            if (outcome.evalResult.type === 'direct') directs++;
          }
        }
      }
      return { hitRate: hits / total, directRatio: hits > 0 ? directs / hits : 0 };
    };

    const easyStats = simulateRate('easy');
    const midStats = simulateRate('mid');
    const hardStats = simulateRate('hard');

    expect(easyStats.hitRate).toBeGreaterThanOrEqual(0.38);
    expect(easyStats.hitRate).toBeLessThanOrEqual(0.58);

    expect(midStats.hitRate).toBeGreaterThanOrEqual(0.62);
    expect(midStats.hitRate).toBeLessThanOrEqual(0.84);

    expect(hardStats.hitRate).toBeGreaterThanOrEqual(0.85);
    expect(hardStats.directRatio).toBeGreaterThan(easyStats.directRatio);

    expect(midStats.hitRate).toBeGreaterThan(easyStats.hitRate);
    expect(hardStats.hitRate).toBeGreaterThan(midStats.hitRate);
  });
});
