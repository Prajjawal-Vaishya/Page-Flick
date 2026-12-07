import { describe, expect, it } from 'vitest';
import { getUTCDateInfo } from '../src/shared/prng';
import { buildChallengeLine, buildShareableScorecard } from '../src/shared/scorecard';
import { generateDailyTextbook } from '../src/shared/textbook';

describe('Scorecard & Challenge Generator', () => {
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

  it('builds spoiler-free Duel scorecard comment with emoji grid and challenge line', () => {
    const textbook = generateDailyTextbook(getUTCDateInfo(new Date('2026-12-07T00:00:00Z')));
    const comment = buildShareableScorecard({
      textbook,
      mode: 'duel',
      p1Name: 'u/Alice',
      p2Name: 'u/Bob',
      p1Score: 14,
      p2Score: 11,
      rank: '🏆 School Topper',
      pageOutcomes: ['direct', 'direct', 'edge', 'direct', 'opp', 'direct', 'direct', 'edge', 'direct', 'direct'],
      challengeLine: "Beat my 14 pts on Page 7's Microscope!",
    });

    expect(comment).toContain('Page Flick #');
    expect(comment).toContain('Duel: u/Alice 14 – 11 u/Bob');
    expect(comment).toContain('🟩 🟩 🟨 🟩 🟦 🟩 🟩 🟨 🟩 🟩');
    expect(comment).toContain("Beat my 14 pts on Page 7's Microscope!");
  });
});
