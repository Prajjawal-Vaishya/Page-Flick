import type { EndlessReviveEvent } from '../engine/GameController';

interface EndlessReviveModalProps {
  event: EndlessReviveEvent | null;
  pocketMoney: number;
  submitting: boolean;
  onConfirmRevive: () => void;
  onDeclineRevive: () => void;
}

export function EndlessReviveModal({
  event,
  pocketMoney,
  submitting,
  onConfirmRevive,
  onDeclineRevive,
}: EndlessReviveModalProps) {
  if (!event) return null;

  const canAfford = pocketMoney >= event.reviveCost;

  return (
    <section className="overlay" aria-label="Endless Extra Chance">
      <div className="notebook-card revive-card">
        <div className="result-header" style={{ marginBottom: 10 }}>
          <div className="rank-stamp">⚡ Extra Chance</div>
          <h2 className="result-headline" style={{ fontSize: 22 }}>
            Keep Your Exam Going?
          </h2>
          <p className="result-sub">
            Missed on Page {event.pageNumber} ({event.tierLabel}) • Current Score:{' '}
            <strong>{event.score} pts</strong>
          </p>
        </div>

        <div className="revive-balance-strip">
          <span>One revive allowed per Endless run</span>
          <span className="pocket-money-pill">🪙 {pocketMoney}</span>
        </div>

        <div className="btn-stack">
          <button
            type="button"
            className="tactile-btn btn-endless"
            disabled={submitting || !canAfford}
            onClick={onConfirmRevive}
          >
            <span>
              {submitting
                ? 'Using Extra Chance...'
                : canAfford
                  ? `Extra Chance (-${event.reviveCost} 🪙)`
                  : `Need ${event.reviveCost} 🪙 (Balance: ${pocketMoney} 🪙)`}
            </span>
          </button>

          <button
            type="button"
            className="tactile-btn btn-secondary"
            disabled={submitting}
            onClick={onDeclineRevive}
          >
            End Run &amp; Submit Score
          </button>
        </div>
      </div>
    </section>
  );
}
