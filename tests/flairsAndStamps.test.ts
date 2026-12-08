import { describe, expect, it } from 'vitest';
import { computeFlairUpdate } from '../src/shared/flairs';
import {
  getMarginStampText,
  isValidMarginStampId,
  MARGIN_STAMP_OPTIONS,
} from '../src/shared/stamps';

describe('Flipped Subreddit Flair Milestones', () => {
  it('awards 📖 Front Bencher on first completed match', () => {
    const res = computeFlairUpdate([], {
      matchesPlayed: 1,
      currentStreak: 1,
      bestEndlessPage: 2,
    });
    expect(res.newlyUnlocked.map((f) => f.text)).toEqual(['📖 Front Bencher']);
    expect(res.activeFlair?.id).toBe('front_bencher');
  });

  it('awards 🔥 3-Day Attendance when reaching 3 consecutive UTC days', () => {
    const res = computeFlairUpdate(['front_bencher'], {
      matchesPlayed: 3,
      currentStreak: 3,
      bestEndlessPage: 4,
    });
    expect(res.newlyUnlocked.map((f) => f.text)).toEqual(['🔥 3-Day Attendance']);
    expect(res.activeFlair?.id).toBe('streak_3');
  });

  it('awards 📐 Class Topper on reaching Page 5+ in Endless or defeating Mid AI', () => {
    const byEndless = computeFlairUpdate(['front_bencher'], {
      matchesPlayed: 2,
      currentStreak: 1,
      bestEndlessPage: 5,
    });
    expect(byEndless.newlyUnlocked.map((f) => f.text)).toEqual(['📐 Class Topper']);
    expect(byEndless.activeFlair?.id).toBe('class_topper');

    const byMidAi = computeFlairUpdate(['front_bencher'], {
      matchesPlayed: 2,
      currentStreak: 1,
      bestEndlessPage: 0,
      defeatedMidAi: true,
    });
    expect(byMidAi.newlyUnlocked.map((f) => f.text)).toEqual(['📐 Class Topper']);
    expect(byMidAi.activeFlair?.id).toBe('class_topper');
  });

  it('awards prestigious 👑 Backbencher on Page 10+ in Endless or defeating Hard AI without downgrading later', () => {
    const unlock = computeFlairUpdate(['front_bencher', 'streak_3', 'class_topper'], {
      matchesPlayed: 5,
      currentStreak: 3,
      bestEndlessPage: 10,
    });
    expect(unlock.newlyUnlocked.map((f) => f.text)).toEqual(['👑 Backbencher']);
    expect(unlock.activeFlair?.id).toBe('backbencher');

    const byHardAi = computeFlairUpdate(['front_bencher'], {
      matchesPlayed: 2,
      currentStreak: 1,
      bestEndlessPage: 0,
      defeatedHardAi: true,
    });
    expect(byHardAi.activeFlair?.text).toBe('👑 Backbencher');

    const subsequent = computeFlairUpdate(unlock.unlockedFlairs, {
      matchesPlayed: 6,
      currentStreak: 3,
      bestEndlessPage: 10,
    });
    expect(subsequent.newlyUnlocked).toHaveLength(0);
    expect(subsequent.activeFlair?.id).toBe('backbencher');
  });
});

describe('Class Margin Stamps allowlist', () => {
  it('exposes the 5 fixed preset pencil stamps including Bank off the rubber!', () => {
    expect(MARGIN_STAMP_OPTIONS.map((o) => o.text)).toEqual([
      'Watch the eraser!',
      'Bank off the rubber!',
      'Rigged spine!',
      'Pure luck',
      'Too fast',
    ]);
  });

  it('validates allowed stamp IDs and rejects arbitrary text', () => {
    expect(isValidMarginStampId('eraser')).toBe(true);
    expect(isValidMarginStampId('bank')).toBe(true);
    expect(getMarginStampText('bank')).toBe('Bank off the rubber!');
    expect(getMarginStampText('spine')).toBe('Rigged spine!');
    expect(isValidMarginStampId('custom_spam')).toBe(false);
    expect(isValidMarginStampId(123)).toBe(false);
  });
});
