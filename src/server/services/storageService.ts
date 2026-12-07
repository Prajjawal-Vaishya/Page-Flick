import { redis } from '@devvit/web/server';
import { computeFlairUpdate } from '../../shared/flairs';
import type {
  ClassMonitorInfo,
  DuelGhostRun,
  EndlessLeaderboardEntry,
  FlairAwardResult,
  FlairId,
  MarginStamp,
  PencilMark,
  PlayerProfile,
} from '../../shared/types';

const TTL_DAILY_SECONDS = 14 * 86400;
const MAX_GHOSTS_PER_DAY = 30;
const MAX_MARKS_PER_PAGE = 40;
const MAX_STAMPS_PER_PAGE = 12;

function userKey(username: string): string {
  return `pf:user:${username.toLowerCase()}`;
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
    unlockedFlairs: [],
    activeFlairId: null,
  };
}

export async function getOrCreateUserProfile(
  username: string,
  snoovatarUrl: string | null,
): Promise<PlayerProfile> {
  const key = userKey(username);
  const raw = await redis.hGetAll(key);
  const unlockedFlairs = parseJsonSafe<FlairId[]>(raw.unlockedFlairs, []);

  if (snoovatarUrl !== null && raw.snoovatarUrl !== snoovatarUrl) {
    await redis.hSet(key, {
      username,
      snoovatarUrl,
    });
  } else if (!raw.username) {
    await redis.hSet(key, {
      username,
      snoovatarUrl: snoovatarUrl ?? '',
    });
  }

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
    unlockedFlairs,
    activeFlairId: (raw.activeFlairId as FlairId) || null,
  };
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
  // Pick a recent real Redditor ghost deterministically per session slice
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? null;
}

async function updateUserProfileAndFlairs(params: {
  isoDate: string;
  username: string;
  snoovatarUrl: string | null;
  duelWinIncrement?: number;
  duelScoreCandidate?: number;
  endlessScoreCandidate?: number;
  endlessPagesCandidate?: number;
}): Promise<{ profile: PlayerProfile; flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'> }> {
  const {
    isoDate,
    username,
    snoovatarUrl,
    duelWinIncrement = 0,
    duelScoreCandidate = 0,
    endlessScoreCandidate = 0,
    endlessPagesCandidate = 0,
  } = params;

  const uKey = userKey(username);
  const raw = await redis.hGetAll(uKey);
  const prevStreak = Number(raw.currentStreak || 0);
  const nextStreak = computeNextStreak(raw.lastPlayedDay || null, prevStreak, isoDate);
  const matchesPlayed = Number(raw.matchesPlayed || 0) + 1;
  const duelWins = Number(raw.duelWins || 0) + duelWinIncrement;
  const bestDuelScore = Math.max(Number(raw.bestDuelScore || 0), duelScoreCandidate);
  const bestEndlessScore = Math.max(Number(raw.bestEndlessScore || 0), endlessScoreCandidate);
  const bestEndlessPage = Math.max(Number(raw.bestEndlessPage || 0), endlessPagesCandidate);
  const prevFlairs = parseJsonSafe<FlairId[]>(raw.unlockedFlairs, []);

  const flairResult = computeFlairUpdate(prevFlairs, {
    matchesPlayed,
    currentStreak: nextStreak,
    bestEndlessPagesCleared: bestEndlessPage,
  });

  const resolvedSnoovatar = snoovatarUrl ?? (raw.snoovatarUrl || null);

  await redis.hSet(uKey, {
    username,
    snoovatarUrl: resolvedSnoovatar ?? '',
    currentStreak: String(nextStreak),
    lastPlayedDay: isoDate,
    matchesPlayed: String(matchesPlayed),
    duelWins: String(duelWins),
    bestDuelScore: String(bestDuelScore),
    bestEndlessScore: String(bestEndlessScore),
    bestEndlessPage: String(bestEndlessPage),
    unlockedFlairs: JSON.stringify(flairResult.unlockedFlairs),
    activeFlairId: flairResult.activeFlair?.id ?? '',
  });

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
      unlockedFlairs: flairResult.unlockedFlairs,
      activeFlairId: flairResult.activeFlair?.id ?? null,
    },
    flairUpdate: {
      newlyUnlocked: flairResult.newlyUnlocked,
      activeFlair: flairResult.activeFlair,
    },
  };
}

export async function saveDuelRunAndUpdateProfile(params: {
  isoDate: string;
  username: string;
  snoovatarUrl: string | null;
  score: number;
  opponentScore: number;
  colorIdx: number;
  shots: DuelGhostRun['shots'];
  marks: Array<{ pageIndex: number; x: number; y: number; hit: boolean }>;
}): Promise<{ profile: PlayerProfile; flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'> }> {
  const { isoDate, username, snoovatarUrl, score, opponentScore, colorIdx, shots, marks } = params;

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

  return updateUserProfileAndFlairs({
    isoDate,
    username,
    snoovatarUrl,
    duelWinIncrement: score > opponentScore ? 1 : 0,
    duelScoreCandidate: score,
  });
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
}): Promise<{ profile: PlayerProfile; flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'> }> {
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
    endlessScoreCandidate: score,
    endlessPagesCandidate: pagesCleared,
  });
}

export async function recordPassPlayMatch(params: {
  isoDate: string;
  username: string;
  snoovatarUrl: string | null;
}): Promise<{ profile: PlayerProfile; flairUpdate: Omit<FlairAwardResult, 'appliedToSubreddit'> }> {
  return updateUserProfileAndFlairs(params);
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
