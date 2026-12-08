import { describe, expect, it } from 'vitest';
import { computeAiShot, planClassroomAiShot } from '../src/shared/ai';
import { AI_DIFFICULTIES, ALLOW_RAIL_SLIDE, DEFAULT_SPAWN_X } from '../src/shared/constants';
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

  it('evaluates jittered shots before selection so expectedResult matches actual physics 100%', () => {
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-01T00:00:00Z')));
    let seed = 101;
    for (const difficulty of ['easy', 'mid', 'hard'] as const) {
      for (const page of book.pages) {
        const decision = computeAiShot(difficulty, page, mulberry32(seed++), DEFAULT_SPAWN_X);
        expect(decision.candidatesTested).toBeGreaterThanOrEqual(30);
        expect(decision.candidatesTested).toBeLessThanOrEqual(60);

        const actual = simulatePageShot(
          page,
          decision.startX,
          decision.vx,
          decision.vy,
          decision.powerNorm,
        );
        expect(actual.evalResult.type).toBe(decision.expectedResult);
      }
    }
  });

  it('uses explicit rubber bank-shot vectors on backboard-bank or angled-ruler-bank puzzles', () => {
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-01T00:00:00Z')));
    const bankPages = book.pages.filter(
      (p) => p.formationId === 'backboard-bank' || p.formationId === 'angled-ruler-bank',
    );
    expect(bankPages.length).toBeGreaterThanOrEqual(2);
    const anyBank = bankPages.some((p) => {
      for (let s = 1; s <= 12; s++) {
        const shot = computeAiShot('hard', p, mulberry32(300 + s), DEFAULT_SPAWN_X);
        if (shot.usedBankShot && shot.expectedResult !== 'miss') return true;
      }
      return false;
    });
    expect(anyBank).toBe(true);
  });

  it('guarantees every page across all 4 Daily Twists and Endless 1–16 has a solvable hit for Hard AI', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'];
    const unsolvable: string[] = [];

    const hasSolvableSeed = (page: ReturnType<typeof generateEndlessPage>) => {
      for (let s = 1; s <= 12; s++) {
        const d = planClassroomAiShot(page, 'hard', mulberry32(700 + s));
        if (d.expectedResult !== 'miss') return true;
      }
      return false;
    };

    for (const d of dates) {
      const book = generateDailyTextbook(getUTCDateInfo(new Date(`${d}T00:00:00Z`)));
      for (const page of book.pages) {
        if (!hasSolvableSeed(page)) {
          unsolvable.push(`DAILY ${d} p${page.index}`);
        }
      }
    }

    for (let idx = 0; idx < 16; idx++) {
      const ePage = generateEndlessPage('2026-12-08', idx);
      if (!hasSolvableSeed(ePage)) {
        unsolvable.push(`ENDLESS p${idx}`);
      }
    }
    expect(unsolvable).toEqual([]);
  });

  it('enforces Consecutive Hit Caps (1 / 2 / 3) and Lead Governor throttling', () => {
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-01T00:00:00Z')));
    const page = book.pages[0];

    // Consecutive hit cap forces a verified miss when streak reaches tier cap
    for (const diff of ['easy', 'mid', 'hard'] as const) {
      const cap = AI_DIFFICULTIES[diff].consecutiveHitCap;
      for (let s = 1; s <= 8; s++) {
        const cappedShot = computeAiShot(diff, page, mulberry32(s), DEFAULT_SPAWN_X, {
          consecutiveHits: cap,
          aiScore: 6,
          playerScore: 6,
        });
        expect(cappedShot.governedByCap).toBe(true);
        expect(cappedShot.expectedResult).toBe('miss');
      }
    }

    // Lead Governor substantially lowers hit rate when bot holds a big lead (+5)
    let evenHits = 0;
    let bigLeadHits = 0;
    for (let s = 1; s <= 40; s++) {
      const evenShot = computeAiShot('mid', page, mulberry32(1000 + s), DEFAULT_SPAWN_X, {
        consecutiveHits: 0,
        aiScore: 6,
        playerScore: 6,
      });
      if (evenShot.expectedResult !== 'miss') evenHits++;

      const leadShot = computeAiShot('mid', page, mulberry32(1000 + s), DEFAULT_SPAWN_X, {
        consecutiveHits: 0,
        aiScore: 11,
        playerScore: 6,
      });
      expect(leadShot.governedByLead).toBe(true);
      if (leadShot.expectedResult !== 'miss') bigLeadHits++;
    }
    expect(bigLeadHits).toBeLessThan(evenHits);
  });

  it('strictly orders Front Bencher < Class Topper < Backbencher across hit rates, direct shares, and 10-page scores', () => {
    const dates = ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-04'];
    const simulateTier = (difficulty: 'easy' | 'mid' | 'hard') => {
      let totalShots = 0;
      let hits = 0;
      let directs = 0;
      let maxObservedStreak = 0;
      let totalScoreAcrossBooks = 0;
      let bookCount = 0;
      let seed = 1;

      for (const d of dates) {
        const book = generateDailyTextbook(getUTCDateInfo(new Date(`${d}T00:00:00Z`)));
        for (let rep = 0; rep < 3; rep++) {
          bookCount++;
          let streak = 0;
          let aiScore = 0;
          let simulatedHumanScore = 0;
          for (const page of book.pages) {
            const shot = computeAiShot(difficulty, page, mulberry32(seed++), DEFAULT_SPAWN_X, {
              consecutiveHits: streak,
              aiScore,
              playerScore: simulatedHumanScore,
              pageIndex: page.index,
            });
            const outcome = simulatePageShot(page, shot.startX, shot.vx, shot.vy, shot.powerNorm);
            totalShots++;
            if (outcome.evalResult.type !== 'miss') {
              hits++;
              streak++;
              maxObservedStreak = Math.max(maxObservedStreak, streak);
              aiScore += outcome.evalResult.type === 'direct' ? 2 : 1;
              if (outcome.evalResult.type === 'direct') directs++;
            } else {
              streak = 0;
            }
            // Average human opponent keeps pace (~1.0 pt/page) in normal matches
            if ((page.index + rep) % 3 !== 0) {
              simulatedHumanScore += 1 + ((page.index + rep) % 2);
            }
          }
          totalScoreAcrossBooks += aiScore;
        }
      }

      return {
        hitRate: hits / totalShots,
        directShare: directs / totalShots,
        avg10PageScore: totalScoreAcrossBooks / bookCount,
        maxObservedStreak,
      };
    };

    const easy = simulateTier('easy');
    const mid = simulateTier('mid');
    const hard = simulateTier('hard');

    expect(easy.maxObservedStreak).toBeLessThanOrEqual(AI_DIFFICULTIES.easy.consecutiveHitCap);
    expect(mid.maxObservedStreak).toBeLessThanOrEqual(AI_DIFFICULTIES.mid.consecutiveHitCap);
    expect(hard.maxObservedStreak).toBeLessThanOrEqual(AI_DIFFICULTIES.hard.consecutiveHitCap);

    expect(easy.hitRate).toBeLessThan(mid.hitRate);
    expect(mid.hitRate).toBeLessThan(hard.hitRate);

    expect(easy.directShare).toBeLessThan(mid.directShare);
    expect(mid.directShare).toBeLessThan(hard.directShare);

    expect(easy.avg10PageScore).toBeLessThan(mid.avg10PageScore);
    expect(mid.avg10PageScore).toBeLessThan(hard.avg10PageScore);

    expect(easy.hitRate).toBeGreaterThanOrEqual(0.28);
    expect(easy.hitRate).toBeLessThanOrEqual(0.46);

    expect(mid.hitRate).toBeGreaterThanOrEqual(0.48);
    expect(mid.hitRate).toBeLessThanOrEqual(0.66);

    expect(hard.hitRate).toBeGreaterThanOrEqual(0.68);
    expect(hard.hitRate).toBeLessThanOrEqual(0.84);
  });
});
