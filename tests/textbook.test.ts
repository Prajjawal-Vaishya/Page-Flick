import { describe, expect, it } from 'vitest';
import { BOOK, SPINE_DEEP_FACTOR, SPINE_DEEP_HALF_WIDTH } from '../src/shared/constants';
import { getUTCDateInfo } from '../src/shared/prng';
import {
  generateDailyTextbook,
  generateEndlessPage,
  getDailyTwist,
} from '../src/shared/textbook';

describe('getDailyTwist', () => {
  it('rotates deterministically across the 4 Daily Period Twists by UTC day', () => {
    expect(getDailyTwist('2026-01-01').id).toBe('water-stain');
    expect(getDailyTwist('2026-01-02').id).toBe('angled-ruler');
    expect(getDailyTwist('2026-01-03').id).toBe('deep-spine');
    expect(getDailyTwist('2026-01-04').id).toBe('exam-backboard');
    expect(getDailyTwist('2026-01-05').id).toBe('water-stain');
  });
});

describe('generateDailyTextbook', () => {
  it('generates identical 10-page textbooks for the same UTC date', () => {
    const dateInfo = getUTCDateInfo(new Date('2026-12-08T10:00:00Z'));
    const a = generateDailyTextbook(dateInfo);
    const b = generateDailyTextbook(dateInfo);

    expect(a.pages).toHaveLength(10);
    expect(a.subject.name).toBe(b.subject.name);
    expect(a.dailyTwist.id).toBe(b.dailyTwist.id);
    expect(a.pages.map((p) => p.diagrams)).toEqual(b.pages.map((p) => p.diagrams));
  });

  it('keeps all diagrams inside open textbook page bounds', () => {
    const book = generateDailyTextbook(getUTCDateInfo(new Date('2026-12-08T00:00:00Z')));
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

  it('applies each Daily Period Twist mechanically to the spread', () => {
    const waterDay = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-01T00:00:00Z')));
    expect(waterDay.pages[0].waterZones).toHaveLength(0);
    expect(waterDay.pages[2].waterZones?.length).toBeGreaterThanOrEqual(1);

    const angledDay = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-02T00:00:00Z')));
    expect(angledDay.pages[3].formationId).toBe('angled-ruler-bank');

    const spineDay = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-03T00:00:00Z')));
    expect(spineDay.pages[3].spineFactor).toBe(SPINE_DEEP_FACTOR);
    expect(spineDay.pages[3].spineHalfWidth).toBe(SPINE_DEEP_HALF_WIDTH);

    const examDay = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-04T00:00:00Z')));
    expect(examDay.pages[0].directHitPoints).toBe(3);
    expect(examDay.pages[4].formationId).toBe('backboard-bank');
  });
});

describe('generateEndlessPage', () => {
  it('escalates through all 5 puzzle formations and 4 Endless Exam difficulty tiers deterministically', () => {
    const p1 = generateEndlessPage('2026-12-07', 0);
    const p3 = generateEndlessPage('2026-12-07', 2);
    const p5 = generateEndlessPage('2026-12-07', 4);
    const p6 = generateEndlessPage('2026-12-07', 5);
    const p14 = generateEndlessPage('2026-12-07', 13);

    expect(p1.tierLabel).toBe('Warm-up');
    expect(p1.formationId).toBe('open');
    expect(p1.obstacles).toHaveLength(0);

    expect(p3.formationId).toBe('scale-shield');
    expect(p3.obstacles.some((o) => o.kind === 'ruler')).toBe(true);

    expect(p5.tierLabel).toBe('Classwork');
    expect(p5.formationId).toBe('backboard-bank');
    expect(p5.obstacles.length).toBeGreaterThanOrEqual(2);

    expect(p6.formationId).toBe('angled-ruler-bank');
    expect(p6.obstacles.some((o) => o.kind === 'angled-ruler')).toBe(true);

    expect(p14.tierLabel).toBe('Topper Zone');
    expect(p14.formationId).toBe('wet-skid-backboard');
    expect(p14.waterZones?.length).toBeGreaterThanOrEqual(1);
    expect(p14.spineFactor).toBe(SPINE_DEEP_FACTOR);

    expect(generateEndlessPage('2026-12-07', 13).diagrams).toEqual(p14.diagrams);
  });
});
