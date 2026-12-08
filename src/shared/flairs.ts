import type { FlairDefinition, FlairId } from './types';

export const FLAIR_DEFINITIONS: Record<FlairId, FlairDefinition> = {
  front_bencher: {
    id: 'front_bencher',
    text: '📖 Front Bencher',
    label: 'Front Bencher',
    description: 'Complete 1 match',
    priority: 1,
    backgroundColor: '#ede2cb',
    textColor: 'dark',
  },
  streak_3: {
    id: 'streak_3',
    text: '🔥 3-Day Attendance',
    label: '3-Day Attendance',
    description: 'Maintain a 3-day UTC play streak',
    priority: 2,
    backgroundColor: '#f6c88f',
    textColor: 'dark',
  },
  class_topper: {
    id: 'class_topper',
    text: '📐 Class Topper',
    label: 'Class Topper',
    description: 'Reach Page 5+ in Endless Exam or defeat Mid AI',
    priority: 3,
    backgroundColor: '#cce2cb',
    textColor: 'dark',
  },
  backbencher: {
    id: 'backbencher',
    text: '👑 Backbencher',
    label: 'Backbencher',
    description: 'Reach Page 10+ in Endless Exam or defeat Hard AI',
    priority: 4,
    backgroundColor: '#f4d35e',
    textColor: 'dark',
  },
};

export const ORDERED_FLAIRS: FlairDefinition[] = Object.values(FLAIR_DEFINITIONS).sort(
  (a, b) => a.priority - b.priority,
);

export interface FlairEligibilityStats {
  matchesPlayed: number;
  currentStreak: number;
  bestEndlessPage: number;
  defeatedMidAi?: boolean;
  defeatedHardAi?: boolean;
}

export function getEligibleFlairIds(stats: FlairEligibilityStats): FlairId[] {
  const earned: FlairId[] = [];
  if (stats.matchesPlayed >= 1) earned.push('front_bencher');
  if (stats.currentStreak >= 3) earned.push('streak_3');
  if (stats.bestEndlessPage >= 5 || Boolean(stats.defeatedMidAi)) earned.push('class_topper');
  if (stats.bestEndlessPage >= 10 || Boolean(stats.defeatedHardAi)) earned.push('backbencher');
  return earned;
}

export function getHighestPriorityFlair(ids: FlairId[]): FlairDefinition | null {
  let best: FlairDefinition | null = null;
  for (const id of ids) {
    const def = FLAIR_DEFINITIONS[id];
    if (def && (!best || def.priority > best.priority)) {
      best = def;
    }
  }
  return best;
}

export function normalizeFlairIds(rawIds: string[]): FlairId[] {
  const result: FlairId[] = [];
  for (const raw of rawIds) {
    if (raw in FLAIR_DEFINITIONS) {
      result.push(raw as FlairId);
    }
  }
  return result;
}

export function computeFlairUpdate(
  existingUnlocked: FlairId[],
  stats: FlairEligibilityStats,
): {
  unlockedFlairs: FlairId[];
  newlyUnlocked: FlairDefinition[];
  activeFlair: FlairDefinition | null;
} {
  const existingSet = new Set<FlairId>(normalizeFlairIds(existingUnlocked));
  const eligible = getEligibleFlairIds(stats);
  const newlyUnlocked: FlairDefinition[] = [];

  for (const id of eligible) {
    if (!existingSet.has(id)) {
      existingSet.add(id);
      newlyUnlocked.push(FLAIR_DEFINITIONS[id]);
    }
  }

  const unlockedFlairs = ORDERED_FLAIRS.map((f) => f.id).filter((id) => existingSet.has(id));
  const activeFlair = getHighestPriorityFlair(unlockedFlairs);
  return { unlockedFlairs, newlyUnlocked, activeFlair };
}
