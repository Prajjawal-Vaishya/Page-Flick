import {
  computePocketMoneyReward,
  ENDLESS_REVIVE_COST,
  getCutterById,
  normalizePlayerStats,
  STARTER_POCKET_MONEY,
} from '../../shared/economy';
import { computeFlairUpdate, normalizeFlairIds } from '../../shared/flairs';
import { getUTCDateInfo } from '../../shared/prng';
import { computeOfficialGrade } from '../../shared/scorecard';
import { getMarginStampText } from '../../shared/stamps';
import { getDailyTwist } from '../../shared/textbook';
import type {
  AiDifficulty,
  ClassMonitorInfo,
  CutterId,
  EndlessLeaderboardEntry,
  EndlessReviveResponse,
  FlairId,
  InitResponse,
  MarginStamp,
  MarginStampRequest,
  MarginStampResponse,
  OfficialDailyGradeRecord,
  PencilMark,
  PlayerProfile,
  ShopCutterResponse,
  SubmitCommentRequest,
  SubmitCommentResponse,
  SubmitDuelRequest,
  SubmitEndlessRequest,
  SubmitMatchResponse,
} from '../../shared/types';

const LOCAL_PROFILE_KEY = 'pageflick_local_profile_v3';
const LOCAL_STAMPS_KEY = 'pageflick_local_stamps_v2';
const LOCAL_LB_KEY = 'pageflick_local_endless_lb_v2';
const LOCAL_GRADE_PREFIX = 'pageflick_local_grade_v2_';

function safeStorageGet(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeStorageSet(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / sandbox restrictions
  }
}

function loadLocalProfile(): PlayerProfile & { lastPlayedDay?: string } {
  const raw = safeStorageGet(LOCAL_PROFILE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<PlayerProfile & { lastPlayedDay?: string }>;
      const econ = normalizePlayerStats({
        pocketMoney: parsed.pocketMoney,
        unlockedCutters: parsed.unlockedCutters,
        equippedCutterId: parsed.equippedCutterId,
      });
      return {
        username: parsed.username ?? 'LocalScholar',
        displayName: parsed.displayName ?? 'You',
        snoovatarUrl: parsed.snoovatarUrl ?? null,
        isLoggedIn: Boolean(parsed.isLoggedIn),
        currentStreak: parsed.currentStreak ?? 0,
        bestDuelScore: parsed.bestDuelScore ?? 0,
        bestEndlessScore: parsed.bestEndlessScore ?? 0,
        bestEndlessPage: parsed.bestEndlessPage ?? 0,
        matchesPlayed: parsed.matchesPlayed ?? 0,
        duelWins: parsed.duelWins ?? 0,
        defeatedMidAi: Boolean(parsed.defeatedMidAi),
        defeatedHardAi: Boolean(parsed.defeatedHardAi),
        unlockedFlairs: normalizeFlairIds((parsed.unlockedFlairs as string[]) ?? []),
        activeFlairId: parsed.activeFlairId ?? null,
        pocketMoney: econ.pocketMoney,
        unlockedCutters: econ.unlockedCutters,
        equippedCutterId: econ.equippedCutterId,
        lastPlayedDay: parsed.lastPlayedDay,
      };
    } catch {
      // fall through
    }
  }
  return {
    username: 'LocalScholar',
    displayName: 'You',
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

function saveLocalProfile(p: PlayerProfile & { lastPlayedDay?: string }): void {
  safeStorageSet(LOCAL_PROFILE_KEY, JSON.stringify(p));
}

function loadLocalGrade(isoDate: string): OfficialDailyGradeRecord | null {
  const raw = safeStorageGet(`${LOCAL_GRADE_PREFIX}${isoDate}`);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as OfficialDailyGradeRecord;
  } catch {
    return null;
  }
}

function loadLocalStamps(): Record<number, MarginStamp[]> {
  const raw = safeStorageGet(LOCAL_STAMPS_KEY);
  if (!raw) return {};
  try {
    return JSON.parse(raw) as Record<number, MarginStamp[]>;
  } catch {
    return {};
  }
}

function loadLocalEndlessLb(isoDate: string): EndlessLeaderboardEntry[] {
  const raw = safeStorageGet(`${LOCAL_LB_KEY}_${isoDate}`);
  if (!raw) {
    return [
      { rank: 1, username: 'Class_Monitor', snoovatarUrl: null, score: 16, maxPage: 9, directHits: 7 },
    ];
  }
  try {
    return JSON.parse(raw) as EndlessLeaderboardEntry[];
  } catch {
    return [];
  }
}

function computeNextLocalStreak(prevDay: string | undefined, prevStreak: number, isoDate: string): number {
  if (prevDay === isoDate) return Math.max(1, prevStreak);
  const todayMs = Date.parse(`${isoDate}T00:00:00Z`);
  const prevMs = prevDay ? Date.parse(`${prevDay}T00:00:00Z`) : 0;
  const diffDays = prevMs ? Math.round((todayMs - prevMs) / 86400000) : 99;
  return diffDays === 1 ? prevStreak + 1 : 1;
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export class GameApiClient {
  public isRedditConnected = false;
  public isUserLoggedIn = false;

  public async init(): Promise<InitResponse> {
    const remote = await fetchJson<InitResponse>('/api/init');
    if (remote && remote.ok) {
      this.isRedditConnected = remote.isRedditConnected;
      this.isUserLoggedIn = Boolean(remote.currentUser?.isLoggedIn);
      if (!this.isUserLoggedIn) {
        const localGuest = loadLocalProfile();
        saveLocalProfile(localGuest);
        return {
          ...remote,
          currentUser: {
            ...localGuest,
            username: remote.currentUser.username || localGuest.username,
            displayName: remote.currentUser.displayName || localGuest.displayName,
            snoovatarUrl: remote.currentUser.snoovatarUrl ?? localGuest.snoovatarUrl,
            isLoggedIn: false,
          },
          officialGrade: remote.officialGrade ?? loadLocalGrade(remote.dateInfo.isoDate),
        };
      }
      return remote;
    }

    this.isRedditConnected = false;
    this.isUserLoggedIn = false;
    const dateInfo = getUTCDateInfo();
    const dailyTwist = getDailyTwist(dateInfo.isoDate);
    const profile = loadLocalProfile();
    saveLocalProfile(profile);
    const lb = loadLocalEndlessLb(dateInfo.isoDate);
    const top = lb[0] ?? null;

    return {
      ok: true,
      isRedditConnected: false,
      subredditName: null,
      postId: null,
      dateInfo,
      dailyTwist,
      officialGrade: loadLocalGrade(dateInfo.isoDate),
      currentUser: profile,
      classMonitor: top
        ? { username: top.username, snoovatarUrl: top.snoovatarUrl, score: top.score, maxPage: top.maxPage }
        : null,
      ghostOpponent: null,
      endlessLeaderboard: lb,
      communityMarksByPage: {},
      marginStampsByPage: loadLocalStamps(),
      activePlayersToday: 1,
    };
  }

  public async fetchPageCommunity(
    isoDate: string,
    pageIndex: number,
  ): Promise<{ marks: PencilMark[]; stamps: MarginStamp[] }> {
    if (!this.isRedditConnected) {
      return { marks: [], stamps: loadLocalStamps()[pageIndex] ?? [] };
    }
    const res = await fetchJson<{ ok: boolean; marks?: PencilMark[]; stamps?: MarginStamp[] }>(
      `/api/page-community?isoDate=${encodeURIComponent(isoDate)}&pageIndex=${pageIndex}`,
    );
    return {
      marks: res?.marks ?? [],
      stamps: res?.stamps ?? [],
    };
  }

  public async submitDuel(req: SubmitDuelRequest): Promise<SubmitMatchResponse> {
    if (this.isRedditConnected && this.isUserLoggedIn) {
      const remote = await fetchJson<SubmitMatchResponse>('/api/duel/submit', {
        method: 'POST',
        body: JSON.stringify(req),
      });
      if (remote && remote.ok) return remote;
    }

    const difficulty: AiDifficulty = req.difficulty ?? 'mid';
    const profile = loadLocalProfile();
    const nextStreak = computeNextLocalStreak(profile.lastPlayedDay, profile.currentStreak, req.isoDate);
    const matchesPlayed = profile.matchesPlayed + 1;
    const won = req.score > req.opponentScore;
    const duelWins = profile.duelWins + (won ? 1 : 0);
    const bestDuelScore = Math.max(profile.bestDuelScore, req.score);
    const defeatedMidAi = profile.defeatedMidAi || (won && difficulty === 'mid');
    const defeatedHardAi = profile.defeatedHardAi || (won && difficulty === 'hard');

    const existingGrade = loadLocalGrade(req.isoDate);
    let officialGrade: OfficialDailyGradeRecord;
    let officialGradeLockedNow = false;
    if (existingGrade) {
      officialGrade = existingGrade;
    } else {
      officialGrade = {
        grade: computeOfficialGrade(req.score, req.opponentScore, difficulty),
        score: req.score,
        opponentScore: req.opponentScore,
        difficulty,
        twistId: getDailyTwist(req.isoDate).id,
        completedAt: Date.now(),
      };
      safeStorageSet(`${LOCAL_GRADE_PREFIX}${req.isoDate}`, JSON.stringify(officialGrade));
      officialGradeLockedNow = true;
    }

    const flairUpdate = computeFlairUpdate(profile.unlockedFlairs, {
      matchesPlayed,
      currentStreak: nextStreak,
      bestEndlessPage: profile.bestEndlessPage,
      defeatedMidAi,
      defeatedHardAi,
    });

    const coinsEarned = computePocketMoneyReward({
      mode: 'duel',
      score: req.score,
      opponentScore: req.opponentScore,
      difficulty,
      newlyUnlockedFlairsCount: flairUpdate.newlyUnlocked.length,
    });

    const updated = {
      ...profile,
      currentStreak: nextStreak,
      lastPlayedDay: req.isoDate,
      matchesPlayed,
      duelWins,
      bestDuelScore,
      defeatedMidAi,
      defeatedHardAi,
      unlockedFlairs: flairUpdate.unlockedFlairs,
      activeFlairId: flairUpdate.activeFlair?.id ?? null,
      pocketMoney: profile.pocketMoney + coinsEarned.total,
    };
    saveLocalProfile(updated);

    const lb = loadLocalEndlessLb(req.isoDate);
    const top = lb[0] ?? null;
    return {
      ok: true,
      profile: updated,
      flairAward: { ...flairUpdate, appliedToSubreddit: false },
      coinsEarned,
      officialGrade,
      officialGradeLockedNow,
      classMonitor: top
        ? { username: top.username, snoovatarUrl: top.snoovatarUrl, score: top.score, maxPage: top.maxPage }
        : null,
      endlessLeaderboard: lb,
    };
  }

  public async submitEndless(req: SubmitEndlessRequest): Promise<SubmitMatchResponse> {
    if (this.isRedditConnected && this.isUserLoggedIn) {
      const remote = await fetchJson<SubmitMatchResponse>('/api/endless/submit', {
        method: 'POST',
        body: JSON.stringify(req),
      });
      if (remote && remote.ok) return remote;
    }

    const profile = loadLocalProfile();
    const nextStreak = computeNextLocalStreak(profile.lastPlayedDay, profile.currentStreak, req.isoDate);
    const matchesPlayed = profile.matchesPlayed + 1;
    const bestEndlessScore = Math.max(profile.bestEndlessScore, req.score);
    const candidatePage = req.pagesCleared > 0 ? Math.max(req.pagesCleared, req.maxPageReached) : 0;
    const bestEndlessPage = Math.max(profile.bestEndlessPage, candidatePage);

    const flairUpdate = computeFlairUpdate(profile.unlockedFlairs, {
      matchesPlayed,
      currentStreak: nextStreak,
      bestEndlessPage,
      defeatedMidAi: profile.defeatedMidAi,
      defeatedHardAi: profile.defeatedHardAi,
    });

    const coinsEarned = computePocketMoneyReward({
      mode: 'endless',
      score: req.score,
      pagesCleared: req.pagesCleared,
      newlyUnlockedFlairsCount: flairUpdate.newlyUnlocked.length,
    });

    const updated = {
      ...profile,
      currentStreak: nextStreak,
      lastPlayedDay: req.isoDate,
      matchesPlayed,
      bestEndlessScore,
      bestEndlessPage,
      unlockedFlairs: flairUpdate.unlockedFlairs,
      activeFlairId: flairUpdate.activeFlair?.id ?? null,
      pocketMoney: profile.pocketMoney + coinsEarned.total,
    };
    saveLocalProfile(updated);

    const lb = loadLocalEndlessLb(req.isoDate).filter((e) => e.username !== 'You');
    lb.push({
      rank: 1,
      username: 'You',
      snoovatarUrl: null,
      score: bestEndlessScore,
      maxPage: Math.max(1, bestEndlessPage),
      directHits: req.directHits,
    });
    lb.sort((a, b) => b.score * 1000 + b.maxPage - (a.score * 1000 + a.maxPage));
    lb.forEach((e, i) => {
      e.rank = i + 1;
    });
    safeStorageSet(`${LOCAL_LB_KEY}_${req.isoDate}`, JSON.stringify(lb));
    const top = lb[0] ?? null;

    return {
      ok: true,
      profile: updated,
      flairAward: { ...flairUpdate, appliedToSubreddit: false },
      coinsEarned,
      classMonitor: top
        ? { username: top.username, snoovatarUrl: top.snoovatarUrl, score: top.score, maxPage: top.maxPage }
        : null,
      endlessLeaderboard: lb,
    };
  }

  public async submitPassPlay(isoDate: string): Promise<SubmitMatchResponse> {
    if (this.isRedditConnected && this.isUserLoggedIn) {
      const remote = await fetchJson<SubmitMatchResponse>('/api/passplay/submit', {
        method: 'POST',
        body: JSON.stringify({ isoDate }),
      });
      if (remote && remote.ok) return remote;
    }

    const profile = loadLocalProfile();
    const matchesPlayed = profile.matchesPlayed + 1;
    const flairUpdate = computeFlairUpdate(profile.unlockedFlairs as FlairId[], {
      matchesPlayed,
      currentStreak: profile.currentStreak,
      bestEndlessPage: profile.bestEndlessPage,
      defeatedMidAi: profile.defeatedMidAi,
      defeatedHardAi: profile.defeatedHardAi,
    });
    const coinsEarned = computePocketMoneyReward({
      mode: 'passplay',
      score: 0,
      newlyUnlockedFlairsCount: flairUpdate.newlyUnlocked.length,
    });
    const updated = {
      ...profile,
      matchesPlayed,
      unlockedFlairs: flairUpdate.unlockedFlairs,
      activeFlairId: flairUpdate.activeFlair?.id ?? null,
      pocketMoney: profile.pocketMoney + coinsEarned.total,
    };
    saveLocalProfile(updated);
    return {
      ok: true,
      profile: updated,
      flairAward: { ...flairUpdate, appliedToSubreddit: false },
      coinsEarned,
      classMonitor: null,
      endlessLeaderboard: loadLocalEndlessLb(isoDate),
    };
  }

  public async buyCutter(cutterId: CutterId): Promise<ShopCutterResponse> {
    if (this.isRedditConnected && this.isUserLoggedIn) {
      const remote = await fetchJson<ShopCutterResponse>('/api/shop/buy', {
        method: 'POST',
        body: JSON.stringify({ cutterId }),
      });
      if (remote) return remote;
    }

    const profile = loadLocalProfile();
    const item = getCutterById(cutterId);
    const alreadyOwned = profile.unlockedCutters.includes(cutterId);
    if (!alreadyOwned && profile.pocketMoney < item.cost) {
      return {
        ok: false,
        error: `Need ${item.cost} 🪙 for ${item.name}`,
      };
    }

    const updated = {
      ...profile,
      pocketMoney: alreadyOwned ? profile.pocketMoney : profile.pocketMoney - item.cost,
      unlockedCutters: alreadyOwned
        ? profile.unlockedCutters
        : [...profile.unlockedCutters, cutterId],
      equippedCutterId: cutterId,
    };
    saveLocalProfile(updated);
    return { ok: true, profile: updated };
  }

  public async equipCutter(cutterId: CutterId): Promise<ShopCutterResponse> {
    if (this.isRedditConnected && this.isUserLoggedIn) {
      const remote = await fetchJson<ShopCutterResponse>('/api/shop/equip', {
        method: 'POST',
        body: JSON.stringify({ cutterId }),
      });
      if (remote) return remote;
    }

    const profile = loadLocalProfile();
    if (!profile.unlockedCutters.includes(cutterId)) {
      return { ok: false, error: 'Unlock this cutter in the shop first' };
    }
    const updated = { ...profile, equippedCutterId: cutterId };
    saveLocalProfile(updated);
    return { ok: true, profile: updated };
  }

  public async reviveEndless(isoDate: string): Promise<EndlessReviveResponse> {
    if (this.isRedditConnected && this.isUserLoggedIn) {
      const remote = await fetchJson<EndlessReviveResponse>('/api/endless/revive', {
        method: 'POST',
        body: JSON.stringify({ isoDate }),
      });
      if (remote) return remote;
    }

    const profile = loadLocalProfile();
    if (profile.pocketMoney < ENDLESS_REVIVE_COST) {
      return {
        ok: false,
        cost: ENDLESS_REVIVE_COST,
        error: `Need ${ENDLESS_REVIVE_COST} 🪙 for Extra Chance`,
      };
    }
    const updated = {
      ...profile,
      pocketMoney: profile.pocketMoney - ENDLESS_REVIVE_COST,
    };
    saveLocalProfile(updated);
    return { ok: true, cost: ENDLESS_REVIVE_COST, profile: updated };
  }

  public async submitMarginStamp(req: MarginStampRequest): Promise<MarginStampResponse> {
    if (this.isRedditConnected && this.isUserLoggedIn) {
      const remote = await fetchJson<MarginStampResponse>('/api/margin-stamp', {
        method: 'POST',
        body: JSON.stringify(req),
      });
      if (remote) return remote;
    }

    const all = loadLocalStamps();
    const list = all[req.pageIndex] ?? [];
    const stamp: MarginStamp = {
      id: `${Date.now()}`,
      stampId: req.stampId,
      text: getMarginStampText(req.stampId),
      username: 'You',
      pageIndex: req.pageIndex,
      side: list.length % 2 === 0 ? 'left' : 'right',
      createdAt: Date.now(),
    };
    all[req.pageIndex] = [stamp, ...list].slice(0, 12);
    safeStorageSet(LOCAL_STAMPS_KEY, JSON.stringify(all));
    return { ok: true, stamp };
  }

  public async submitComment(req: SubmitCommentRequest): Promise<SubmitCommentResponse> {
    if (!this.isRedditConnected) {
      return {
        ok: false,
        fallbackToCopy: true,
        error: 'Running outside Reddit — copied / ready for thread paste',
      };
    }
    const remote = await fetchJson<SubmitCommentResponse>('/api/comment', {
      method: 'POST',
      body: JSON.stringify(req),
    });
    return (
      remote ?? {
        ok: false,
        fallbackToCopy: true,
        error: 'Network error posting comment',
      }
    );
  }

  public async fetchLeaderboard(): Promise<{
    classMonitor: ClassMonitorInfo | null;
    endlessLeaderboard: EndlessLeaderboardEntry[];
  }> {
    if (this.isRedditConnected) {
      const remote = await fetchJson<{
        ok: boolean;
        classMonitor: ClassMonitorInfo | null;
        endlessLeaderboard: EndlessLeaderboardEntry[];
      }>('/api/leaderboard');
      if (remote && remote.ok) {
        return {
          classMonitor: remote.classMonitor,
          endlessLeaderboard: remote.endlessLeaderboard,
        };
      }
    }
    const dateInfo = getUTCDateInfo();
    const lb = loadLocalEndlessLb(dateInfo.isoDate);
    const top = lb[0] ?? null;
    return {
      classMonitor: top
        ? { username: top.username, snoovatarUrl: top.snoovatarUrl, score: top.score, maxPage: top.maxPage }
        : null,
      endlessLeaderboard: lb,
    };
  }
}

export const gameApi = new GameApiClient();
