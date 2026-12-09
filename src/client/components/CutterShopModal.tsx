import type { CutterId, PlayerProfile } from '../../shared/types';
import { CutterShopGrid } from './CutterShopGrid';

interface CutterShopModalProps {
  open: boolean;
  profile: PlayerProfile;
  submitting: boolean;
  onBuyCutter: (cutterId: CutterId) => void;
  onEquipCutter: (cutterId: CutterId) => void;
  onClose: () => void;
}

export function CutterShopModal({
  open,
  profile,
  submitting,
  onBuyCutter,
  onEquipCutter,
  onClose,
}: CutterShopModalProps) {
  if (!open) return null;

  return (
    <section className="overlay" aria-label="Pencil Cutter Shop">
      <div className="notebook-card shop-card">
        <div className="modal-top-bar">
          <div>
            <div className="edition-pill" style={{ marginBottom: 4 }}>
              Pencil Cutter Shop
            </div>
            <h2 className="result-headline" style={{ fontSize: 21 }}>
              Classroom Armory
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
              aria-label="Close cutter shop"
            >
              ✕
            </button>
          </div>
        </div>

        <p className="shop-fairness-note">
          All four sharpeners share the exact same <strong>16px hitbox</strong> — pure desk style, 100% fair physics.
        </p>

        <CutterShopGrid
          profile={profile}
          submitting={submitting}
          onBuyCutter={onBuyCutter}
          onEquipCutter={onEquipCutter}
        />

        <div className="shop-earn-foot">
          Earn 🪙: <strong>+3/pt</strong> • <strong>+15/+25/+40</strong> Duel Wins •{' '}
          <strong>+8/pg</strong> Endless • <strong>+30</strong> Flairs • <strong>+5</strong> Pass &amp; Play
        </div>
      </div>
    </section>
  );
}
