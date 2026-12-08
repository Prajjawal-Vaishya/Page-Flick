import { AI_DIFFICULTIES } from './constants';
import type { AiDifficulty, GameMode, OfficialGrade, PageOutcome, TextbookData } from './types';

export interface ShotHighlight {
  pageIndex: number;
  diagramShortName: string;
  resultType: 'direct' | 'edge' | 'miss';
}

export function computeOfficialGrade(
  score: number,
  opponentScore: number,
  difficulty: AiDifficulty = 'mid',
): OfficialGrade {
  const won = score > opponentScore;
  const tied = score === opponentScore;
  const margin = score - opponentScore;

  if (won) {
    if (score >= 16 || (difficulty === 'hard' && score >= 13) || margin >= 5) return 'A+';
    if (score >= 12 || difficulty === 'mid' || difficulty === 'hard') return 'A';
    if (score >= 8) return 'B';
    return 'C';
  }

  if (tied) {
    if (score >= 14) return 'A';
    if (score >= 9) return 'B';
    return 'C';
  }

  if (score >= 13) return 'B';
  if (score >= 7) return 'C';
  return 'Detention';
}

export function computeDuelRank(score: number): string {
  if (score >= 14) return '👑 Backbencher';
  if (score >= 10) return '📐 Class Topper';
  if (score >= 6) return '📖 Front Bencher';
  return '✏️ Desk Novice';
}

export function computeEndlessRank(pagesCleared: number): string {
  if (pagesCleared >= 13) return '👑 Backbencher Legend';
  if (pagesCleared >= 10) return '👑 Backbencher';
  if (pagesCleared >= 5) return '📐 Class Topper';
  if (pagesCleared >= 3) return '📖 Front Bencher';
  return '✏️ Desk Novice';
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
  officialGrade?: OfficialGrade;
  aiDifficulty?: AiDifficulty;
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
    officialGrade,
    aiDifficulty = 'mid',
    pageOutcomes,
    endlessPagesCleared = 0,
    challengeLine,
  } = params;

  const edition = textbook.dateInfo.editionNumber;
  const twistTitle = textbook.dailyTwist.title;
  const header = `📖 Page Flick #${edition} — ${textbook.subject.name} • ${twistTitle} (${textbook.dateInfo.shortDate})`;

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

  let vsLine: string;
  if (mode === 'duel') {
    const aiCfg = AI_DIFFICULTIES[aiDifficulty];
    const grade = officialGrade ?? computeOfficialGrade(p1Score, p2Score, aiDifficulty);
    if (p1Score > p2Score) {
      vsLine = `Beat the ${aiCfg.personaName} (${aiCfg.badge}) ${p1Score}–${p2Score} on ${twistTitle} — Grade: ${grade}`;
    } else if (p1Score === p2Score) {
      vsLine = `Tied ${aiCfg.personaName} (${aiCfg.badge}) ${p1Score}–${p2Score} on ${twistTitle} — Grade: ${grade}`;
    } else {
      vsLine = `Faced ${aiCfg.personaName} (${aiCfg.badge}) ${p1Score}–${p2Score} on ${twistTitle} — Grade: ${grade}`;
    }
  } else {
    vsLine = `Pass & Play: ${p1Name} ${p1Score} – ${p2Score} ${p2Name} | ${rank}`;
  }

  return [header, vsLine, `📄 ${squares}`, `💬 ${challengeLine}`].join('\n');
}
