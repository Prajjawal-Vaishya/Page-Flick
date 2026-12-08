import {
  AI_DIFFICULTIES,
  AI_DIFFICULTY_ORDER,
  SHARPENER_COLORS,
} from '../../shared/constants';
import { getCutterById } from '../../shared/economy';
import { FLAIR_DEFINITIONS } from '../../shared/flairs';
import type {
  AiDifficulty,
  ClassMonitorInfo,
  GameMode,
  OfficialDailyGradeRecord,
  PlayerProfile,
  TextbookData,
} from '../../shared/types';
import { AvatarBadge } from './AvatarBadge';

interface StartCoverModalProps {
  visible: boolean;
  textbook: TextbookData;
  currentUser: PlayerProfile;
  classMonitor: ClassMonitorInfo | null;
  officialGrade: OfficialDailyGradeRecord | null;
  activePlayersToday: number;
  selectedColorIdx: number;
  selectedDifficulty: AiDifficulty;
  onSelectColor: (idx: number) => void;
  onSelectDifficulty: (diff: AiDifficulty) => void;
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
  selectedColorIdx,
  selectedDifficulty,
  onSelectColor,
  onSelectDifficulty,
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
        <div className="start-top-row">
          <div className="edition-pill">
            Page Flick #{textbook.dateInfo.editionNumber} • {textbook.dailyTwist.title}
          </div>
          <div className="start-top-actions">
            <button
              type="button"
              className="mini-pill-btn pocket-btn"
              onClick={onOpenShop}
              title="Open Pencil Cutter Shop"
            >
              🪙 {currentUser.pocketMoney} • Shop
            </button>
            <button
              type="button"
              className="mini-pill-btn"
              onClick={onOpenLeaderboard}
              title="View Daily Leaderboard & Flairs"
            >
              🏆 Ranks
            </button>
          </div>
        </div>

        <p className="twist-oneliner">{textbook.dailyTwist.rule}</p>

        {officialGrade && (
          <div className="official-grade-card">
            <span className="official-grade-stamp">Grade: {officialGrade.grade}</span>
            <div className="official-grade-meta">
              <strong>Today&apos;s Official Grade Locked</strong>
              <span>
                {officialGrade.score}–{officialGrade.opponentScore} vs{' '}
                {AI_DIFFICULTIES[officialGrade.difficulty].personaName} • Practice replays open!
              </span>
            </div>
          </div>
        )}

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

        <div className="player-greeting-row">
          <AvatarBadge snoovatarUrl={currentUser.snoovatarUrl} username={currentUser.displayName} size={28} />
          <div className="player-greeting-meta">
            <strong>{currentUser.displayName}</strong>
            <span>
              {activeFlair ? activeFlair.text : 'New to class'} • {activePlayersToday} in class today
            </span>
          </div>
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

        <div className="section-label">
          <span>Cutter: {equippedCutter.name}</span>
          <button type="button" className="text-inline-btn" onClick={onOpenShop}>
            Shop Cutters →
          </button>
        </div>

        {equippedCutter.id === 'classic' ? (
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
        ) : (
          <div className="equipped-cutter-strip" onClick={onOpenShop} role="button" tabIndex={0}>
            <span
              className="mini-cutter-preview"
              style={{
                background: `linear-gradient(180deg, ${equippedCutter.bodyLight}, ${equippedCutter.bodyMain})`,
              }}
            />
            <span className="equipped-cutter-desc">{equippedCutter.description}</span>
          </div>
        )}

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
