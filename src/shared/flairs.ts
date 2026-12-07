import type { FlairDefinition, FlairId } from './types';

export const FLAIR_DEFINITIONS: Record<FlairId, FlairDefinition> = {
  backbencher: {
    id: 'backbencher',
    text: '✏️ Backbencher',
    label: 'Backbencher',
    description: 'Complete your first Page Flick match',
    priority: 1,
    backgroundColor: '#ede2cb',
    textColor: 'dark',
  },
  streak_3: {
    id: 'streak_3',
    text: '🔥 3-Day Streak',
    label: '3-Day Streak',
    description: 'Play Page Flick 3 days in a row',
    priority: 2,
    backgroundColor: '#f6c88f',
    textColor: 'dark',
  },
  school_topper: {
    id: 'school_topper',
    text: '🏆 School Topper',
    label: 'School Topper',
    description: 'Clear Page 10+ in Endless Exam',
    priority: 3,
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
  bestEndlessPagesCleared: number;
}

export function getEligibleFlairIds(stats: FlairEligibilityStats): FlairId[] {
  const earned: FlairId[] = [];
  if (stats.matchesPlayed >= 1) earned.push('backbencher');
  if (stats.currentStreak >= 3) earned.push('streak_3');
  if (stats.bestEndlessPagesCleared >= 10) earned.push('school_topper');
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

export function computeFlairUpdate(
  existingUnlocked: FlairId[],
  stats: FlairEligibilityStats,
): {
  unlockedFlairs: FlairId[];
  newlyUnlocked: FlairDefinition[];
  activeFlair: FlairDefinition | null;
} {
  const existingSet = new Set<FlairId>(existingUnlocked);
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
