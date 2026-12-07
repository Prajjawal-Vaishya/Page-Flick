import { SHARPENER_COLORS } from '../../shared/constants';
import { FLAIR_DEFINITIONS } from '../../shared/flairs';
import type {
  ClassMonitorInfo,
  DuelGhostRun,
  GameMode,
  PlayerProfile,
  TextbookData,
} from '../../shared/types';
import { AvatarBadge } from './AvatarBadge';

interface StartCoverModalProps {
  visible: boolean;
  textbook: TextbookData;
  currentUser: PlayerProfile;
  classMonitor: ClassMonitorInfo | null;
  ghostOpponent: DuelGhostRun | null;
  activePlayersToday: number;
  selectedColorIdx: number;
  onSelectColor: (idx: number) => void;
  onStartMode: (mode: GameMode) => void;
  onOpenLeaderboard: () => void;
}

export function StartCoverModal({
  visible,
  textbook,
  currentUser,
  classMonitor,
  ghostOpponent,
  activePlayersToday,
  selectedColorIdx,
  onSelectColor,
  onStartMode,
  onOpenLeaderboard,
}: StartCoverModalProps) {
  const activeFlair = currentUser.activeFlairId ? FLAIR_DEFINITIONS[currentUser.activeFlairId] : null;
  const oppDisplay = ghostOpponent ? `u/${ghostOpponent.username}` : 'Class Monitor Bot';

  return (
    <section className={`overlay start-overlay ${visible ? '' : 'hidden'}`} aria-label="Start Menu">
      <div className="notebook-card start-card">
        <div className="start-top-row">
          <div className="edition-pill">
            {textbook.dateInfo.shortDate} • #{textbook.dateInfo.editionNumber} • {textbook.subject.name}
          </div>
          <button
            type="button"
            className="mini-pill-btn"
            onClick={onOpenLeaderboard}
            title="View Daily Leaderboard & Flairs"
          >
            🏆 Ranks
          </button>
        </div>

        {/* Mobile-friendly cover stamp mirror (desktop also sees it stamped directly on the closed book canvas!) */}
        <div className="cover-monitor-banner">
          <span className="cover-monitor-tag">TODAY&apos;S CLASS MONITOR</span>
          {classMonitor ? (
            <span className="cover-monitor-holder">
              <AvatarBadge snoovatarUrl={classMonitor.snoovatarUrl} username={classMonitor.username} size={20} />
              <strong>u/{classMonitor.username}</strong>
              <span className="cover-monitor-stat">({classMonitor.score} pts • Pg {classMonitor.maxPage})</span>
            </span>
          ) : (
            <span className="cover-monitor-holder">
              <strong>Vacant</strong> — Clear Endless for #1!
            </span>
          )}
        </div>

        <div className="player-greeting-row">
          <AvatarBadge snoovatarUrl={currentUser.snoovatarUrl} username={currentUser.displayName} size={30} />
          <div className="player-greeting-meta">
            <strong>{currentUser.displayName}</strong>
            <span>
              {activeFlair ? activeFlair.text : 'No subreddit flair yet'} • {activePlayersToday} in class today
            </span>
          </div>
        </div>

        <h1 className="title-heading">Page Flick</h1>
        <p className="title-sub">
          Flick your sharpener onto the textbook diagrams. Inner core = +2, outer edge = +1.
        </p>

        <div className="section-label">
          <span>Sharpener Color</span>
          <span className="opp-hint">
            Duel vs{' '}
            {ghostOpponent && (
              <AvatarBadge snoovatarUrl={ghostOpponent.snoovatarUrl} username={oppDisplay} size={15} />
            )}{' '}
            {oppDisplay}
          </span>
        </div>

        <div className="color-picker-row">
          {SHARPENER_COLORS.map((col, idx) => (
            <button
              key={col.id}
              type="button"
              className={`color-choice ${idx === selectedColorIdx ? 'selected' : ''}`}
              onClick={() => onSelectColor(idx)}
            >
              <span
                className="mini-cutter-preview"
                style={{ background: `linear-gradient(180deg, ${col.light}, ${col.main})` }}
              />
              <span className="color-name">{col.name}</span>
            </button>
          ))}
        </div>

        <div className="btn-stack">
          <button
            className="tactile-btn btn-primary"
            type="button"
            onClick={() => onStartMode('duel')}
          >
            <span>Daily Benchmate Duel</span>
            <span className="btn-subtext">• 10 Pages Async 2P</span>
          </button>

          <div className="btn-row">
            <button
              className="tactile-btn btn-endless"
              type="button"
              onClick={() => onStartMode('endless')}
            >
              <span>Endless Exam</span>
              <span className="btn-subtext">• Sudden Death</span>
            </button>
            <button
              className="tactile-btn btn-secondary"
              type="button"
              onClick={() => onStartMode('passplay')}
            >
              <span>Pass &amp; Play</span>
              <span className="btn-subtext">• Local 2P</span>
            </button>
          </div>
        </div>

        <div className="streak-foot">
          <span>
            Streak: <strong>{currentUser.currentStreak} {currentUser.currentStreak === 1 ? 'day' : 'days'}</strong>
          </span>
          <span>
            Endless Best: <strong>{currentUser.bestEndlessPage > 0 ? `Pg ${currentUser.bestEndlessPage}` : '—'}</strong>
          </span>
        </div>
      </div>
    </section>
  );
}
