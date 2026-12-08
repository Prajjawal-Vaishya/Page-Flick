import type {
  AiDifficulty,
  CutterCatalogItem,
  CutterId,
  GameMode,
  PocketMoneyBreakdown,
} from './types';

export const STARTER_POCKET_MONEY = 50;
export const ENDLESS_REVIVE_COST = 40;
export const COINS_PER_POINT = 3;
export const COINS_PER_ENDLESS_PAGE = 8;
export const COINS_PER_FLAIR_UNLOCK = 30;
export const PASS_PLAY_MATCH_COINS = 5;

export const DUEL_VICTORY_COINS: Record<AiDifficulty, number> = {
  easy: 15,
  mid: 25,
  hard: 40,
};

export const CUTTER_CATALOG: readonly CutterCatalogItem[] = [
  {
    id: 'classic',
    name: 'Classic Red Plastic',
    cost: 0,
    description: 'Standard crimson plastic body with angled steel blade.',
    bodyMain: '#d9483b',
    bodyLight: '#ef6e62',
    bodyDark: '#9e2b21',
    inkColor: '#b9382c',
  },
  {
    id: 'brass',
    name: 'Brass Geometry Wedge',
    cost: 60,
    description: 'Heavy metallic gold-brass body with warm amber motion trail.',
    bodyMain: '#d4a017',
    bodyLight: '#f3cf59',
    bodyDark: '#8f6708',
    inkColor: '#9e6b10',
    trailColor: 'rgba(245, 184, 46, 0.55)',
  },
  {
    id: 'neon-cyan',
    name: '90s Translucent Acrylic',
    cost: 120,
    description: 'Semi-transparent cyan housing revealing the inner pencil slot.',
    bodyMain: 'rgba(6, 182, 212, 0.72)',
    bodyLight: 'rgba(103, 232, 249, 0.82)',
    bodyDark: 'rgba(8, 145, 178, 0.84)',
    inkColor: '#0e7490',
    trailColor: 'rgba(34, 211, 238, 0.45)',
  },
  {
    id: 'gold-crown',
    name: 'Backbencher Gold Edition',
    cost: 220,
    description: 'Bright gold championship finish stamped with a crimson crest.',
    bodyMain: '#facc15',
    bodyLight: '#fef08a',
    bodyDark: '#ca8a04',
    inkColor: '#b45309',
    trailColor: 'rgba(250, 204, 21, 0.55)',
  },
] as const;

const CUTTER_MAP: Record<CutterId, CutterCatalogItem> = {
  classic: CUTTER_CATALOG[0],
  brass: CUTTER_CATALOG[1],
  'neon-cyan': CUTTER_CATALOG[2],
  'gold-crown': CUTTER_CATALOG[3],
};

export function isValidCutterId(value: unknown): value is CutterId {
  return typeof value === 'string' && value in CUTTER_MAP;
}

export function getCutterById(id: CutterId | string | null | undefined): CutterCatalogItem {
  if (id && isValidCutterId(id)) {
    return CUTTER_MAP[id];
  }
  return CUTTER_MAP.classic;
}

export function normalizeCutterList(raw: unknown): CutterId[] {
  const result = new Set<CutterId>(['classic']);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isValidCutterId(item)) {
        result.add(item);
      }
    }
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (isValidCutterId(item)) {
            result.add(item);
          }
        }
      }
    } catch {
      // ignore malformed JSON
    }
  }
  return CUTTER_CATALOG.map((c) => c.id).filter((id) => result.has(id));
}

export interface NormalizedEconomyStats {
  pocketMoney: number;
  pocketMoneyHydratedNow: boolean;
  unlockedCutters: CutterId[];
  equippedCutterId: CutterId;
}

/**
 * Hydrates existing or new player economy records cleanly:
 * Grants the 50 🪙 starter balance whenever pocketMoney is undefined/missing
 * so prior r/page_flick_dev accounts never start broke or break.
 */
export function normalizePlayerStats(raw: {
  pocketMoney?: unknown;
  unlockedCutters?: unknown;
  equippedCutterId?: unknown;
}): NormalizedEconomyStats {
  const missingPocketMoney =
    raw.pocketMoney === undefined ||
    raw.pocketMoney === null ||
    raw.pocketMoney === '' ||
    !Number.isFinite(Number(raw.pocketMoney));

  const pocketMoney = missingPocketMoney
    ? STARTER_POCKET_MONEY
    : Math.max(0, Math.floor(Number(raw.pocketMoney)));

  const unlockedCutters = normalizeCutterList(raw.unlockedCutters);
  const candidateCutter = isValidCutterId(raw.equippedCutterId) ? raw.equippedCutterId : 'classic';
  const equippedCutterId = unlockedCutters.includes(candidateCutter) ? candidateCutter : 'classic';

  return {
    pocketMoney,
    pocketMoneyHydratedNow: missingPocketMoney,
    unlockedCutters,
    equippedCutterId,
  };
}

export function computePocketMoneyReward(params: {
  mode: GameMode;
  score: number;
  opponentScore?: number;
  difficulty?: AiDifficulty;
  pagesCleared?: number;
  newlyUnlockedFlairsCount?: number;
}): PocketMoneyBreakdown {
  const {
    mode,
    score,
    opponentScore = 0,
    difficulty = 'mid',
    pagesCleared = 0,
    newlyUnlockedFlairsCount = 0,
  } = params;

  const pointsCoins =
    mode === 'duel' || mode === 'endless' ? Math.max(0, Math.floor(score)) * COINS_PER_POINT : 0;

  const victoryCoins =
    mode === 'duel' && score > opponentScore ? DUEL_VICTORY_COINS[difficulty] : 0;

  const endlessPagesCoins =
    mode === 'endless' ? Math.max(0, Math.floor(pagesCleared)) * COINS_PER_ENDLESS_PAGE : 0;

  const flairCoins = Math.max(0, Math.floor(newlyUnlockedFlairsCount)) * COINS_PER_FLAIR_UNLOCK;
  const participationCoins = mode === 'passplay' ? PASS_PLAY_MATCH_COINS : 0;

  return {
    total: pointsCoins + victoryCoins + endlessPagesCoins + flairCoins + participationCoins,
    pointsCoins,
    victoryCoins,
    endlessPagesCoins,
    flairCoins,
    participationCoins,
  };
}
