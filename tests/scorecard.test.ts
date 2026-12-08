import { describe, expect, it } from 'vitest';
import { getUTCDateInfo } from '../src/shared/prng';
import {
  buildChallengeLine,
  buildShareableScorecard,
  computeOfficialGrade,
} from '../src/shared/scorecard';
import { generateDailyTextbook } from '../src/shared/textbook';

describe('Scorecard, Official Grade & Challenge Generator', () => {
  it('computes Official Daily Grades across A+, A, B, C, and Detention', () => {
    expect(computeOfficialGrade(16, 14, 'hard')).toBe('A+');
    expect(computeOfficialGrade(12, 10, 'mid')).toBe('A');
    expect(computeOfficialGrade(9, 7, 'easy')).toBe('B');
    expect(computeOfficialGrade(6, 5, 'easy')).toBe('C');
    expect(computeOfficialGrade(3, 12, 'mid')).toBe('Detention');
  });

  it('formats the Challenge the Thread line with score, page, and diagram name', () => {
    const line = buildChallengeLine({
      mode: 'duel',
      score: 14,
      highlight: {
        pageIndex: 6,
        diagramShortName: 'Microscope',
        resultType: 'direct',
      },
      subjectName: 'Science Textbook',
    });

    expect(line).toBe("Beat my 14 pts on Page 7's Microscope!");
  });

  it('builds Duel scorecard with Daily Period Twist, Official Grade, and defeated AI persona', () => {
    // 2026-01-01 is Day 0 -> Water Stain Period
    const textbook = generateDailyTextbook(getUTCDateInfo(new Date('2026-01-01T00:00:00Z')));
    const comment = buildShareableScorecard({
      textbook,
      mode: 'duel',
      p1Name: 'u/Alice',
      p2Name: 'Backbencher',
      p1Score: 16,
      p2Score: 14,
      rank: '👑 Backbencher',
      officialGrade: 'A+',
      aiDifficulty: 'hard',
      pageOutcomes: ['direct', 'direct', 'edge', 'direct', 'opp', 'direct', 'direct', 'edge', 'direct', 'direct'],
      challengeLine: "Beat my 16 pts on Page 7's Microscope!",
    });

    expect(comment).toContain('Page Flick #1');
    expect(comment).toContain('Water Stain Period');
    expect(comment).toContain('Beat the Backbencher (👑 HARD) 16–14 on Water Stain Period — Grade: A+');
    expect(comment).toContain('🟩 🟩 🟨 🟩 🟦 🟩 🟩 🟨 🟩 🟩');
    expect(comment).toContain("Beat my 16 pts on Page 7's Microscope!");
  });
});
