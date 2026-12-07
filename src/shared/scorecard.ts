import type { GameMode, PageOutcome, TextbookData } from './types';

export interface ShotHighlight {
  pageIndex: number;
  diagramShortName: string;
  resultType: 'direct' | 'edge' | 'miss';
}

export function computeDuelRank(score: number): string {
  if (score >= 14) return '🏆 School Topper';
  if (score >= 10) return '📏 Class Monitor';
  if (score >= 6) return '📖 Front Row';
  return '✏️ Backbencher';
}

export function computeEndlessRank(pagesCleared: number): string {
  if (pagesCleared >= 13) return '🎓 Topper Zone';
  if (pagesCleared >= 10) return '🏆 School Topper';
  if (pagesCleared >= 6) return '📏 Class Monitor';
  if (pagesCleared >= 3) return '📖 Front Row';
  return '✏️ Backbencher';
}

export function buildChallengeLine(params: {
  mode: GameMode;
  score: number;
  pagesCleared?: number;
  highlight?: ShotHighlight | null;
  subjectName: string;
}): string {
  const { mode, score, pagesCleared = 0, highlight, subjectName } = params;

  if (mode === 'endless') {
    if (highlight && pagesCleared > 0) {
      return `Beat my ${score} pts (Page ${pagesCleared} cleared) — tripped on Page ${highlight.pageIndex + 1}'s ${highlight.diagramShortName}!`;
    }
    return `Beat my ${score} pts (${pagesCleared} pages) in today's Endless ${subjectName}!`;
  }

  if (highlight) {
    return `Beat my ${score} pts on Page ${highlight.pageIndex + 1}'s ${highlight.diagramShortName}!`;
  }
  return `Beat my ${score} pts in today's ${subjectName}!`;
}

export function buildShareableScorecard(params: {
  textbook: TextbookData;
  mode: GameMode;
  p1Name: string;
  p2Name: string;
  p1Score: number;
  p2Score: number;
  rank: string;
  pageOutcomes: PageOutcome[];
  endlessPagesCleared?: number;
  endlessStreakBest?: number;
  challengeLine: string;
}): string {
  const {
    textbook,
    mode,
    p1Name,
    p2Name,
    p1Score,
    p2Score,
    rank,
    pageOutcomes,
    endlessPagesCleared = 0,
    challengeLine,
  } = params;

  const edition = textbook.dateInfo.editionNumber;
  const header = `📖 Page Flick #${edition} — ${textbook.subject.name} (${textbook.dateInfo.shortDate})`;

  if (mode === 'endless') {
    const clearedBadges = Array.from({ length: Math.min(10, endlessPagesCleared) }, () => '🟩').join(' ');
    const overflow = endlessPagesCleared > 10 ? ` +${endlessPagesCleared - 10}🔥` : '';
    const line2 = `Endless Exam: ${p1Name} — ${p1Score} pts • ${endlessPagesCleared} pages cleared | ${rank}`;
    const line3 = `📄 ${clearedBadges || '⬜'}${overflow} 🟥`;
    const line4 = `💬 ${challengeLine}`;
    return [header, line2, line3, line4].join('\n');
  }

  const squares = Array.from({ length: 10 }, (_, idx) => {
    const o = pageOutcomes[idx];
    if (o === 'direct') return '🟩';
    if (o === 'edge') return '🟨';
    if (o === 'opp') return '🟦';
    return '⬜';
  }).join(' ');

  const vsLine =
    mode === 'duel'
      ? `Duel: ${p1Name} ${p1Score} – ${p2Score} ${p2Name} | ${rank}`
      : `Pass & Play: ${p1Name} ${p1Score} – ${p2Score} ${p2Name} | ${rank}`;

  return [header, vsLine, `📄 ${squares}`, `💬 ${challengeLine}`].join('\n');
}
