import { Hono } from 'hono';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  kvStore: new Map<string, string>(),
  hashStore: new Map<string, Map<string, string>>(),
  zsetStore: new Map<string, Map<string, number>>(),
  activeUsername: 'AliceScholar' as string | undefined,
  activeSnoovatar: 'https://i.redd.it/snoovatar/alice.png' as string | undefined,
  submitCommentMock: vi.fn(async () => ({
    id: 't1_mockcomment',
    permalink: '/r/pageflick/comments/t3_post1/test/t1_mockcomment/',
  })),
  setUserFlairMock: vi.fn(async () => {}),
  expireMock: vi.fn(async () => {}),
}));

vi.mock('@devvit/web/server', () => ({
  context: {
    subredditName: 'pageflick_dev',
    postId: 't3_post1',
    snoovatar: undefined,
  },
  reddit: {
    getCurrentUser: vi.fn(async () => {
      if (!mocks.activeUsername) return undefined;
      const uname = mocks.activeUsername;
      const avatar = mocks.activeSnoovatar;
      return {
        username: uname,
        getSnoovatarUrl: async () => avatar,
      };
    }),
    submitComment: mocks.submitCommentMock,
    setUserFlair: mocks.setUserFlairMock,
    submitCustomPost: vi.fn(async () => ({ id: 't3_new', url: 'https://reddit.com/r/pageflick_dev/t3_new' })),
  },
  redis: {
    get: vi.fn(async (key: string) => mocks.kvStore.get(key)),
    set: vi.fn(async (key: string, val: string) => {
      mocks.kvStore.set(key, val);
      return 'OK';
    }),
    expire: mocks.expireMock,
    hGetAll: vi.fn(async (key: string) => {
      const m = mocks.hashStore.get(key);
      return m ? Object.fromEntries(m.entries()) : {};
    }),
    hSet: vi.fn(async (key: string, fields: Record<string, string>) => {
      let m = mocks.hashStore.get(key);
      if (!m) {
        m = new Map<string, string>();
        mocks.hashStore.set(key, m);
      }
      for (const [k, v] of Object.entries(fields)) {
        m.set(k, v);
      }
      return m.size;
    }),
    hLen: vi.fn(async (key: string) => mocks.hashStore.get(key)?.size ?? 0),
    zScore: vi.fn(async (key: string, member: string) => mocks.zsetStore.get(key)?.get(member)),
    zAdd: vi.fn(async (key: string, ...members: Array<{ member: string; score: number }>) => {
      let z = mocks.zsetStore.get(key);
      if (!z) {
        z = new Map<string, number>();
        mocks.zsetStore.set(key, z);
      }
      for (const item of members) {
        z.set(item.member, item.score);
      }
      return members.length;
    }),
    zRange: vi.fn(async (key: string, start: number, stop: number, opts?: { reverse?: boolean }) => {
      const z = mocks.zsetStore.get(key);
      if (!z) return [];
      const arr = Array.from(z.entries()).map(([member, score]) => ({ member, score }));
      arr.sort((a, b) => (opts?.reverse ? b.score - a.score : a.score - b.score));
      return arr.slice(start, stop + 1);
    }),
  },
}));

import { apiRoutes } from '../src/server/routes/api';

const app = new Hono();
app.route('/api', apiRoutes);

describe('Reddit Connect Server API v0.2.0', () => {
  beforeEach(() => {
    mocks.kvStore.clear();
    mocks.hashStore.clear();
    mocks.zsetStore.clear();
    mocks.submitCommentMock.mockClear();
    mocks.setUserFlairMock.mockClear();
    mocks.expireMock.mockClear();
    mocks.activeUsername = 'AliceScholar';
    mocks.activeSnoovatar = 'https://i.redd.it/snoovatar/alice.png';
  });

  it('loads real Redditor identity, Daily Twist, and null officialGrade on /api/init', async () => {
    const res = await app.request('/api/init');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.currentUser.username).toBe('AliceScholar');
    expect(body.currentUser.displayName).toBe('u/AliceScholar');
    expect(body.currentUser.snoovatarUrl).toBe('https://i.redd.it/snoovatar/alice.png');
    expect(body.dailyTwist?.id).toBeTruthy();
    expect(body.officialGrade).toBeNull();
    expect(body.classMonitor).toBeNull();
  });

  it('locks Official Daily Grade on first attempt (7-day TTL) with zero lockout on replay and awards flipped flairs', async () => {
    const init1 = await (await app.request('/api/init')).json();
    const isoDate = init1.dateInfo.isoDate;

    // First Daily Duel attempt: beats Mid AI (Class Topper) 14-10 -> locks Official Grade & unlocks Front Bencher + Class Topper
    const duelRes1 = await app.request('/api/duel/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isoDate,
        score: 14,
        opponentScore: 10,
        difficulty: 'mid',
        colorIdx: 2,
        shots: [{ pageIndex: 0, startX: 430, vx: 0.4, vy: -12, powerNorm: 0.65, spin: 0.01, x: 430, y: 200, resultType: 'direct' }],
        marks: [{ pageIndex: 0, x: 430, y: 200, hit: true }],
      }),
    });
    expect(duelRes1.status).toBe(200);
    const body1 = await duelRes1.json();
    expect(body1.officialGradeLockedNow).toBe(true);
    expect(body1.officialGrade.grade).toBe('A');
    expect(body1.profile.defeatedMidAi).toBe(true);
    expect(body1.flairAward.newlyUnlocked.map((f: { text: string }) => f.text)).toEqual([
      '📖 Front Bencher',
      '📐 Class Topper',
    ]);
    expect(mocks.kvStore.has(`pf:grade:${isoDate}:alicescholar`)).toBe(true);
    expect(mocks.expireMock).toHaveBeenCalledWith(`pf:grade:${isoDate}:alicescholar`, 7 * 86400);
    expect(mocks.hashStore.get('pf:user:alicescholar:stats')?.get('defeatedMidAi')).toBe('true');

    // Second Daily Duel attempt (Zero Lockout): beats Hard AI (Backbencher) 17-15
    // Official Daily Grade must stay locked to first attempt, while defeatedHardAi & 👑 Backbencher unlock!
    const duelRes2 = await app.request('/api/duel/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isoDate,
        score: 17,
        opponentScore: 15,
        difficulty: 'hard',
        colorIdx: 2,
        shots: [],
        marks: [],
      }),
    });
    expect(duelRes2.status).toBe(200);
    const body2 = await duelRes2.json();
    expect(body2.officialGradeLockedNow).toBe(false);
    expect(body2.officialGrade.score).toBe(14);
    expect(body2.officialGrade.grade).toBe('A');
    expect(body2.profile.defeatedHardAi).toBe(true);
    expect(body2.flairAward.activeFlair.text).toBe('👑 Backbencher');
    expect(mocks.setUserFlairMock).toHaveBeenCalledWith(
      expect.objectContaining({
        subredditName: 'pageflick_dev',
        username: 'AliceScholar',
        text: '👑 Backbencher',
      }),
    );

    const initAfter = await (await app.request('/api/init')).json();
    expect(initAfter.officialGrade.grade).toBe('A');
    expect(initAfter.officialGrade.score).toBe(14);
  });

  it('stamps #1 Endless player as Class Monitor and awards 👑 Backbencher at Page 10+', async () => {
    const init = await (await app.request('/api/init')).json();
    const res = await app.request('/api/endless/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isoDate: init.dateInfo.isoDate,
        score: 21,
        pagesCleared: 11,
        maxPageReached: 12,
        directHits: 9,
        marks: [],
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.classMonitor.username).toBe('AliceScholar');
    expect(body.classMonitor.score).toBe(21);
    expect(body.flairAward.activeFlair.text).toBe('👑 Backbencher');
    expect(mocks.setUserFlairMock).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'AliceScholar',
        text: '👑 Backbencher',
      }),
    );
  });

  it('saves allowed Class Margin Stamps (including Bank off the rubber!) to Redis and rejects unapproved text', async () => {
    const init = await (await app.request('/api/init')).json();
    const badRes = await app.request('/api/margin-stamp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isoDate: init.dateInfo.isoDate, pageIndex: 6, stampId: 'free_text_abuse' }),
    });
    expect(badRes.status).toBe(400);

    const goodRes = await app.request('/api/margin-stamp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isoDate: init.dateInfo.isoDate, pageIndex: 6, stampId: 'bank' }),
    });
    expect(goodRes.status).toBe(200);
    const stampBody = await goodRes.json();
    expect(stampBody.stamp.text).toBe('Bank off the rubber!');
    expect(stampBody.stamp.username).toBe('AliceScholar');

    const nextInit = await (await app.request('/api/init')).json();
    expect(nextInit.marginStampsByPage[6][0].text).toBe('Bank off the rubber!');
    expect(nextInit.marginStampsByPage[6][0].username).toBe('AliceScholar');
  });

  it('submits one-tap native Reddit comment via reddit.submitComment as USER', async () => {
    const res = await app.request('/api/comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: '📖 Page Flick #15 — Science Textbook • Water Stain Period\nBeat the Backbencher (👑 HARD) 16–14 on Water Stain Period — Grade: A+',
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.commentId).toBe('t1_mockcomment');
    expect(mocks.submitCommentMock).toHaveBeenCalledWith({
      id: 't3_post1',
      text: '📖 Page Flick #15 — Science Textbook • Water Stain Period\nBeat the Backbencher (👑 HARD) 16–14 on Water Stain Period — Grade: A+',
      runAs: 'USER',
    });
  });

  it('grants 50 🪙 starter Pocket Money, rewards match coins, unlocks cutters, and supports Endless Extra Chance revive', async () => {
    // 1. Legacy account missing pocketMoney is hydrated with 50 🪙 starter grant
    mocks.hashStore.set(
      'pf:user:alicescholar',
      new Map([
        ['username', 'AliceScholar'],
        ['matchesPlayed', '2'],
      ]),
    );

    const init = await (await app.request('/api/init')).json();
    expect(init.currentUser.pocketMoney).toBe(50);
    expect(init.currentUser.unlockedCutters).toEqual(['classic']);
    expect(init.currentUser.equippedCutterId).toBe('classic');

    // 2. Purchasing 60 🪙 Brass cutter fails at 50 🪙
    const failBuy = await app.request('/api/shop/buy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cutterId: 'brass' }),
    });
    expect(failBuy.status).toBe(400);

    // 3. Winning Mid Duel (+14*3=42 pts, +25 Mid win, +60 2 flairs = +127 🪙) -> 177 🪙 total
    const duelRes = await app.request('/api/duel/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isoDate: init.dateInfo.isoDate,
        score: 14,
        opponentScore: 10,
        difficulty: 'mid',
        colorIdx: 0,
        shots: [],
        marks: [],
      }),
    });
    const duelBody = await duelRes.json();
    expect(duelBody.coinsEarned.total).toBe(42 + 25 + 60);
    expect(duelBody.profile.pocketMoney).toBe(177);

    // 4. Buy & equip Brass Geometry Wedge (-60 🪙 -> 117 🪙)
    const buyBrass = await app.request('/api/shop/buy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cutterId: 'brass' }),
    });
    expect(buyBrass.status).toBe(200);
    const brassBody = await buyBrass.json();
    expect(brassBody.profile.pocketMoney).toBe(117);
    expect(brassBody.profile.unlockedCutters).toContain('brass');
    expect(brassBody.profile.equippedCutterId).toBe('brass');

    // 5. Switch back to classic without charge
    const equipClassic = await app.request('/api/shop/equip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cutterId: 'classic' }),
    });
    expect(equipClassic.status).toBe(200);
    expect((await equipClassic.json()).profile.equippedCutterId).toBe('classic');

    // 6. Use Endless Extra Chance (-40 🪙 -> 77 🪙)
    const reviveRes = await app.request('/api/endless/revive', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isoDate: init.dateInfo.isoDate }),
    });
    expect(reviveRes.status).toBe(200);
    const reviveBody = await reviveRes.json();
    expect(reviveBody.cost).toBe(40);
    expect(reviveBody.profile.pocketMoney).toBe(77);
  });
});
