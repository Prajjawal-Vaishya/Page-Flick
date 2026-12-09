import { useEffect, useState } from 'react';
import type { HudSnapshot } from '../engine/GameController';
import { AvatarBadge } from './AvatarBadge';

interface HudBarProps {
  hud: HudSnapshot;
  pocketMoney: number;
  onToggleSound: () => void;
  onOpenLeaderboard: () => void;
  onOpenShop: () => void;
  onReturnHome: () => void;
}

const TOTAL_DUEL_PAGES = 10;

export function HudBar({
  hud,
  pocketMoney,
  onToggleSound,
  onOpenLeaderboard,
  onOpenShop,
  onReturnHome,
}: HudBarProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  const hidden = hud.screen !== 'playing';
  const isEndless = hud.mode === 'endless';
  const isDuel = hud.mode === 'duel';
  const p1Label = hud.mode === 'passplay' ? 'Player 1' : 'You';
  const aiTierLabel = isEndless
    ? '#1 MONITOR'
    : isDuel
      ? hud.aiDifficulty.toUpperCase()
      : 'LOCAL P2';

  useEffect(() => {
    if (hidden && menuOpen) {
      setMenuOpen(false);
    }
  }, [hidden, menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  return (
    <>
      {menuOpen && (
        <div
          className="hud-menu-backdrop"
          aria-hidden="true"
          onClick={() => setMenuOpen(false)}
        />
      )}

      <header className={`hud-bar ${hidden ? 'is-hidden' : ''}`} aria-label="Game status">
        <div className="hud-left-rail">
          <div className="hud-card hud-player-card">
            <div className={`player-pill is-p1 ${hud.activePlayer === 0 ? 'active-turn' : ''}`}>
              <div className="player-head">
                <AvatarBadge snoovatarUrl={hud.p1Snoovatar} username={p1Label} size={24} />
                <span className="cutter-dot" style={{ background: hud.p1Color.main }} />
              </div>
              <div className="player-meta">
                <span className="player-name">{p1Label}</span>
                <span className="player-turn-tag">
                  {isEndless
                    ? hud.bullseyeStreak >= 2
                      ? `🔥 ${hud.bullseyeStreak}x Core`
                      : 'Endless'
                    : hud.activePlayer === 0
                      ? 'Your Turn'
                      : ''}
                </span>
              </div>
              <span className="player-score">{hud.p1Score}</span>
            </div>

            <span className="hud-wallet-chip" title="Pocket Money balance">
              🪙 {pocketMoney}
            </span>
          </div>

          <div className="hud-card hud-page-progress">
            <div className="page-badge">
              {isEndless ? `Page ${hud.pageNumber}` : `Page ${Math.min(hud.pageNumber, 10)} / 10`}
            </div>
            {isEndless ? (
              <span className="tier-pill">{hud.tierLabel}</span>
            ) : (
              <div
                className="page-dot-matrix"
                title={`Page ${Math.min(hud.pageNumber, 10)} of 10 • Breeze misses: ${hud.consecutiveMisses}/4`}
              >
                {Array.from({ length: TOTAL_DUEL_PAGES }, (_, idx) => {
                  const outcome = hud.pageOutcomes[idx];
                  const isCurrent = idx === hud.pageNumber - 1;
                  const stateClass = outcome
                    ? `dot-${outcome}`
                    : isCurrent
                      ? 'dot-current'
                      : 'dot-pending';
                  return <span key={idx} className={`matrix-dot ${stateClass}`} />;
                })}
              </div>
            )}
          </div>
        </div>

        <div className="hud-right-rail">
          <div className="hud-card hud-opp-card">
            <div
              className={`player-pill is-p2 ${!isEndless && hud.activePlayer === 1 ? 'active-turn' : ''}`}
            >
              <span className="player-score">
                {isEndless ? (hud.p2Score > 0 ? hud.p2Score : '—') : hud.p2Score}
              </span>
              <div className="player-meta">
                <span className="player-name opp-wrap-name">{hud.p2Name}</span>
                <div className="opp-sub-row">
                  <span className={`hud-tier-badge tier-${isDuel ? hud.aiDifficulty : 'neutral'}`}>
                    {aiTierLabel}
                  </span>
                  {!isEndless && hud.activePlayer === 1 && (
                    <span className="player-turn-tag">
                      {isDuel ? 'Aiming' : 'Shooting'}
                    </span>
                  )}
                </div>
              </div>
              <div className="player-head">
                <span className="cutter-dot" style={{ background: hud.p2Color.main }} />
                <AvatarBadge snoovatarUrl={hud.p2Snoovatar} username={hud.p2Name} size={24} />
              </div>
            </div>
          </div>

          <div className="hud-menu-anchor">
            <button
              type="button"
              className={`hud-card hud-hamburger-btn ${menuOpen ? 'is-open' : ''}`}
              aria-label="Open game menu"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              onClick={() => setMenuOpen((prev) => !prev)}
            >
              <svg className="hamburger-icon" viewBox="0 0 24 24" aria-hidden="true">
                <line x1="4" y1="6.5" x2="20" y2="6.5" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17.5" x2="20" y2="17.5" />
              </svg>
              <span className="hamburger-label">Menu</span>
              {hud.muted && <span className="hamburger-mute-dot" title="Audio muted" />}
            </button>

            {menuOpen && (
              <div className="hud-popover-menu" role="menu" aria-label="Game menu">
                <button
                  type="button"
                  role="menuitem"
                  className="hud-popover-item is-shop"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenShop();
                  }}
                >
                  <span className="popover-item-left">
                    <span aria-hidden="true">✏️</span>
                    <span>Cutter Shop</span>
                  </span>
                  <span className="popover-badge is-coin">🪙 {pocketMoney}</span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="hud-popover-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenLeaderboard();
                  }}
                >
                  <span className="popover-item-left">
                    <span aria-hidden="true">🏆</span>
                    <span>Today&apos;s Class Roll</span>
                  </span>
                </button>

                <button
                  type="button"
                  role="menuitem"
                  className="hud-popover-item"
                  onClick={onToggleSound}
                >
                  <span className="popover-item-left">
                    <span aria-hidden="true">{hud.muted ? '🔇' : '🔊'}</span>
                    <span>Audio</span>
                  </span>
                  <span className={`popover-badge ${hud.muted ? 'is-muted' : 'is-on'}`}>
                    {hud.muted ? 'MUTED' : 'ON'}
                  </span>
                </button>

                <div className="hud-popover-divider" role="separator" />

                <button
                  type="button"
                  role="menuitem"
                  className="hud-popover-item is-danger"
                  onClick={() => {
                    setMenuOpen(false);
                    onReturnHome();
                  }}
                >
                  <span className="popover-item-left">
                    <span aria-hidden="true">📖</span>
                    <span>Main Menu</span>
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
    </>
  );
}
