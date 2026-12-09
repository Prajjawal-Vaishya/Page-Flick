import { ORDERED_FLAIRS } from '../../shared/flairs';
import type {
  ClassMonitorInfo,
  CutterId,
  EndlessLeaderboardEntry,
  PlayerProfile,
} from '../../shared/types';
import { AvatarBadge } from './AvatarBadge';
import { CutterShopGrid } from './CutterShopGrid';

interface LeaderboardModalProps {
  open: boolean;
  classMonitor: ClassMonitorInfo | null;
  entries: EndlessLeaderboardEntry[];
  profile: PlayerProfile;
  shopSubmitting: boolean;
  onBuyCutter: (cutterId: CutterId) => void;
  onEquipCutter: (cutterId: CutterId) => void;
  onClose: () => void;
}

export function LeaderboardModal({
  open,
  classMonitor,
  entries,
  profile,
  shopSubmitting,
  onBuyCutter,
  onEquipCutter,
  onClose,
}: LeaderboardModalProps) {
  if (!open) return null;

  return (
    <section className="overlay" aria-label="Endless Leaderboard and Flairs">
      <div className="notebook-card leaderboard-card">
        <div className="modal-top-bar">
          <div>
            <div className="edition-pill" style={{ marginBottom: 4 }}>
              Endless Exam Standings
            </div>
            <h2 className="result-headline" style={{ fontSize: 22 }}>
              Today&apos;s Class Roll
            </h2>
          </div>
          <div className="shop-header-right">
            <span className="pocket-money-pill" title="Pocket Money balance">
              🪙 {profile.pocketMoney}
            </span>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close leaderboard"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="monitor-highlight-card">
          <span className="monitor-crown">👑 Today&apos;s Class Monitor</span>
          {classMonitor ? (
            <div className="monitor-row">
              <AvatarBadge
                snoovatarUrl={classMonitor.snoovatarUrl}
                username={classMonitor.username}
                size={28}
              />
              <strong>u/{classMonitor.username}</strong>
              <span className="monitor-score">
                {classMonitor.score} pts • Page {classMonitor.maxPage}
              </span>
            </div>
          ) : (
            <div className="monitor-empty">No Endless Exam submissions yet today — claim #1!</div>
          )}
        </div>

        <div className="lb-list">
          {entries.length === 0 ? (
            <div className="lb-empty">Be the first classmate on today&apos;s Endless board.</div>
          ) : (
            entries.slice(0, 10).map((entry) => {
              const isMe =
                profile.username &&
                entry.username.toLowerCase() === profile.username.toLowerCase();
              return (
                <div key={entry.username} className={`lb-row ${isMe ? 'is-me' : ''}`}>
                  <span className="lb-rank">#{entry.rank}</span>
                  <AvatarBadge
                    snoovatarUrl={entry.snoovatarUrl}
                    username={entry.username}
                    size={22}
                  />
                  <span className="lb-name">
                    {entry.username.startsWith('u/') ? entry.username : `u/${entry.username}`}
                  </span>
                  <span className="lb-meta">Pg {entry.maxPage}</span>
                  <strong className="lb-score">{entry.score} pts</strong>
                </div>
              );
            })
          )}
        </div>

        <div className="section-label" style={{ marginTop: 14 }}>
          <span>Subreddit Milestone Flairs</span>
        </div>

        <div className="flair-shelf">
          {ORDERED_FLAIRS.map((flair) => {
            const unlocked = profile.unlockedFlairs.includes(flair.id);
            return (
              <div key={flair.id} className={`flair-item ${unlocked ? 'unlocked' : 'locked'}`}>
                <span
                  className="flair-chip"
                  style={{ background: flair.backgroundColor, color: '#2b2620' }}
                >
                  {flair.text}
                </span>
                <span className="flair-desc">{flair.description}</span>
                <span className="flair-status">{unlocked ? '✓ Earned' : 'Locked'}</span>
              </div>
            );
          })}
        </div>

        <div className="section-label" style={{ marginTop: 14 }}>
          <span>Pencil Cutter Shop</span>
          <span className="pocket-money-pill">🪙 {profile.pocketMoney}</span>
        </div>

        <CutterShopGrid
          profile={profile}
          submitting={shopSubmitting}
          onBuyCutter={onBuyCutter}
          onEquipCutter={onEquipCutter}
        />
      </div>
    </section>
  );
}
