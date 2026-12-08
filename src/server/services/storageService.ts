import { redis } from '@devvit/web/server';
import {
  computePocketMoneyReward,
  ENDLESS_REVIVE_COST,
  getCutterById,
  normalizePlayerStats,
  STARTER_POCKET_MONEY,
} from '../../shared/economy';
import { computeFlairUpdate, normalizeFlairIds } from '../../shared/flairs';
import { computeOfficialGrade } from '../../shared/scorecard';
import { getDailyTwist } from '../../shared/textbook';
import type {
  AiDifficulty,
  ClassMonitorInfo,
  CutterId,
  DuelGhostRun,
  EndlessLeaderboardEntry,
  FlairAwardResult,
  GameMode,
  MarginStamp,
  OfficialDailyGradeRecord,
  PencilMark,
  PlayerProfile,
  PocketMoneyBreakdown,
} from '../../shared/types';

const TTL_DAILY_SECONDS = 14 * 86400;
const TTL_GRADE_SECONDS = 7 * 86400;
const MAX_GHOSTS_PER_DAY = 30;
const MAX_MARKS_PER_PAGE = 40;
const MAX_STAMPS_PER_PAGE = 12;

function userKey(username: string): string {
  return `pf:user:${username.toLowerCase()}`;
}

function userStatsKey(username: string): string {
  return `pf:user:${username.toLowerCase()}:stats`;
}

function gradeKey(isoDate: string, username: string): string {
  return `pf:grade:${isoDate}:${username.toLowerCase()}`;
}

function ghostsKey(isoDate: string): string {
  return `pf:ghosts:${isoDate}`;
}

function endlessLbKey(isoDate: string): string {
  return `pf:endless:lb:${isoDate}`;
}

function endlessMetaKey(isoDate: string): string {
  return `pf:endless:meta:${isoDate}`;
}

function marksKey(isoDate: string, pageIndex: number): string {
  return `pf:marks:${isoDate}:${pageIndex}`;
}

function stampsKey(isoDate: string, pageIndex: number): string {
  return `pf:stamps:${isoDate}:${pageIndex}`;
}

function playersTodayKey(isoDate: string): string {
  return `pf:players:${isoDate}`;
}

function parseJsonSafe<T>(raw: string | undefined | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function parseBoolFlag(val: string | undefined): boolean {
  return val === 'true' || val === '1';
}

function computeNextStreak(prevDay: string | null, prevStreak: number, isoDate: string): number {
  if (prevDay === isoDate) return Math.max(1, prevStreak);
  const todayMs = Date.parse(`${isoDate}T00:00:00Z`);
  const prevMs = prevDay ? Date.parse(`${prevDay}T00:00:00Z`) : 0;
  const diffDays = prevMs ? Math.round((todayMs - prevMs) / 86400000) : 99;
  return diffDays === 1 ? prevStreak + 1 : 1;
}

export function buildGuestProfile(): PlayerProfile {
  return {
    username: null,
    displayName: 'Class Visitor',
    snoovatarUrl: null,
    isLoggedIn: false,
    currentStreak: 0,
    bestDuelScore: 0,
    bestEndlessScore: 0,
    bestEndlessPage: 0,
    matchesPlayed: 0,
    duelWins: 0,
    defeatedMidAi: false,
    defeatedHardAi: false,
    unlockedFlairs: [],
    activeFlairId: null,
    pocketMoney: STARTER_POCKET_MONEY,
    unlockedCutters: ['classic'],
    equippedCutterId: 'classic',
  };
}

function hydrateEconomyFromHashes(
  raw: Record<string, string>,
  statsRaw: Record<string, string>,
) {
  return normalizePlayerStats({
    pocketMoney: statsRaw.pocketMoney ?? raw.pocketMoney,
    unlockedCutters: statsRaw.unlockedCutters ?? raw.unlockedCutters,
    equippedCutterId: statsRaw.equippedCutterId ?? raw.equippedCutterId,
  });
}

function buildProfileFromHashes(
  username: string,
  snoovatarUrl: string | null,
  raw: Record<string, string>,
  statsRaw: Record<string, string>,
  econ: ReturnType<typeof hydrateEconomyFromHashes>,
): PlayerProfile {
  const unlockedFlairs = normalizeFlairIds(parseJsonSafe<string[]>(raw.unlockedFlairs, []));
  const defeatedMidAi = parseBoolFlag(statsRaw.defeatedMidAi ?? raw.defeatedMidAi);
  const defeatedHardAi = parseBoolFlag(statsRaw.defeatedHardAi ?? raw.defeatedHardAi);
  const activeFlairId = normalizeFlairIds(raw.activeFlairId ? [raw.activeFlairId] : [])[0] ?? null;

  return {
    username,
    displayName: `u/${username}`,
    snoovatarUrl: snoovatarUrl ?? (raw.snoovatarUrl || null),
    isLoggedIn: true,
    currentStreak: Number(raw.currentStreak || 0),
    bestDuelScore: Number(raw.bestDuelScore || 0),
    bestEndlessScore: Number(raw.bestEndlessScore || 0),
    bestEndlessPage: Number(raw.bestEndlessPage || 0),
    matchesPlayed: Number(raw.matchesPlayed || 0),
    duelWins: Number(raw.duelWins || 0),
    defeatedMidAi,
    defeatedHardAi,
    unlockedFlairs,
    activeFlairId,
    pocketMoney: econ.pocketMoney,
    unlockedCutters: econ.unlockedCutters,
    equippedCutterId: econ.equippedCutterId,
  };
}

export async function getOfficialDailyGrade(
  isoDate: string,
  username: string | null,
): Promise<OfficialDailyGradeRecord | null> {
  if (!username) return null;
  const raw = await redis.get(gradeKey(isoDate, username));
  return parseJsonSafe<OfficialDailyGradeRecord | null>(raw, null);
}

export async function getOrCreateUserProfile(
  username: string,
  snoovatarUrl: string | null,
): Promise<PlayerProfile> {
  const key = userKey(username);
  const sKey = userStatsKey(username);
  const [raw, statsRaw] = await Promise.all([redis.hGetAll(key), redis.hGetAll(sKey)]);
  const econ = hydrateEconomyFromHashes(raw, statsRaw);

  const updates: Record<string, string> = {};
  if (snoovatarUrl !== null && raw.snoovatarUrl !== snoovatarUrl) {
    updates.username = username;
    updates.snoovatarUrl = snoovatarUrl;
  } else if (!raw.username) {
    updates.username = username;
    updates.snoovatarUrl = snoovatarUrl ?? '';
  }

  if (econ.pocketMoneyHydratedNow) {
    updates.pocketMoney = String(econ.pocketMoney);
    updates.unlockedCutters = JSON.stringify(econ.unlockedCutters);
    updates.equippedCutterId = econ.equippedCutterId;
  }

  if (Object.keys(updates).length > 0) {
    await Promise.all([
      redis.hSet(key, updates),
      redis.hSet(sKey, {
        pocketMoney: String(econ.pocketMoney),
        unlockedCutters: JSON.stringify(econ.unlockedCutters),
        equippedCutterId: econ.equippedCutterId,
      }),
    ]);
  }

  return buildProfileFromHashes(username, snoovatarUrl, raw, statsRaw, econ);
}

export async function markActivePlayerToday(isoDate: string, username: string | null): Promise<number> {
  const key = playersTodayKey(isoDate);
  if (username) {
    await redis.hSet(key, { [username.toLowerCase()]: '1' });
    await redis.expire(key, TTL_DAILY_SECONDS);
  }
  return redis.hLen(key);
}

export async function getActivePlayersToday(isoDate: string): Promise<number> {
  return redis.hLen(playersTodayKey(isoDate));
}

export async function getDailyGhostForUser(
  isoDate: string,
  excludeUsername: string | null,
): Promise<DuelGhostRun | null> {
  const raw = await redis.get(ghostsKey(isoDate));
  const list = parseJsonSafe<DuelGhostRun[]>(raw, []);
  if (list.length === 0) return null;

  const others = excludeUsername
    ? list.filter((g) => g.username.toLowerCase() !== excludeUsername.toLowerCase())
    : list;

  const pool = others.length > 0 ? others : list;
  return pool[0] ?? null;
}

async function updateUserProfileAndFlairs(params: {
  isoDate: string;
  username: string;
  snoovatarUrl: string | null;
  mode: GameMode;
  score?: number;
  opponentScore?: number;
  difficulty?: AiDifficulty;
  pagesCleared?: number;
  duelWinIncrement?: number;
  duelScoreCandidate?: number;
  endlessScoreCandidate?: number;
  endlessPagesCandidate?: number;
  defeatedMidAiNow?: boolean;
  defeatedHardAiNow?: boolean;
}): Promise<{
  profile: PlayerProfile;
  flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'>;
  coinsEarned: PocketMoneyBreakdown;
}> {
  const {
    isoDate,
    username,
    snoovatarUrl,
    mode,
    score = 0,
    opponentScore = 0,
    difficulty = 'mid',
    pagesCleared = 0,
    duelWinIncrement = 0,
    duelScoreCandidate = 0,
    endlessScoreCandidate = 0,
    endlessPagesCandidate = 0,
    defeatedMidAiNow = false,
    defeatedHardAiNow = false,
  } = params;

  const uKey = userKey(username);
  const sKey = userStatsKey(username);
  const [raw, statsRaw] = await Promise.all([redis.hGetAll(uKey), redis.hGetAll(sKey)]);
  const econ = hydrateEconomyFromHashes(raw, statsRaw);

  const prevStreak = Number(raw.currentStreak || 0);
  const nextStreak = computeNextStreak(raw.lastPlayedDay || null, prevStreak, isoDate);
  const matchesPlayed = Number(raw.matchesPlayed || 0) + 1;
  const duelWins = Number(raw.duelWins || 0) + duelWinIncrement;
  const bestDuelScore = Math.max(Number(raw.bestDuelScore || 0), duelScoreCandidate);
  const bestEndlessScore = Math.max(Number(raw.bestEndlessScore || 0), endlessScoreCandidate);
  const bestEndlessPage = Math.max(Number(raw.bestEndlessPage || 0), endlessPagesCandidate);
  const defeatedMidAi = parseBoolFlag(statsRaw.defeatedMidAi ?? raw.defeatedMidAi) || defeatedMidAiNow;
  const defeatedHardAi = parseBoolFlag(statsRaw.defeatedHardAi ?? raw.defeatedHardAi) || defeatedHardAiNow;
  const prevFlairs = normalizeFlairIds(parseJsonSafe<string[]>(raw.unlockedFlairs, []));

  const flairResult = computeFlairUpdate(prevFlairs, {
    matchesPlayed,
    currentStreak: nextStreak,
    bestEndlessPage,
    defeatedMidAi,
    defeatedHardAi,
  });

  const coinsEarned = computePocketMoneyReward({
    mode,
    score,
    opponentScore,
    difficulty,
    pagesCleared,
    newlyUnlockedFlairsCount: flairResult.newlyUnlocked.length,
  });
  const nextPocketMoney = econ.pocketMoney + coinsEarned.total;
  const resolvedSnoovatar = snoovatarUrl ?? (raw.snoovatarUrl || null);

  await Promise.all([
    redis.hSet(uKey, {
      username,
      snoovatarUrl: resolvedSnoovatar ?? '',
      currentStreak: String(nextStreak),
      lastPlayedDay: isoDate,
      matchesPlayed: String(matchesPlayed),
      duelWins: String(duelWins),
      bestDuelScore: String(bestDuelScore),
      bestEndlessScore: String(bestEndlessScore),
      bestEndlessPage: String(bestEndlessPage),
      defeatedMidAi: defeatedMidAi ? 'true' : 'false',
      defeatedHardAi: defeatedHardAi ? 'true' : 'false',
      unlockedFlairs: JSON.stringify(flairResult.unlockedFlairs),
      activeFlairId: flairResult.activeFlair?.id ?? '',
      pocketMoney: String(nextPocketMoney),
      unlockedCutters: JSON.stringify(econ.unlockedCutters),
      equippedCutterId: econ.equippedCutterId,
    }),
    redis.hSet(sKey, {
      defeatedMidAi: defeatedMidAi ? 'true' : 'false',
      defeatedHardAi: defeatedHardAi ? 'true' : 'false',
      matchesPlayed: String(matchesPlayed),
      duelWins: String(duelWins),
      bestDuelScore: String(bestDuelScore),
      bestEndlessScore: String(bestEndlessScore),
      bestEndlessPage: String(bestEndlessPage),
      currentStreak: String(nextStreak),
      pocketMoney: String(nextPocketMoney),
      unlockedCutters: JSON.stringify(econ.unlockedCutters),
      equippedCutterId: econ.equippedCutterId,
    }),
  ]);

  await markActivePlayerToday(isoDate, username);

  return {
    profile: {
      username,
      displayName: `u/${username}`,
      snoovatarUrl: resolvedSnoovatar,
      isLoggedIn: true,
      currentStreak: nextStreak,
      bestDuelScore,
      bestEndlessScore,
      bestEndlessPage,
      matchesPlayed,
      duelWins,
      defeatedMidAi,
      defeatedHardAi,
      unlockedFlairs: flairResult.unlockedFlairs,
      activeFlairId: flairResult.activeFlair?.id ?? null,
      pocketMoney: nextPocketMoney,
      unlockedCutters: econ.unlockedCutters,
      equippedCutterId: econ.equippedCutterId,
    },
    flairUpdate: {
      newlyUnlocked: flairResult.newlyUnlocked,
      activeFlair: flairResult.activeFlair,
    },
    coinsEarned,
  };
}

export async function saveDuelRunAndUpdateProfile(params: {
  isoDate: string;
  username: string;
  snoovatarUrl: string | null;
  score: number;
  opponentScore: number;
  difficulty: AiDifficulty;
  colorIdx: number;
  shots: DuelGhostRun['shots'];
  marks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }>;
}): Promise<{
  profile: PlayerProfile;
  flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'>;
  coinsEarned: PocketMoneyBreakdown;
  officialGrade: OfficialDailyGradeRecord;
  officialGradeLockedNow: boolean;
}> {
  const {
    isoDate,
    username,
    snoovatarUrl,
    score,
    opponentScore,
    difficulty,
    colorIdx,
    shots,
    marks,
  } = params;

  const gKey = ghostsKey(isoDate);
  const existingGhosts = parseJsonSafe<DuelGhostRun[]>(await redis.get(gKey), []);
  const newRun: DuelGhostRun = {
    username,
    snoovatarUrl,
    score,
    colorIdx,
    shots: shots.slice(0, 80),
    createdAt: Date.now(),
  };
  const updatedGhosts = [
    newRun,
    ...existingGhosts.filter((g) => g.username.toLowerCase() !== username.toLowerCase()),
  ].slice(0, MAX_GHOSTS_PER_DAY);
  await redis.set(gKey, JSON.stringify(updatedGhosts));
  await redis.expire(gKey, TTL_DAILY_SECONDS);

  await appendClassroomMarks(isoDate, marks);

  const grKey = gradeKey(isoDate, username);
  const existingGradeRaw = await redis.get(grKey);
  const existingGrade = parseJsonSafe<OfficialDailyGradeRecord | null>(existingGradeRaw, null);

  let officialGrade: OfficialDailyGradeRecord;
  let officialGradeLockedNow = false;

  if (existingGrade) {
    officialGrade = existingGrade;
  } else {
    const twist = getDailyTwist(isoDate);
    officialGrade = {
      grade: computeOfficialGrade(score, opponentScore, difficulty),
      score,
      opponentScore,
      difficulty,
      twistId: twist.id,
      completedAt: Date.now(),
    };
    await redis.set(grKey, JSON.stringify(officialGrade));
    await redis.expire(grKey, TTL_GRADE_SECONDS);
    officialGradeLockedNow = true;
  }

  const wonDuel = score > opponentScore;
  const { profile, flairUpdate, coinsEarned } = await updateUserProfileAndFlairs({
    isoDate,
    username,
    snoovatarUrl,
    mode: 'duel',
    score,
    opponentScore,
    difficulty,
    duelWinIncrement: wonDuel ? 1 : 0,
    duelScoreCandidate: score,
    defeatedMidAiNow: wonDuel && difficulty === 'mid',
    defeatedHardAiNow: wonDuel && difficulty === 'hard',
  });

  return {
    profile,
    flairUpdate,
    coinsEarned,
    officialGrade,
    officialGradeLockedNow,
  };
}

export async function saveEndlessRunAndUpdateProfile(params: {
  isoDate: string;
  username: string;
  snoovatarUrl: string | null;
  score: number;
  pagesCleared: number;
  maxPageReached: number;
  directHits: number;
  marks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }>;
}): Promise<{
  profile: PlayerProfile;
  flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'>;
  coinsEarned: PocketMoneyBreakdown;
}> {
  const { isoDate, username, snoovatarUrl, score, pagesCleared, maxPageReached, directHits, marks } =
    params;

  await appendClassroomMarks(isoDate, marks);

  const lbKey = endlessLbKey(isoDate);
  const metaKey = endlessMetaKey(isoDate);
  const composite = score * 1000 + Math.min(999, maxPageReached);
  const prevComposite = await redis.zScore(lbKey, username);

  if (prevComposite === undefined || composite > prevComposite) {
    await redis.zAdd(lbKey, { member: username, score: composite });
    await redis.expire(lbKey, TTL_DAILY_SECONDS);

    await redis.hSet(metaKey, {
      [username]: JSON.stringify({
        username,
        snoovatarUrl,
        score,
        maxPage: maxPageReached,
        directHits,
      }),
    });
    await redis.expire(metaKey, TTL_DAILY_SECONDS);
  }

  return updateUserProfileAndFlairs({
    isoDate,
    username,
    snoovatarUrl,
    mode: 'endless',
    score,
    pagesCleared,
    endlessScoreCandidate: score,
    endlessPagesCandidate: pagesCleared > 0 ? Math.max(pagesCleared, maxPageReached) : 0,
  });
}

export async function recordPassPlayMatch(params: {
  isoDate: string;
  username: string;
  snoovatarUrl: string | null;
}): Promise<{
  profile: PlayerProfile;
  flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'>;
  coinsEarned: PocketMoneyBreakdown;
}> {
  return updateUserProfileAndFlairs({
    ...params,
    mode: 'passplay',
  });
}

export async function purchaseCutterForUser(params: {
  username: string;
  snoovatarUrl: string | null;
  cutterId: CutterId;
}): Promise<{ ok: boolean; profile?: PlayerProfile; error?: string }> {
  const { username, snoovatarUrl, cutterId } = params;
  const item = getCutterById(cutterId);
  const uKey = userKey(username);
  const sKey = userStatsKey(username);
  const [raw, statsRaw] = await Promise.all([redis.hGetAll(uKey), redis.hGetAll(sKey)]);
  const econ = hydrateEconomyFromHashes(raw, statsRaw);

  const alreadyOwned = econ.unlockedCutters.includes(cutterId);
  if (!alreadyOwned && econ.pocketMoney < item.cost) {
    return {
      ok: false,
      error: `Need ${item.cost} 🪙 for ${item.name} (balance: ${econ.pocketMoney} 🪙)`,
    };
  }

  const nextPocketMoney = alreadyOwned ? econ.pocketMoney : econ.pocketMoney - item.cost;
  const nextCutters = alreadyOwned ? econ.unlockedCutters : [...econ.unlockedCutters, cutterId];
  const nextEcon = normalizePlayerStats({
    pocketMoney: nextPocketMoney,
    unlockedCutters: nextCutters,
    equippedCutterId: cutterId,
  });

  const econFields = {
    username,
    pocketMoney: String(nextEcon.pocketMoney),
    unlockedCutters: JSON.stringify(nextEcon.unlockedCutters),
    equippedCutterId: nextEcon.equippedCutterId,
  };
  await Promise.all([redis.hSet(uKey, econFields), redis.hSet(sKey, econFields)]);

  return {
    ok: true,
    profile: buildProfileFromHashes(username, snoovatarUrl, raw, statsRaw, nextEcon),
  };
}

export async function equipCutterForUser(params: {
  username: string;
  snoovatarUrl: string | null;
  cutterId: CutterId;
}): Promise<{ ok: boolean; profile?: PlayerProfile; error?: string }> {
  const { username, snoovatarUrl, cutterId } = params;
  const uKey = userKey(username);
  const sKey = userStatsKey(username);
  const [raw, statsRaw] = await Promise.all([redis.hGetAll(uKey), redis.hGetAll(sKey)]);
  const econ = hydrateEconomyFromHashes(raw, statsRaw);

  if (!econ.unlockedCutters.includes(cutterId)) {
    return { ok: false, error: 'Unlock this cutter in the shop first' };
  }

  const nextEcon = normalizePlayerStats({
    pocketMoney: econ.pocketMoney,
    unlockedCutters: econ.unlockedCutters,
    equippedCutterId: cutterId,
  });

  await Promise.all([
    redis.hSet(uKey, { equippedCutterId: cutterId }),
    redis.hSet(sKey, { equippedCutterId: cutterId }),
  ]);

  return {
    ok: true,
    profile: buildProfileFromHashes(username, snoovatarUrl, raw, statsRaw, nextEcon),
  };
}

export async function purchaseEndlessReviveForUser(params: {
  username: string;
  snoovatarUrl: string | null;
}): Promise<{ ok: boolean; profile?: PlayerProfile; error?: string }> {
  const { username, snoovatarUrl } = params;
  const uKey = userKey(username);
  const sKey = userStatsKey(username);
  const [raw, statsRaw] = await Promise.all([redis.hGetAll(uKey), redis.hGetAll(sKey)]);
  const econ = hydrateEconomyFromHashes(raw, statsRaw);

  if (econ.pocketMoney < ENDLESS_REVIVE_COST) {
    return {
      ok: false,
      error: `Need ${ENDLESS_REVIVE_COST} 🪙 for Extra Chance (balance: ${econ.pocketMoney} 🪙)`,
    };
  }

  const nextEcon = normalizePlayerStats({
    pocketMoney: econ.pocketMoney - ENDLESS_REVIVE_COST,
    unlockedCutters: econ.unlockedCutters,
    equippedCutterId: econ.equippedCutterId,
  });

  await Promise.all([
    redis.hSet(uKey, { pocketMoney: String(nextEcon.pocketMoney) }),
    redis.hSet(sKey, { pocketMoney: String(nextEcon.pocketMoney) }),
  ]);

  return {
    ok: true,
    profile: buildProfileFromHashes(username, snoovatarUrl, raw, statsRaw, nextEcon),
  };
}

export async function getEndlessLeaderboard(
  isoDate: string,
  limit = 10,
): Promise<{ classMonitor: ClassMonitorInfo | null; entries: EndlessLeaderboardEntry[] }> {
  const lbKey = endlessLbKey(isoDate);
  const metaKey = endlessMetaKey(isoDate);

  const rows = await redis.zRange(lbKey, 0, Math.max(0, limit - 1), {
    by: 'rank',
    reverse: true,
  });

  if (rows.length === 0) {
    return { classMonitor: null, entries: [] };
  }

  const metaMap = await redis.hGetAll(metaKey);
  const entries: EndlessLeaderboardEntry[] = rows.map((row, idx) => {
    const fallbackScore = Math.floor(row.score / 1000);
    const fallbackPage = row.score % 1000;
    const meta = parseJsonSafe<Partial<EndlessLeaderboardEntry>>(metaMap[row.member], {});
    return {
      rank: idx + 1,
      username: row.member,
      snoovatarUrl: meta.snoovatarUrl ?? null,
      score: typeof meta.score === 'number' ? meta.score : fallbackScore,
      maxPage: typeof meta.maxPage === 'number' ? meta.maxPage : fallbackPage,
      directHits: typeof meta.directHits === 'number' ? meta.directHits : 0,
    };
  });

  const top = entries[0];
  const classMonitor: ClassMonitorInfo | null = top
    ? {
        username: top.username,
        snoovatarUrl: top.snoovatarUrl,
        score: top.score,
        maxPage: top.maxPage,
      }
    : null;

  return { classMonitor, entries };
}

export async function appendClassroomMarks(
  isoDate: string,
  marks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }>,
): Promise<void> {
  if (!marks.length) return;
  const grouped = new Map<number, PencilMark[]>();

  for (const m of marks) {
    if (!Number.isInteger(m.pageIndex) || m.pageIndex < 0 || m.pageIndex > 99) continue;
    const list = grouped.get(m.pageIndex) ?? [];
    list.push({
      x: Math.round(m.x * 10) / 10,
      y: Math.round(m.y * 10) / 10,
      hit: Boolean(m.hit),
      r: 2.3,
    });
    grouped.set(m.pageIndex, list);
  }

  await Promise.all(
    Array.from(grouped.entries()).map(async ([pageIndex, incoming]) => {
      const key = marksKey(isoDate, pageIndex);
      const existing = parseJsonSafe<PencilMark[]>(await redis.get(key), []);
      const merged = [...incoming, ...existing].slice(0, MAX_MARKS_PER_PAGE);
      await redis.set(key, JSON.stringify(merged));
      await redis.expire(key, TTL_DAILY_SECONDS);
    }),
  );
}

export async function getPageCommunityData(
  isoDate: string,
  pageIndices: number[],
): Promise<{
  marksByPage: Record<number, PencilMark[]>;
  stampsByPage: Record<number, MarginStamp[]>;
}> {
  const marksByPage: Record<number, PencilMark[]> = {};
  const stampsByPage: Record<number, MarginStamp[]> = {};

  await Promise.all(
    pageIndices.map(async (pageIndex) => {
      const [marksRaw, stampsRaw] = await Promise.all([
        redis.get(marksKey(isoDate, pageIndex)),
        redis.get(stampsKey(isoDate, pageIndex)),
      ]);
      const marks = parseJsonSafe<PencilMark[]>(marksRaw, []);
      const stamps = parseJsonSafe<MarginStamp[]>(stampsRaw, []);
      if (marks.length > 0) marksByPage[pageIndex] = marks;
      if (stamps.length > 0) stampsByPage[pageIndex] = stamps;
    }),
  );

  return { marksByPage, stampsByPage };
}

export async function addMarginStamp(params: {
  isoDate: string;
  pageIndex: number;
  stampId: MarginStamp['stampId'];
  text: string;
  username: string;
}): Promise<MarginStamp> {
  const { isoDate, pageIndex, stampId, text, username } = params;
  const key = stampsKey(isoDate, pageIndex);
  const existing = parseJsonSafe<MarginStamp[]>(await redis.get(key), []);

  const stamp: MarginStamp = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    stampId,
    text,
    username,
    pageIndex,
    side: existing.length % 2 === 0 ? 'left' : 'right',
    createdAt: Date.now(),
  };

  const next = [stamp, ...existing].slice(0, MAX_STAMPS_PER_PAGE);
  await redis.set(key, JSON.stringify(next));
  await redis.expire(key, TTL_DAILY_SECONDS);
  return stamp;
}
