import { Hono } from 'hono';
import { context, redis } from '@devvit/web/server';
import { getUTCDateInfo } from '../../shared/prng';
import { createDailyTextbookPost } from '../services/redditService';

export const internalRoutes = new Hono();

internalRoutes.post('/menu/post-daily', async (c) => {
  try {
    const post = await createDailyTextbookPost(context.subredditName);
    return c.json({
      navigateTo: post.url,
    });
  } catch (err) {
    console.error('[internal] menu/post-daily failed:', err);
    return c.json(
      {
        showToast: {
          text: 'Failed to create today’s Page Flick textbook post.',
          appearance: 'neutral',
        },
      },
      500,
    );
  }
});

internalRoutes.post('/scheduler/daily-post', async (c) => {
  try {
    const { isoDate } = getUTCDateInfo();
    const lockKey = `pf:daily_posted:${isoDate}`;
    const alreadyPosted = await redis.get(lockKey);
    if (alreadyPosted) {
      return c.json({ status: 'skipped', reason: 'already posted today' });
    }

    const post = await createDailyTextbookPost(context.subredditName);
    await redis.set(lockKey, post.id);
    await redis.expire(lockKey, 7 * 86400);
    return c.json({ status: 'ok', postId: post.id });
  } catch (err) {
    console.error('[internal] scheduler/daily-post failed:', err);
    return c.json({ status: 'error' }, 500);
  }
});

internalRoutes.post('/triggers/on-install', async (c) => {
  try {
    const { isoDate } = getUTCDateInfo();
    const lockKey = `pf:daily_posted:${isoDate}`;
    const alreadyPosted = await redis.get(lockKey);
    if (!alreadyPosted && context.subredditName) {
      const post = await createDailyTextbookPost(context.subredditName);
      await redis.set(lockKey, post.id);
      await redis.expire(lockKey, 7 * 86400);
    }
    return c.json({ status: 'ok' });
  } catch (err) {
    console.error('[internal] triggers/on-install failed:', err);
    return c.json({ status: 'ok' });
  }
});
