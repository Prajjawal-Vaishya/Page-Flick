import {
  AI_DIFFICULTIES,
  AI_DIFFICULTY_ORDER,
} from '../../shared/constants';
import { CUTTER_CATALOG, getCutterById } from '../../shared/economy';
import { FLAIR_DEFINITIONS } from '../../shared/flairs';
import type {
  AiDifficulty,
  ClassMonitorInfo,
  CutterId,
  GameMode,
  OfficialDailyGradeRecord,
  PlayerProfile,
  TextbookData,
} from '../../shared/types';
import { AvatarBadge } from './AvatarBadge';
import { CutterCanvasThumb } from './CutterShopGrid';

const SHORT_CUTTER_NAMES: Record<CutterId, string> = {
  classic: 'Classic',
  brass: 'Brass',
  'neon-cyan': 'Acrylic',
  'gold-crown': 'Gold',
};

interface StartCoverModalProps {
  visible: boolean;
  textbook: TextbookData;
  currentUser: PlayerProfile;
  classMonitor: ClassMonitorInfo | null;
  officialGrade: OfficialDailyGradeRecord | null;
  activePlayersToday: number;
  selectedDifficulty: AiDifficulty;
  shopSubmitting: boolean;
  onSelectDifficulty: (diff: AiDifficulty) => void;
  onBuyCutter: (cutterId: CutterId) => void;
  onEquipCutter: (cutterId: CutterId) => void;
  onStartMode: (mode: GameMode) => void;
  onOpenLeaderboard: () => void;
  onOpenShop: () => void;
}

export function StartCoverModal({
  visible,
  textbook,
  currentUser,
  classMonitor,
  officialGrade,
  activePlayersToday,
  selectedDifficulty,
  shopSubmitting,
  onSelectDifficulty,
  onBuyCutter,
  onEquipCutter,
  onStartMode,
  onOpenLeaderboard,
  onOpenShop,
}: StartCoverModalProps) {
  const activeFlair = currentUser.activeFlairId ? FLAIR_DEFINITIONS[currentUser.activeFlairId] : null;
  const activeAi = AI_DIFFICULTIES[selectedDifficulty];
  const equippedCutter = getCutterById(currentUser.equippedCutterId);

  return (
    <section className={`overlay start-overlay ${visible ? '' : 'hidden'}`} aria-label="Start Menu">
      <div className="notebook-card start-card">
        {/* Unified Top Player Bar: Identity, Official Grade, Streak, Endless Best, Coins & Ranks */}
        <div className="start-player-bar">
          <div className="start-player-id">
            <AvatarBadge
              snoovatarUrl={currentUser.snoovatarUrl}
              username={currentUser.displayName}
              size={28}
            />
            <div className="start-player-meta">
              <div className="start-player-name-row">
                <strong>{currentUser.displayName}</strong>
                {officialGrade && (
                  <span
                    className="start-grade-chip"
                    title={`Official Grade Locked: ${officialGrade.score}–${officialGrade.opponentScore} vs ${AI_DIFFICULTIES[officialGrade.difficulty].personaName}`}
                  >
                    Grade {officialGrade.grade}
                  </span>
                )}
                {activeFlair && <span className="start-flair-chip">{activeFlair.text}</span>}
              </div>
              <span className="start-player-stats">
                🔥 {currentUser.currentStreak}d • Endless:{' '}
                <strong>
                  {currentUser.bestEndlessPage > 0 ? `Pg ${currentUser.bestEndlessPage}` : '—'}
                </strong>{' '}
                • {activePlayersToday} in class
              </span>
            </div>
          </div>

          <div className="start-top-actions">
            <button
              type="button"
              className="mini-pill-btn pocket-btn"
              onClick={onOpenShop}
              title="Open Pocket Money Armory"
            >
              🪙 {currentUser.pocketMoney}
            </button>
            <button
              type="button"
              className="mini-pill-btn"
              onClick={onOpenLeaderboard}
              title="View Daily Leaderboard, Flairs & Shop"
            >
              🏆 Ranks
            </button>
          </div>
        </div>

        {/* Compact Blue-Accented Period Twist Rule */}
        <p className="twist-callout">
          <strong>{textbook.dailyTwist.title}:</strong> {textbook.dailyTwist.rule}
        </p>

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
              <strong>Vacant</strong> — Claim #1 in Endless!
            </span>
          )}
        </div>

        <div className="section-label">
          <span>Classroom AI Opponent</span>
          <span className="opp-hint">Hit Rate {activeAi.targetHitRate}</span>
        </div>

        <div className="ai-ladder-row" role="radiogroup" aria-label="Select AI Difficulty">
          {AI_DIFFICULTY_ORDER.map((diffId) => {
            const cfg = AI_DIFFICULTIES[diffId];
            const selected = diffId === selectedDifficulty;
            return (
              <button
                key={diffId}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`ai-tier-btn ${selected ? 'selected' : ''}`}
                onClick={() => onSelectDifficulty(diffId)}
              >
                <span className="ai-tier-badge">{cfg.badge}</span>
                <span className="ai-tier-name">{cfg.personaName}</span>
              </button>
            );
          })}
        </div>

        {/* Direct 4-Tile Pencil Cutter Unlock & Equip Picker */}
        <div className="section-label">
          <span>Pencil Cutter</span>
          <span className="equipped-cutter-name">{equippedCutter.name}</span>
        </div>

        <div className="cutter-picker-row">
          {CUTTER_CATALOG.map((item) => {
            const owned = currentUser.unlockedCutters.includes(item.id);
            const equipped = currentUser.equippedCutterId === item.id;
            const canAfford = currentUser.pocketMoney >= item.cost;

            return (
              <button
                key={item.id}
                type="button"
                disabled={shopSubmitting}
                title={
                  equipped
                    ? `${item.name} (Equipped)`
                    : owned
                      ? `Equip ${item.name}`
                      : `Unlock ${item.name} for ${item.cost} 🪙`
                }
                className={`cutter-tile ${equipped ? 'selected' : owned ? 'owned' : canAfford ? 'unlockable' : 'locked'}`}
                onClick={() => {
                  if (equipped) return;
                  if (owned) {
                    onEquipCutter(item.id);
                  } else {
                    onBuyCutter(item.id);
                  }
                }}
              >
                <span className={`cutter-tile-badge ${equipped ? 'is-equipped' : owned ? 'is-owned' : 'is-cost'}`}>
                  {equipped || owned ? '✓' : `${item.cost}🪙`}
                </span>
                <CutterCanvasThumb
                  cutterId={item.id}
                  width={46}
                  height={26}
                  className="cutter-tile-canvas"
                />
                <span className="cutter-tile-label">{SHORT_CUTTER_NAMES[item.id]}</span>
              </button>
            );
          })}
        </div>

        <div className="btn-stack">
          <button
            className="tactile-btn btn-primary"
            type="button"
            onClick={() => onStartMode('duel')}
          >
            <span>Start Daily Duel</span>
            <span className="btn-subtext">
              • vs {activeAi.personaName} ({activeAi.badge})
            </span>
          </button>

          <div className="btn-row">
            <button
              className="tactile-btn btn-endless btn-mode-dual"
              type="button"
              onClick={() => onStartMode('endless')}
            >
              <span className="mode-title">Endless Exam</span>
              <span className="mode-sub">1 Extra Chance</span>
            </button>
            <button
              className="tactile-btn btn-secondary btn-mode-dual"
              type="button"
              onClick={() => onStartMode('passplay')}
            >
              <span className="mode-title">Pass &amp; Play</span>
              <span className="mode-sub">Local 2-Player</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
