import { useMemo, useState } from 'react';
import { AI_DIFFICULTIES } from '../../shared/constants';
import {
  buildChallengeLine,
  buildShareableScorecard,
  computeDuelRank,
  computeEndlessRank,
  computeOfficialGrade,
} from '../../shared/scorecard';
import type {
  FlairAwardResult,
  GameMode,
  MarginStampId,
  OfficialDailyGradeRecord,
  PlayerProfile,
  PocketMoneyBreakdown,
  SubmitCommentResponse,
  TextbookData,
} from '../../shared/types';
import type { MatchSummary } from '../engine/GameController';
import { AvatarBadge } from './AvatarBadge';
import { MarginStampTray } from './MarginStampTray';

interface EndResultModalProps {
  summary: MatchSummary | null;
  textbook: TextbookData;
  profile: PlayerProfile;
  flairAward: FlairAwardResult | null;
  coinsEarned: PocketMoneyBreakdown | null;
  officialGrade: OfficialDailyGradeRecord | null;
  officialGradeLockedNow: boolean;
  subredditName: string | null;
  isRedditConnected: boolean;
  endlessStampedText: string | null;
  stampSubmitting: boolean;
  onSelectEndlessStamp: (pageIndex: number, stampId: MarginStampId) => void;
  onPostComment: (text: string) => Promise<SubmitCommentResponse>;
  onCopyFallback: (text: string) => Promise<void>;
  onRematch: () => void;
  onSwitchMode: (mode: GameMode) => void;
  onOpenLeaderboard: () => void;
  onOpenShop: () => void;
}

export function EndResultModal({
  summary,
  textbook,
  profile,
  flairAward,
  coinsEarned,
  officialGrade,
  officialGradeLockedNow,
  subredditName,
  isRedditConnected,
  endlessStampedText,
  stampSubmitting,
  onSelectEndlessStamp,
  onPostComment,
  onCopyFallback,
  onRematch,
  onSwitchMode,
  onOpenLeaderboard,
  onOpenShop,
}: EndResultModalProps) {
  const [includeChallenge, setIncludeChallenge] = useState(true);
  const [commentState, setCommentState] = useState<'idle' | 'posting' | 'posted' | 'fallback'>('idle');
  const [commentFeedback, setCommentFeedback] = useState<string | null>(null);

  const computed = useMemo(() => {
    if (!summary) return null;

    const isEndless = summary.mode === 'endless';
    const isDuel = summary.mode === 'duel';
    const aiCfg = AI_DIFFICULTIES[summary.aiDifficulty];

    const rank = isEndless
      ? computeEndlessRank(summary.endlessPagesCleared)
      : computeDuelRank(summary.p1Score);

    const runGrade = isDuel
      ? computeOfficialGrade(summary.p1Score, summary.p2Score, summary.aiDifficulty)
      : undefined;

    const challengeLine = buildChallengeLine({
      mode: summary.mode,
      score: summary.p1Score,
      pagesCleared: summary.endlessPagesCleared,
      highlight: summary.highlight,
      subjectName: textbook.subject.name,
    });

    const commentText = buildShareableScorecard({
      textbook,
      mode: summary.mode,
      p1Name: summary.p1Name,
      p2Name: summary.p2Name,
      p1Score: summary.p1Score,
      p2Score: summary.p2Score,
      rank,
      officialGrade: officialGrade?.grade ?? runGrade,
      aiDifficulty: summary.aiDifficulty,
      pageOutcomes: summary.pageOutcomes,
      endlessPagesCleared: summary.endlessPagesCleared,
      endlessStreakBest: summary.endlessPeakStreak,
      challengeLine: includeChallenge ? challengeLine : 'Who else is playing today?',
    });

    let headline = 'Match Complete!';
    if (isEndless) {
      headline =
        summary.endlessPagesCleared >= 10
          ? 'Topper Exam Run!'
          : summary.endlessPagesCleared >= 5
            ? 'Solid Exam Run!'
            : 'School Bell Rang!';
    } else if (summary.p1Score > summary.p2Score) {
      headline = isDuel
        ? `Beat ${aiCfg.personaName} (${aiCfg.badge})!`
        : 'Player 1 Wins!';
    } else if (summary.p2Score > summary.p1Score) {
      headline = isDuel
        ? `${aiCfg.personaName} (${aiCfg.badge}) Edges Ahead`
        : 'Player 2 Wins!';
    } else {
      headline = isDuel ? `Tied ${aiCfg.personaName}!` : 'Class Tie!';
    }

    return { rank, runGrade, challengeLine, commentText, headline, isEndless, isDuel, aiCfg };
  }, [summary, textbook, includeChallenge, officialGrade]);

  if (!summary || !computed) {
    return <section className="overlay hidden" aria-label="Match Results" />;
  }

  const handleNativePost = async () => {
    if (commentState === 'posting' || commentState === 'posted') return;
    setCommentState('posting');
    setCommentFeedback(null);
    const res = await onPostComment(computed.commentText);
    if (res.ok) {
      setCommentState('posted');
      setCommentFeedback('Posted straight to the Reddit thread!');
    } else {
      setCommentState('fallback');
      setCommentFeedback(res.error ?? 'Could not post comment directly');
    }
  };

  const displayGrade = officialGrade?.grade ?? computed.runGrade;
  const subDisplay = subredditName ? `r/${subredditName}` : 'r/YourSubreddit';
  const coinBreakdownParts: string[] = [];
  if (coinsEarned) {
    if (coinsEarned.pointsCoins > 0) coinBreakdownParts.push(`Score +${coinsEarned.pointsCoins}`);
    if (coinsEarned.victoryCoins > 0) coinBreakdownParts.push(`Victory +${coinsEarned.victoryCoins}`);
    if (coinsEarned.endlessPagesCoins > 0) {
      coinBreakdownParts.push(`Pages +${coinsEarned.endlessPagesCoins}`);
    }
    if (coinsEarned.flairCoins > 0) coinBreakdownParts.push(`Flair +${coinsEarned.flairCoins}`);
    if (coinsEarned.participationCoins > 0) {
      coinBreakdownParts.push(`Match +${coinsEarned.participationCoins}`);
    }
  }

  return (
    <section className="overlay" aria-label="Match Results">
      <div className="notebook-card end-card">
        <div className="result-header">
          <div className="result-badges-row">
            <div className="rank-stamp">{computed.rank}</div>
            {computed.isDuel && displayGrade && (
              <div className="grade-stamp-pill">
                Official Grade: <strong>{displayGrade}</strong>
                {officialGradeLockedNow ? ' • Locked!' : officialGrade ? ' • Today' : ''}
              </div>
            )}
          </div>
          <h2 className="result-headline">{computed.headline}</h2>
          <p className="result-sub">
            {textbook.dailyTwist.title} • {textbook.subject.name} • {textbook.dateInfo.shortDate}
          </p>
        </div>

        {/* Pocket Money Earned Strip */}
        {coinsEarned ? (
          <div className="coins-earned-strip">
            <div className="coins-earned-top">
              <span className="coins-earned-main">
                +{coinsEarned.total} 🪙 Pocket Money
              </span>
              <span className="coins-earned-sub">
                Balance: <strong>{profile.pocketMoney} 🪙</strong>
              </span>
            </div>
            {coinBreakdownParts.length > 0 && (
              <div className="coins-earned-breakdown">
                {coinBreakdownParts.join(' • ')}
              </div>
            )}
          </div>
        ) : (
          <div className="coins-earned-strip">
            <div className="coins-earned-top">
              <span className="coins-earned-main">🪙 Tallying Pocket Money...</span>
              <span className="coins-earned-sub">
                Balance: <strong>{profile.pocketMoney} 🪙</strong>
              </span>
            </div>
          </div>
        )}

        {/* Auto-Awarded Subreddit Flair Celebration */}
        {flairAward && flairAward.newlyUnlocked.length > 0 && (
          <div className="flair-unlock-banner">
            <span className="flair-unlock-title">
              🎉 Subreddit Flair Unlocked:{' '}
              {flairAward.newlyUnlocked.map((f) => f.text).join(' • ')}
            </span>
            <span className="flair-unlock-sub">
              {flairAward.appliedToSubreddit
                ? `Auto-applied to ${profile.displayName} in this subreddit!`
                : 'Saved to your Class Locker'}
            </span>
          </div>
        )}

        {computed.isEndless ? (
          <div className="endless-summary-grid">
            <div className="endless-stat-box">
              <span className="endless-stat-label">Pages Cleared</span>
              <strong className="endless-stat-val">{summary.endlessPagesCleared}</strong>
            </div>
            <div className="endless-stat-box">
              <span className="endless-stat-label">Total Score</span>
              <strong className="endless-stat-val">{summary.p1Score}</strong>
            </div>
            <div className="endless-stat-box">
              <span className="endless-stat-label">Direct Hits</span>
              <strong className="endless-stat-val">{summary.p1Stats.direct}</strong>
            </div>
          </div>
        ) : (
          <div className="scoreboard-grid">
            <div className="score-col">
              <div className="score-col-user">
                <AvatarBadge snoovatarUrl={summary.p1Snoovatar} username={summary.p1Name} size={24} />
                <span className="score-col-name">{summary.p1Name}</span>
              </div>
              <span className="score-col-val">{summary.p1Score}</span>
              <span className="score-col-detail">
                {summary.p1Stats.direct} direct • {summary.p1Stats.edge} edge
              </span>
            </div>

            <span className="vs-badge">VS</span>

            <div className="score-col">
              <div className="score-col-user">
                <AvatarBadge snoovatarUrl={summary.p2Snoovatar} username={summary.p2Name} size={24} />
                <span className="score-col-name">
                  {computed.isDuel ? `${summary.p2Name} (${computed.aiCfg.badge})` : summary.p2Name}
                </span>
              </div>
              <span className="score-col-val">{summary.p2Score}</span>
              <span className="score-col-detail">
                {summary.p2Stats.direct} direct • {summary.p2Stats.edge} edge
              </span>
            </div>
          </div>
        )}

        {!computed.isEndless && (
          <div className="page-strip-box">
            <div className="section-label" style={{ marginBottom: 4 }}>
              <span>10-Page Scorecard</span>
              <span className="end-streak-label">
                {profile.currentStreak > 0 ? `🔥 ${profile.currentStreak}-day streak` : ''}
              </span>
            </div>
            <div className="page-strip">
              {Array.from({ length: 10 }, (_, idx) => {
                const outcome = summary.pageOutcomes[idx] || 'breeze';
                return (
                  <div key={idx} className={`page-cell cell-${outcome}`}>
                    {idx + 1}
                  </div>
                );
              })}
            </div>
            <div className="strip-legend">
              <span className="legend-item">
                <span className="legend-swatch cell-direct" /> Direct
              </span>
              <span className="legend-item">
                <span className="legend-swatch cell-edge" /> Edge (+1)
              </span>
              <span className="legend-item">
                <span className="legend-swatch cell-opp" />{' '}
                {computed.isDuel ? computed.aiCfg.personaName : 'Player 2'}
              </span>
              <span className="legend-item">
                <span className="legend-swatch cell-breeze" /> Breeze
              </span>
            </div>
          </div>
        )}

        {computed.isEndless && summary.endlessFailedPageIndex !== null && (
          <MarginStampTray
            pageNumber={summary.endlessFailedPageIndex + 1}
            stampedText={endlessStampedText}
            submitting={stampSubmitting}
            inlineMode
            onSelectStamp={(stampId) =>
              onSelectEndlessStamp(summary.endlessFailedPageIndex!, stampId)
            }
          />
        )}

        <div className="comment-preview-box">
          <div className="comment-preview-head">
            <span>Thread Scorecard Preview</span>
            <label className="challenge-toggle">
              <input
                type="checkbox"
                checked={includeChallenge}
                onChange={(e) => {
                  setIncludeChallenge(e.target.checked);
                  if (commentState === 'posted') setCommentState('idle');
                }}
              />
              Challenge line
            </label>
          </div>
          <pre className="comment-preview-text">{computed.commentText}</pre>
          {commentFeedback && <div className="comment-feedback">{commentFeedback}</div>}
        </div>

        <div className="btn-stack">
          {commentState === 'fallback' || !isRedditConnected ? (
            <div className="btn-row">
              <button
                className="tactile-btn btn-share"
                type="button"
                onClick={handleNativePost}
                disabled={commentState === 'posting'}
              >
                <span>{isRedditConnected ? 'Retry Reddit Comment' : 'Post to Reddit'}</span>
              </button>
              <button
                className="tactile-btn btn-secondary"
                type="button"
                onClick={() => onCopyFallback(computed.commentText)}
              >
                <span>Copy Scorecard</span>
              </button>
            </div>
          ) : (
            <button
              className={`tactile-btn btn-share ${commentState === 'posted' ? 'is-posted' : ''}`}
              type="button"
              disabled={commentState === 'posting' || commentState === 'posted'}
              onClick={handleNativePost}
            >
              <span>
                {commentState === 'posting'
                  ? 'Posting to Thread...'
                  : commentState === 'posted'
                    ? 'Posted ✓'
                    : 'Post Scorecard to Thread'}
              </span>
            </button>
          )}

          <div className="btn-row">
            <button className="tactile-btn btn-primary" type="button" onClick={onRematch}>
              Play Again
            </button>
            <button
              className="tactile-btn btn-secondary"
              type="button"
              onClick={() =>
                onSwitchMode(summary.mode === 'endless' ? 'duel' : 'endless')
              }
            >
              {summary.mode === 'endless' ? 'Try Daily Duel' : 'Try Endless Exam'}
            </button>
          </div>

          <div className="end-links-row">
            <button
              className="text-link-btn"
              type="button"
              onClick={onOpenShop}
            >
              🛒 Cutter Shop ({profile.pocketMoney} 🪙)
            </button>
            <button
              className="text-link-btn"
              type="button"
              onClick={onOpenLeaderboard}
            >
              🏆 Leaderboard &amp; Flairs →
            </button>
          </div>

          <p className="reengage-note">
            Join <strong>{subDisplay}</strong> for tomorrow&apos;s period
          </p>
        </div>
      </div>
    </section>
  );
}
