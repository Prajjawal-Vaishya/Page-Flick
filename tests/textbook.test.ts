import { describe, expect, it } from 'vitest';
import { BOOK } from '../src/shared/constants';
import { getUTCDateInfo } from '../src/shared/prng';
import { generateDailyTextbook, generateEndlessPage } from '../src/shared/textbook';

describe('generateDailyTextbook', () => {
  it('generates identical 10-page textbooks for the same UTC date', () => {
    const dateInfo = getUTCDateInfo(new Date('2026-12-07T10:00:00Z'));
    const a = generateDailyTextbook(dateInfo);
    const b = generateDailyTextbook(dateInfo);

    expect(a.pages).toHaveLength(10);
    expect(a.subject.name).toBe(b.subject.name);
    expect(a.pages.map((p) => p.diagrams)).toEqual(b.pages.map((p) => p.diagrams));
  });

  it('keeps all diagrams inside open textbook page bounds', () => {
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-12-07T00:00:00Z')));
    for (const page of book.pages) {
      expect(page.diagrams.length).toBeGreaterThanOrEqual(1);
      for (const d of page.diagrams) {
        expect(d.x).toBeGreaterThanOrEqual(BOOK.x);
        expect(d.x + d.w).toBeLessThanOrEqual(BOOK.x + BOOK.w);
        expect(d.y).toBeGreaterThanOrEqual(BOOK.y);
        expect(d.y + d.h).toBeLessThanOrEqual(BOOK.y + BOOK.h);
      }
    }
  });
});

describe('generateEndlessPage', () => {
  it('progresses through all 4 Endless Exam difficulty tiers deterministically', () => {
    const p1 = generateEndlessPage('2026-12-07', 0);
    const p5 = generateEndlessPage('2026-12-07', 4);
    const p9 = generateEndlessPage('2026-12-07', 8);
    const p14 = generateEndlessPage('2026-12-07', 13);

    expect(p1.tierLabel).toBe('Warm-up');
    expect(p1.obstacles).toHaveLength(0);

    expect(p5.tierLabel).toBe('Classwork');
    expect(p5.obstacles).toHaveLength(1);

    expect(p9.tierLabel).toBe('Exam Mode');
    expect(p9.obstacles).toHaveLength(2);
    expect(p9.spineFactor).toBeGreaterThan(p1.spineFactor);

    expect(p14.tierLabel).toBe('Topper Zone');
    expect(p14.obstacles.length).toBeGreaterThanOrEqual(2);
    expect(p14.spineFactor).toBe(1.8);

    // Deterministic replay check
    expect(generateEndlessPage('2026-12-07', 13).diagrams).toEqual(p14.diagrams);
  });
});
