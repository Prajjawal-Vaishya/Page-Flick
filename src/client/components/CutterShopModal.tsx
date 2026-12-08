import { useEffect, useRef } from 'react';
import { SHARPENER_COLORS } from '../../shared/constants';
import { CUTTER_CATALOG } from '../../shared/economy';
import type { CutterId, PlayerProfile } from '../../shared/types';
import { drawSharpener } from '../engine/gameRenderer';

interface CutterShopModalProps {
  open: boolean;
  profile: PlayerProfile;
  submitting: boolean;
  onBuyCutter: (cutterId: CutterId) => void;
  onEquipCutter: (cutterId: CutterId) => void;
  onClose: () => void;
}

function CutterCanvasThumb({ cutterId }: { cutterId: CutterId }) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = 64 * dpr;
    canvas.height = 38 * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, 64, 38);
    drawSharpener(ctx, 32, 19, -0.08, SHARPENER_COLORS[0], false, cutterId);
  }, [cutterId]);

  return <canvas ref={ref} className="cutter-shop-thumb" width={64} height={38} aria-hidden="true" />;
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

        <div className="shop-grid">
          {CUTTER_CATALOG.map((item) => {
            const owned = profile.unlockedCutters.includes(item.id);
            const equipped = profile.equippedCutterId === item.id;
            const canAfford = profile.pocketMoney >= item.cost;

            return (
              <div
                key={item.id}
                className={`shop-item-card ${equipped ? 'is-equipped' : owned ? 'is-owned' : ''}`}
              >
                <CutterCanvasThumb cutterId={item.id} />

                <div className="shop-item-meta">
                  <div className="shop-item-title-row">
                    <strong>{item.name}</strong>
                    <span className="shop-item-cost">
                      {item.cost === 0 ? 'Default' : `${item.cost} 🪙`}
                    </span>
                  </div>
                  <p className="shop-item-desc">{item.description}</p>
                </div>

                {equipped ? (
                  <button type="button" className="tactile-btn shop-action-btn btn-equipped" disabled>
                    Equipped ✓
                  </button>
                ) : owned ? (
                  <button
                    type="button"
                    className="tactile-btn shop-action-btn btn-secondary"
                    disabled={submitting}
                    onClick={() => onEquipCutter(item.id)}
                  >
                    Equip
                  </button>
                ) : (
                  <button
                    type="button"
                    className="tactile-btn shop-action-btn btn-endless"
                    disabled={submitting || !canAfford}
                    onClick={() => onBuyCutter(item.id)}
                  >
                    {canAfford ? `Unlock • ${item.cost} 🪙` : `Need ${item.cost} 🪙`}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="shop-earn-foot">
          Earn 🪙: <strong>+3/pt</strong> • <strong>+15/+25/+40</strong> Duel Wins •{' '}
          <strong>+8/pg</strong> Endless • <strong>+30</strong> Flairs • <strong>+5</strong> Pass &amp; Play
        </div>
      </div>
    </section>
  );
}
