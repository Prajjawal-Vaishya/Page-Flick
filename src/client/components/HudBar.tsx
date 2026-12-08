import { AI_DIFFICULTIES } from '../../shared/constants';
import type { HudSnapshot } from '../engine/GameController';
import { AvatarBadge } from './AvatarBadge';

interface HudBarProps {
  hud: HudSnapshot;
  pocketMoney: number;
  onToggleSound: () => void;
  onOpenLeaderboard: () => void;
  onReturnHome: () => void;
}

export function HudBar({ hud, pocketMoney, onToggleSound, onOpenLeaderboard, onReturnHome }: HudBarProps) {
  const hidden = hud.screen !== 'playing';
  const isEndless = hud.mode === 'endless';
  const aiCfg = AI_DIFFICULTIES[hud.aiDifficulty];

  return (
    <header className={`hud-bar ${hidden ? 'is-hidden' : ''}`} aria-label="Game status">
      <div className={`player-pill ${hud.activePlayer === 0 ? 'active-turn' : ''}`}>
        <AvatarBadge snoovatarUrl={hud.p1Snoovatar} username={hud.p1Name} size={26} />
        <span className="cutter-dot" style={{ background: hud.p1Color.main }} />
        <div className="player-meta">
          <span className="player-name">{hud.p1Name}</span>
          <span className="player-turn-tag">
            {isEndless ? (hud.bullseyeStreak >= 2 ? `🔥 ${hud.bullseyeStreak}x Core` : 'Endless') : hud.activePlayer === 0 ? 'Shooting' : ''}
          </span>
        </div>
        <span className="player-score">{hud.p1Score}</span>
      </div>

      <div className="hud-center">
        <div className="page-badge">
          {isEndless ? `Page ${hud.pageNumber}` : `Page ${Math.min(hud.pageNumber, 10)} / 10`}
        </div>
        {isEndless ? (
          <span className="tier-pill">{hud.tierLabel}</span>
        ) : (
          <div className="breeze-dots" title="Consecutive misses on this page (4 flips page)">
            {[0, 1, 2, 3].map((idx) => (
              <span
                key={idx}
                className={`breeze-dot ${idx < hud.consecutiveMisses ? 'filled' : ''}`}
              />
            ))}
          </div>
        )}
      </div>

      <div className="hud-right-group">
        <div className={`player-pill ${!isEndless && hud.activePlayer === 1 ? 'active-turn' : ''}`}>
          <span className="player-score">{isEndless ? (hud.p2Score > 0 ? hud.p2Score : '—') : hud.p2Score}</span>
          <div className="player-meta" style={{ textAlign: 'right' }}>
            <span className="player-name">{hud.p2Name}</span>
            <span className="player-turn-tag">
              {isEndless
                ? '#1 Monitor'
                : hud.mode === 'duel'
                  ? hud.activePlayer === 1
                    ? 'Aiming...'
                    : aiCfg.badge
                  : hud.activePlayer === 1
                    ? 'Shooting'
                    : ''}
            </span>
          </div>
          <span className="cutter-dot" style={{ background: hud.p2Color.main }} />
          <AvatarBadge snoovatarUrl={hud.p2Snoovatar} username={hud.p2Name} size={26} />
        </div>

        <div className="hud-actions">
          <span className="hud-coin-pill" title="Pocket Money balance">
            🪙 {pocketMoney}
          </span>
          <button
            className="icon-btn"
            type="button"
            title="Class Leaderboard & Flairs"
            aria-label="Leaderboard"
            onClick={onOpenLeaderboard}
          >
            <svg viewBox="0 0 24 24">
              <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
              <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
              <path d="M4 22h16" />
              <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
              <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
              <path d="M18 2H6v7a6 6 0 0 0 12 0V2Z" />
            </svg>
          </button>

          <button
            className="icon-btn"
            type="button"
            title="Toggle Sound"
            aria-label="Toggle Sound"
            onClick={onToggleSound}
          >
            {hud.muted ? (
              <svg viewBox="0 0 24 24">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24">
                <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </svg>
            )}
          </button>

          <button
            className="icon-btn"
            type="button"
            title="Back to Textbook Cover"
            aria-label="Back to Cover"
            onClick={onReturnHome}
          >
            <svg viewBox="0 0 24 24">
              <path d="M3 10.5L12 3l9 7.5" />
              <path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5" />
            </svg>
          </button>
        </div>
      </div>
    </header>
  );
}
