import { describe, expect, it, vi } from 'vitest';
import { GameApiClient } from '../src/client/services/gameApi';
import { CUTTER_RADIUS, CUTTER_SIZE } from '../src/shared/constants';
import {
  computePocketMoneyReward,
  CUTTER_CATALOG,
  ENDLESS_REVIVE_COST,
  normalizePlayerStats,
  STARTER_POCKET_MONEY,
} from '../src/shared/economy';
import { getUTCDateInfo } from '../src/shared/prng';
import { getDailyTwist } from '../src/shared/textbook';
import type { InitResponse } from '../src/shared/types';

describe('Pocket Money Economy & Cutter Shop', () => {
  it('hydrates legacy or missing player stats with a 50 🪙 starter balance and classic cutter', () => {
    const legacy = normalizePlayerStats({});
    expect(legacy.pocketMoney).toBe(STARTER_POCKET_MONEY);
    expect(legacy.pocketMoneyHydratedNow).toBe(true);
    expect(legacy.unlockedCutters).toEqual(['classic']);
    expect(legacy.equippedCutterId).toBe('classic');

    const existing = normalizePlayerStats({
      pocketMoney: '145',
      unlockedCutters: JSON.stringify(['classic', 'brass']),
      equippedCutterId: 'brass',
    });
    expect(existing.pocketMoney).toBe(145);
    expect(existing.pocketMoneyHydratedNow).toBe(false);
    expect(existing.unlockedCutters).toEqual(['classic', 'brass']);
    expect(existing.equippedCutterId).toBe('brass');

    // Guard against unowned equipped cutter tampering
    const tampered = normalizePlayerStats({
      pocketMoney: '0',
      unlockedCutters: ['classic'],
      equippedCutterId: 'gold-crown',
    });
    expect(tampered.pocketMoney).toBe(0);
    expect(tampered.equippedCutterId).toBe('classic');
  });

  it('computes exact Pocket Money rewards across Duel, Endless, Flairs, and Pass & Play', () => {
    const duelEasyWin = computePocketMoneyReward({
      mode: 'duel',
      score: 10,
      opponentScore: 6,
      difficulty: 'easy',
      newlyUnlockedFlairsCount: 1,
    });
    // 10 * 3 = 30 pts + 15 easy win + 30 flair = 75
    expect(duelEasyWin.total).toBe(75);
    expect(duelEasyWin.victoryCoins).toBe(15);

    const duelHardWin = computePocketMoneyReward({
      mode: 'duel',
      score: 14,
      opponentScore: 12,
      difficulty: 'hard',
      newlyUnlockedFlairsCount: 0,
    });
    // 14 * 3 = 42 pts + 40 hard win = 82
    expect(duelHardWin.total).toBe(82);
    expect(duelHardWin.victoryCoins).toBe(40);

    const endlessRun = computePocketMoneyReward({
      mode: 'endless',
      score: 18,
      pagesCleared: 9,
      newlyUnlockedFlairsCount: 1,
    });
    // 18 * 3 = 54 pts + 9 * 8 = 72 pages + 30 flair = 156
    expect(endlessRun.total).toBe(156);
    expect(endlessRun.endlessPagesCoins).toBe(72);

    const passPlay = computePocketMoneyReward({
      mode: 'passplay',
      score: 12,
      newlyUnlockedFlairsCount: 0,
    });
    expect(passPlay.total).toBe(5);
    expect(passPlay.participationCoins).toBe(5);
  });

  it('defines the 4 fair CUTTER_CATALOG styles sharing CUTTER_RADIUS = 16', () => {
    expect(CUTTER_RADIUS).toBe(16);
    expect(CUTTER_SIZE.hitRadius).toBe(16);
    expect(ENDLESS_REVIVE_COST).toBe(40);
    expect(CUTTER_CATALOG.map((c) => ({ id: c.id, cost: c.cost }))).toEqual([
      { id: 'classic', cost: 0 },
      { id: 'brass', cost: 60 },
      { id: 'neon-cyan', cost: 120 },
      { id: 'gold-crown', cost: 220 },
    ]);
  });

  it('supports logged-out guest reward, shop, and revive persistence plus logged-in routing', async () => {
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    const prevFetch = globalThis.fetch;

    (globalThis as { window: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    };

    try {
      const dateInfo = getUTCDateInfo(new Date('2026-12-09T00:00:00Z'));
      const dailyTwist = getDailyTwist(dateInfo.isoDate);
      const mockGuestInit: InitResponse = {
        ok: true,
        isRedditConnected: true,
        subredditName: 'page_flick_dev',
        postId: 't3_demo',
        dateInfo,
        dailyTwist,
        officialGrade: null,
        currentUser: {
          username: 'Guest',
          displayName: 'Guest',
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
        },
        classMonitor: null,
        ghostOpponent: null,
        endlessLeaderboard: [],
        communityMarksByPage: {},
        marginStampsByPage: {},
        activePlayersToday: 1,
      };

      const fetchSpy = vi.fn(async (url: string) => {
        if (url === '/api/init') {
          return new Response(JSON.stringify(mockGuestInit), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        throw new Error(`Unexpected authenticated API call for guest: ${url}`);
      });
      globalThis.fetch = fetchSpy as unknown as typeof fetch;

      const api = new GameApiClient();
      const init1 = await api.init();
      expect(init1.currentUser.pocketMoney).toBe(50);

      // Submit duel win (+24 pts +25 mid win +60 two flairs = +109 -> balance 159)
      const duelRes = await api.submitDuel({
        isoDate: '2026-12-09',
        score: 8,
        opponentScore: 5,
        difficulty: 'mid',
        colorIdx: 0,
        shots: [],
        marks: [],
      });
      expect(duelRes.ok).toBe(true);
      expect(duelRes.flairAward.newlyUnlocked.length).toBe(2);
      expect(duelRes.coinsEarned?.total).toBe(109);
      expect(duelRes.profile.pocketMoney).toBe(159);

      // Buy brass cutter (cost 60 -> balance 99) locally without hitting server 401
      const buyRes = await api.buyCutter('brass');
      expect(buyRes.ok).toBe(true);
      expect(buyRes.profile?.pocketMoney).toBe(99);
      expect(buyRes.profile?.unlockedCutters).toEqual(['classic', 'brass']);
      expect(buyRes.profile?.equippedCutterId).toBe('brass');

      // Use Endless Extra Chance (-40 -> balance 59)
      const reviveRes = await api.reviveEndless('2026-12-09');
      expect(reviveRes.ok).toBe(true);
      expect(reviveRes.profile?.pocketMoney).toBe(59);
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      // Reload init preserves local guest rewards and cutters
      const init2 = await api.init();
      expect(init2.currentUser.pocketMoney).toBe(59);
      expect(init2.currentUser.unlockedCutters).toEqual(['classic', 'brass']);
      expect(init2.currentUser.equippedCutterId).toBe('brass');

      // Logged-in Redditor delegates shop & revive to server endpoints
      const loggedInInit: InitResponse = {
        ...mockGuestInit,
        currentUser: { ...mockGuestInit.currentUser, username: 'Scholar99', isLoggedIn: true },
      };
      const authFetch = vi.fn(async (url: string) => {
        if (url === '/api/init') {
          return new Response(JSON.stringify(loggedInInit), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({ ok: true, cost: 40, profile: loggedInInit.currentUser }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      });
      globalThis.fetch = authFetch as unknown as typeof fetch;

      await api.init();
      await api.buyCutter('neon-cyan');
      await api.reviveEndless('2026-12-09');
      expect(authFetch.mock.calls.map((c) => c[0])).toEqual([
        '/api/init',
        '/api/shop/buy',
        '/api/endless/revive',
      ]);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window: unknown }).window = prevWindow;
      }
      globalThis.fetch = prevFetch;
    }
  });
});
