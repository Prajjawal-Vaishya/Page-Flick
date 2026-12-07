import { describe, expect, it } from 'vitest';
import { computeFlairUpdate } from '../src/shared/flairs';
import {
  getMarginStampText,
  isValidMarginStampId,
  MARGIN_STAMP_OPTIONS,
} from '../src/shared/stamps';

describe('Subreddit Flair Milestones', () => {
  it('awards ✏️ Backbencher on first completed match', () => {
    const res = computeFlairUpdate([], {
      matchesPlayed: 1,
      currentStreak: 1,
      bestEndlessPagesCleared: 2,
    });
    expect(res.newlyUnlocked.map((f) => f.text)).toEqual(['✏️ Backbencher']);
    expect(res.activeFlair?.id).toBe('backbencher');
  });

  it('awards 🔥 3-Day Streak when reaching 3 consecutive days', () => {
    const res = computeFlairUpdate(['backbencher'], {
      matchesPlayed: 3,
      currentStreak: 3,
      bestEndlessPagesCleared: 4,
    });
    expect(res.newlyUnlocked.map((f) => f.text)).toEqual(['🔥 3-Day Streak']);
    expect(res.activeFlair?.id).toBe('streak_3');
  });

  it('awards 🏆 School Topper on clearing Page 10+ in Endless without downgrading later', () => {
    const unlock = computeFlairUpdate(['backbencher', 'streak_3'], {
      matchesPlayed: 5,
      currentStreak: 3,
      bestEndlessPagesCleared: 10,
    });
    expect(unlock.newlyUnlocked.map((f) => f.text)).toEqual(['🏆 School Topper']);
    expect(unlock.activeFlair?.id).toBe('school_topper');

    const subsequent = computeFlairUpdate(unlock.unlockedFlairs, {
      matchesPlayed: 6,
      currentStreak: 3,
      bestEndlessPagesCleared: 10,
    });
    expect(subsequent.newlyUnlocked).toHaveLength(0);
    expect(subsequent.activeFlair?.id).toBe('school_topper');
  });
});

describe('Class Margin Stamps allowlist', () => {
  it('exposes exactly the 4 fixed preset pencil stamps', () => {
    expect(MARGIN_STAMP_OPTIONS.map((o) => o.text)).toEqual([
      'Watch the eraser!',
      'Rigged spine!',
      'Pure luck',
      'Too fast',
    ]);
  });

  it('validates allowed stamp IDs and rejects arbitrary text', () => {
    expect(isValidMarginStampId('eraser')).toBe(true);
    expect(getMarginStampText('spine')).toBe('Rigged spine!');
    expect(isValidMarginStampId('custom_spam')).toBe(false);
    expect(isValidMarginStampId(123)).toBe(false);
  });
});
