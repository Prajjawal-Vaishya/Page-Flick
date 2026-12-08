import { Hono } from 'hono';
import { context } from '@devvit/web/server';
import { ENDLESS_REVIVE_COST, isValidCutterId } from '../../shared/economy';
import { getUTCDateInfo } from '../../shared/prng';
import { getMarginStampText, isValidMarginStampId } from '../../shared/stamps';
import { getDailyTwist } from '../../shared/textbook';
import type {
  AiDifficulty,
  EndlessReviveResponse,
  InitResponse,
  MarginStampResponse,
  ShopCutterRequest,
  ShopCutterResponse,
  SubmitCommentRequest,
  SubmitCommentResponse,
  SubmitDuelRequest,
  SubmitEndlessRequest,
  SubmitMatchResponse,
} from '../../shared/types';
import {
  applySubredditFlair,
  getCurrentRedditIdentity,
  submitThreadComment,
} from '../services/redditService';
import {
  addMarginStamp,
  buildGuestProfile,
  equipCutterForUser,
  getActivePlayersToday,
  getDailyGhostForUser,
  getEndlessLeaderboard,
  getOfficialDailyGrade,
  getOrCreateUserProfile,
  getPageCommunityData,
  markActivePlayerToday,
  purchaseCutterForUser,
  purchaseEndlessReviveForUser,
  recordPassPlayMatch,
  saveDuelRunAndUpdateProfile,
  saveEndlessRunAndUpdateProfile,
} from '../services/storageService';

export const apiRoutes = new Hono();

apiRoutes.get('/init', async (c) => {
  const dateInfo = getUTCDateInfo();
  const dailyTwist = getDailyTwist(dateInfo.isoDate);
  const identity = await getCurrentRedditIdentity();

  const [profile, officialGrade, activePlayersToday, ghostOpponent, endless, community] =
    await Promise.all([
      identity.isLoggedIn && identity.username
        ? getOrCreateUserProfile(identity.username, identity.snoovatarUrl)
        : Promise.resolve(buildGuestProfile()),
      getOfficialDailyGrade(dateInfo.isoDate, identity.username),
      markActivePlayerToday(dateInfo.isoDate, identity.username),
      getDailyGhostForUser(dateInfo.isoDate, identity.username),
      getEndlessLeaderboard(dateInfo.isoDate, 10),
      getPageCommunityData(
        dateInfo.isoDate,
        Array.from({ length: 15 }, (_, idx) => idx),
      ),
    ]);

  const payload: InitResponse = {
    ok: true,
    isRedditConnected: true,
    subredditName: context.subredditName ?? null,
    postId: context.postId ?? null,
    dateInfo,
    dailyTwist,
    officialGrade,
    currentUser: profile,
    classMonitor: endless.classMonitor,
    ghostOpponent,
    endlessLeaderboard: endless.entries,
    communityMarksByPage: community.marksByPage,
    marginStampsByPage: community.stampsByPage,
    activePlayersToday,
  };

  return c.json(payload);
});

apiRoutes.get('/page-community', async (c) => {
  const isoDate = c.req.query('isoDate') || getUTCDateInfo().isoDate;
  const pageIndex = Number(c.req.query('pageIndex'));
  if (!Number.isInteger(pageIndex) || pageIndex < 0 || pageIndex > 99) {
    return c.json({ ok: false, error: 'Invalid pageIndex' }, 400);
  }
  const community = await getPageCommunityData(isoDate, [pageIndex]);
  return c.json({
    ok: true,
    marks: community.marksByPage[pageIndex] ?? [],
    stamps: community.stampsByPage[pageIndex] ?? [],
  });
});

apiRoutes.get('/leaderboard', async (c) => {
  const dateInfo = getUTCDateInfo();
  const [endless, activePlayersToday] = await Promise.all([
    getEndlessLeaderboard(dateInfo.isoDate, 15),
    getActivePlayersToday(dateInfo.isoDate),
  ]);
  return c.json({
    ok: true,
    classMonitor: endless.classMonitor,
    endlessLeaderboard: endless.entries,
    activePlayersToday,
  });
});

apiRoutes.post('/duel/submit', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json({ ok: false, error: 'Sign in to Reddit to save your run' }, 401);
  }

  const body = await c.req.json<Partial<SubmitDuelRequest>>().catch(() => null);
  if (!body || typeof body.score !== 'number' || !Array.isArray(body.shots)) {
    return c.json({ ok: false, error: 'Invalid duel payload' }, 400);
  }

  const isoDate =
    typeof body.isoDate === 'string' && body.isoDate ? body.isoDate : getUTCDateInfo().isoDate;
  const score = Math.max(0, Math.min(60, Math.floor(body.score)));
  const opponentScore = Math.max(0, Math.min(60, Math.floor(body.opponentScore ?? 0)));
  const colorIdx = Math.max(0, Math.min(3, Math.floor(body.colorIdx ?? 0)));
  const difficulty: AiDifficulty =
    body.difficulty === 'easy' || body.difficulty === 'hard' ? body.difficulty : 'mid';

  const { profile, flairUpdate, coinsEarned, officialGrade, officialGradeLockedNow } =
    await saveDuelRunAndUpdateProfile({
      isoDate,
      username: identity.username,
      snoovatarUrl: identity.snoovatarUrl,
      score,
      opponentScore,
      difficulty,
      colorIdx,
      shots: body.shots,
      marks: Array.isArray(body.marks) ? body.marks : [],
    });

  let appliedToSubreddit = false;
  if (flairUpdate.activeFlair && flairUpdate.newlyUnlocked.length > 0) {
    appliedToSubreddit = await applySubredditFlair(
      context.subredditName,
      identity.username,
      flairUpdate.activeFlair,
    );
  }

  const endless = await getEndlessLeaderboard(isoDate, 10);
  const response: SubmitMatchResponse = {
    ok: true,
    profile,
    flairAward: {
      ...flairUpdate,
      appliedToSubreddit,
    },
    coinsEarned,
    officialGrade,
    officialGradeLockedNow,
    classMonitor: endless.classMonitor,
    endlessLeaderboard: endless.entries,
  };
  return c.json(response);
});

apiRoutes.post('/passplay/submit', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json({ ok: false, error: 'Not signed in' }, 401);
  }

  const body = await c.req.json<{ isoDate?: string }>().catch(() => null);
  const isoDate =
    typeof body?.isoDate === 'string' && body.isoDate ? body.isoDate : getUTCDateInfo().isoDate;

  const { profile, flairUpdate, coinsEarned } = await recordPassPlayMatch({
    isoDate,
    username: identity.username,
    snoovatarUrl: identity.snoovatarUrl,
  });

  let appliedToSubreddit = false;
  if (flairUpdate.activeFlair && flairUpdate.newlyUnlocked.length > 0) {
    appliedToSubreddit = await applySubredditFlair(
      context.subredditName,
      identity.username,
      flairUpdate.activeFlair,
    );
  }

  const endless = await getEndlessLeaderboard(isoDate, 10);
  const response: SubmitMatchResponse = {
    ok: true,
    profile,
    flairAward: {
      ...flairUpdate,
      appliedToSubreddit,
    },
    coinsEarned,
    classMonitor: endless.classMonitor,
    endlessLeaderboard: endless.entries,
  };
  return c.json(response);
});

apiRoutes.post('/endless/submit', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json({ ok: false, error: 'Sign in to Reddit to submit Endless scores' }, 401);
  }

  const body = await c.req.json<Partial<SubmitEndlessRequest>>().catch(() => null);
  if (!body || typeof body.score !== 'number' || typeof body.pagesCleared !== 'number') {
    return c.json({ ok: false, error: 'Invalid endless payload' }, 400);
  }

  const isoDate =
    typeof body.isoDate === 'string' && body.isoDate ? body.isoDate : getUTCDateInfo().isoDate;
  const score = Math.max(0, Math.min(800, Math.floor(body.score)));
  const pagesCleared = Math.max(0, Math.min(200, Math.floor(body.pagesCleared)));
  const maxPageReached = Math.max(1, Math.min(200, Math.floor(body.maxPageReached ?? pagesCleared + 1)));
  const directHits = Math.max(0, Math.min(200, Math.floor(body.directHits ?? 0)));

  const { profile, flairUpdate, coinsEarned } = await saveEndlessRunAndUpdateProfile({
    isoDate,
    username: identity.username,
    snoovatarUrl: identity.snoovatarUrl,
    score,
    pagesCleared,
    maxPageReached,
    directHits,
    marks: Array.isArray(body.marks) ? body.marks : [],
  });

  let appliedToSubreddit = false;
  if (flairUpdate.activeFlair && flairUpdate.newlyUnlocked.length > 0) {
    appliedToSubreddit = await applySubredditFlair(
      context.subredditName,
      identity.username,
      flairUpdate.activeFlair,
    );
  }

  const endless = await getEndlessLeaderboard(isoDate, 10);
  const response: SubmitMatchResponse = {
    ok: true,
    profile,
    flairAward: {
      ...flairUpdate,
      appliedToSubreddit,
    },
    coinsEarned,
    classMonitor: endless.classMonitor,
    endlessLeaderboard: endless.entries,
  };
  return c.json(response);
});

apiRoutes.post('/endless/revive', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json<EndlessReviveResponse>(
      { ok: false, cost: ENDLESS_REVIVE_COST, error: 'Sign in to Reddit to use Extra Chance' },
      401,
    );
  }

  const result = await purchaseEndlessReviveForUser({
    username: identity.username,
    snoovatarUrl: identity.snoovatarUrl,
  });

  if (!result.ok || !result.profile) {
    return c.json<EndlessReviveResponse>(
      { ok: false, cost: ENDLESS_REVIVE_COST, error: result.error ?? 'Unable to revive' },
      400,
    );
  }

  return c.json<EndlessReviveResponse>({
    ok: true,
    cost: ENDLESS_REVIVE_COST,
    profile: result.profile,
  });
});

apiRoutes.post('/shop/buy', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json<ShopCutterResponse>(
      { ok: false, error: 'Sign in to Reddit to unlock custom cutters' },
      401,
    );
  }

  const body = await c.req.json<Partial<ShopCutterRequest>>().catch(() => null);
  if (!body || !isValidCutterId(body.cutterId)) {
    return c.json<ShopCutterResponse>({ ok: false, error: 'Invalid cutterId' }, 400);
  }

  const result = await purchaseCutterForUser({
    username: identity.username,
    snoovatarUrl: identity.snoovatarUrl,
    cutterId: body.cutterId,
  });

  if (!result.ok || !result.profile) {
    return c.json<ShopCutterResponse>({ ok: false, error: result.error }, 400);
  }

  return c.json<ShopCutterResponse>({ ok: true, profile: result.profile });
});

apiRoutes.post('/shop/equip', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json<ShopCutterResponse>(
      { ok: false, error: 'Sign in to Reddit to equip cutters' },
      401,
    );
  }

  const body = await c.req.json<Partial<ShopCutterRequest>>().catch(() => null);
  if (!body || !isValidCutterId(body.cutterId)) {
    return c.json<ShopCutterResponse>({ ok: false, error: 'Invalid cutterId' }, 400);
  }

  const result = await equipCutterForUser({
    username: identity.username,
    snoovatarUrl: identity.snoovatarUrl,
    cutterId: body.cutterId,
  });

  if (!result.ok || !result.profile) {
    return c.json<ShopCutterResponse>({ ok: false, error: result.error }, 400);
  }

  return c.json<ShopCutterResponse>({ ok: true, profile: result.profile });
});

apiRoutes.post('/margin-stamp', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json<MarginStampResponse>(
      { ok: false, error: 'Sign in to leave a classroom margin stamp' },
      401,
    );
  }

  const body = await c.req
    .json<{ isoDate?: string; pageIndex?: number; stampId?: unknown }>()
    .catch(() => null);
  if (!body || !isValidMarginStampId(body.stampId) || typeof body.pageIndex !== 'number') {
    return c.json<MarginStampResponse>({ ok: false, error: 'Invalid margin stamp payload' }, 400);
  }

  const pageIndex = Math.floor(body.pageIndex);
  if (pageIndex < 0 || pageIndex > 99) {
    return c.json<MarginStampResponse>({ ok: false, error: 'Invalid page index' }, 400);
  }

  const isoDate =
    typeof body.isoDate === 'string' && body.isoDate ? body.isoDate : getUTCDateInfo().isoDate;
  const stamp = await addMarginStamp({
    isoDate,
    pageIndex,
    stampId: body.stampId,
    text: getMarginStampText(body.stampId),
    username: identity.username,
  });

  return c.json<MarginStampResponse>({ ok: true, stamp });
});

apiRoutes.post('/comment', async (c) => {
  const identity = await getCurrentRedditIdentity();
  if (!identity.isLoggedIn || !identity.username) {
    return c.json<SubmitCommentResponse>(
      { ok: false, fallbackToCopy: true, error: 'Sign in to Reddit to post directly to the thread' },
      401,
    );
  }

  if (!context.postId) {
    return c.json<SubmitCommentResponse>(
      { ok: false, fallbackToCopy: true, error: 'No Reddit post attached to this session' },
      400,
    );
  }

  const body = await c.req.json<Partial<SubmitCommentRequest>>().catch(() => null);
  const text = typeof body?.text === 'string' ? body.text.trim() : '';
  if (!text || text.length > 800) {
    return c.json<SubmitCommentResponse>(
      { ok: false, error: 'Invalid comment scorecard text' },
      400,
    );
  }

  const result = await submitThreadComment(context.postId, text);
  if (!result.ok) {
    return c.json<SubmitCommentResponse>(
      {
        ok: false,
        fallbackToCopy: true,
        error: result.error ?? 'Could not post comment right now',
      },
      502,
    );
  }

  return c.json<SubmitCommentResponse>({
    ok: true,
    commentId: result.commentId,
    permalink: result.permalink,
  });
});
