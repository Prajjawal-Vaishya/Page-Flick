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
    expire: vi.fn(async () => {}),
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

describe('Reddit Connect Server API', () => {
  beforeEach(() => {
    mocks.kvStore.clear();
    mocks.hashStore.clear();
    mocks.zsetStore.clear();
    mocks.submitCommentMock.mockClear();
    mocks.setUserFlairMock.mockClear();
    mocks.activeUsername = 'AliceScholar';
    mocks.activeSnoovatar = 'https://i.redd.it/snoovatar/alice.png';
  });

  it('loads real Redditor identity & Snoovatar on /api/init', async () => {
    const res = await app.request('/api/init');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.currentUser.username).toBe('AliceScholar');
    expect(body.currentUser.displayName).toBe('u/AliceScholar');
    expect(body.currentUser.snoovatarUrl).toBe('https://i.redd.it/snoovatar/alice.png');
    expect(body.classMonitor).toBeNull();
  });

  it('awards ✏️ Backbencher on first Duel, saves real ghost, and matches next Redditor against them', async () => {
    const init1 = await (await app.request('/api/init')).json();
    const isoDate = init1.dateInfo.isoDate;

    const duelRes = await app.request('/api/duel/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        isoDate,
        score: 14,
        opponentScore: 10,
        colorIdx: 2,
        shots: [{ pageIndex: 0, startX: 430, vx: 0.4, vy: -12, powerNorm: 0.65, spin: 0.01, x: 430, y: 200, resultType: 'direct' }],
        marks: [{ pageIndex: 0, x: 430, y: 200, hit: true }],
      }),
    });
    expect(duelRes.status).toBe(200);
    const duelBody = await duelRes.json();
    expect(duelBody.flairAward.newlyUnlocked.map((f: { text: string }) => f.text)).toContain('✏️ Backbencher');
    expect(mocks.setUserFlairMock).toHaveBeenCalledWith(
      expect.objectContaining({
        subredditName: 'pageflick_dev',
        username: 'AliceScholar',
        text: '✏️ Backbencher',
      }),
    );

    // Second Redditor arrives and sees AliceScholar as real ghost opponent
    mocks.activeUsername = 'BobChallenger';
    mocks.activeSnoovatar = 'https://i.redd.it/snoovatar/bob.png';
    const init2 = await (await app.request('/api/init')).json();
    expect(init2.ghostOpponent?.username).toBe('AliceScholar');
    expect(init2.ghostOpponent?.snoovatarUrl).toBe('https://i.redd.it/snoovatar/alice.png');
  });

  it('stamps #1 Endless player as Class Monitor and awards 🏆 School Topper at Page 10+', async () => {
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
    expect(body.flairAward.activeFlair.text).toBe('🏆 School Topper');
    expect(mocks.setUserFlairMock).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'AliceScholar',
        text: '🏆 School Topper',
      }),
    );
  });

  it('saves allowed Class Margin Stamps to Redis and rejects unapproved text', async () => {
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
      body: JSON.stringify({ isoDate: init.dateInfo.isoDate, pageIndex: 6, stampId: 'eraser' }),
    });
    expect(goodRes.status).toBe(200);
    const stampBody = await goodRes.json();
    expect(stampBody.stamp.text).toBe('Watch the eraser!');
    expect(stampBody.stamp.username).toBe('AliceScholar');

    const nextInit = await (await app.request('/api/init')).json();
    expect(nextInit.marginStampsByPage[6][0].text).toBe('Watch the eraser!');
    expect(nextInit.marginStampsByPage[6][0].username).toBe('AliceScholar');
  });

  it('submits one-tap native Reddit comment via reddit.submitComment as USER', async () => {
    const res = await app.request('/api/comment', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: "📖 Page Flick #1 — Science Textbook\n💬 Beat my 14 pts on Page 7's Microscope!",
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.commentId).toBe('t1_mockcomment');
    expect(mocks.submitCommentMock).toHaveBeenCalledWith({
      id: 't3_post1',
      text: "📖 Page Flick #1 — Science Textbook\n💬 Beat my 14 pts on Page 7's Microscope!",
      runAs: 'USER',
    });
  });
});
