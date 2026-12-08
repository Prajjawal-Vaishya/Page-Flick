import { context, reddit } from '@devvit/web/server';
import { SUBJECTS } from '../../shared/constants';
import { getUTCDateInfo } from '../../shared/prng';
import { getDailyTwist } from '../../shared/textbook';
import type { FlairDefinition } from '../../shared/types';

export interface RedditUserIdentity {
  username: string | null;
  snoovatarUrl: string | null;
  isLoggedIn: boolean;
}

export async function getCurrentRedditIdentity(): Promise<RedditUserIdentity> {
  try {
    const user = await reddit.getCurrentUser();
    if (!user) {
      return { username: null, snoovatarUrl: null, isLoggedIn: false };
    }

    let snoovatarUrl: string | null = context.snoovatar ?? null;
    if (!snoovatarUrl) {
      try {
        snoovatarUrl = (await user.getSnoovatarUrl()) ?? null;
      } catch {
        snoovatarUrl = null;
      }
    }

    return {
      username: user.username,
      snoovatarUrl,
      isLoggedIn: true,
    };
  } catch (err) {
    console.warn('[redditService] getCurrentUser failed:', err);
    return { username: null, snoovatarUrl: null, isLoggedIn: false };
  }
}

export async function submitThreadComment(
  postId: string,
  text: string,
): Promise<{ ok: boolean; commentId?: string; permalink?: string; error?: string }> {
  try {
    const comment = await reddit.submitComment({
      id: postId as `t3_${string}`,
      text,
      runAs: 'USER',
    });
    return {
      ok: true,
      commentId: comment.id,
      permalink: comment.permalink,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to submit comment';
    console.warn('[redditService] submitComment failed:', message);
    return {
      ok: false,
      error: message,
    };
  }
}

export async function applySubredditFlair(
  subredditName: string | undefined,
  username: string,
  flair: FlairDefinition,
): Promise<boolean> {
  if (!subredditName) return false;
  try {
    await reddit.setUserFlair({
      subredditName,
      username,
      text: flair.text,
      backgroundColor: flair.backgroundColor,
      textColor: flair.textColor,
    });
    return true;
  } catch (err) {
    console.warn(`[redditService] setUserFlair failed for u/${username}:`, err);
    return false;
  }
}

export async function createDailyTextbookPost(subredditName: string) {
  const dateInfo = getUTCDateInfo();
  const subject = SUBJECTS[dateInfo.weekday % SUBJECTS.length];
  const twist = getDailyTwist(dateInfo.isoDate);
  const title = `📖 Page Flick #${dateInfo.editionNumber} — ${subject.name} • ${twist.title} (${dateInfo.shortDate})`;

  return reddit.submitCustomPost({
    subredditName,
    title,
    entry: 'default',
    postData: {
      isoDate: dateInfo.isoDate,
      editionNumber: dateInfo.editionNumber,
      subjectName: subject.name,
      twistId: twist.id,
    },
    textFallback: {
      text: `Open today's ${subject.name} (#${dateInfo.editionNumber} • ${twist.title}) in the Reddit app or desktop browser to challenge the Classroom AI Ladder and Endless Exam!`,
    },
  });
}
