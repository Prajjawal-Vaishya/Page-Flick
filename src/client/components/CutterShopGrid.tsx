import { useEffect, useRef } from 'react';
import { SHARPENER_COLORS } from '../../shared/constants';
import { CUTTER_CATALOG } from '../../shared/economy';
import type { CutterId, PlayerProfile } from '../../shared/types';
import { drawSharpener } from '../engine/gameRenderer';

interface CutterCanvasThumbProps {
  cutterId: CutterId;
  width?: number;
  height?: number;
  className?: string;
}

/**
 * Renders a procedural HiDPI thumbnail of any Pencil Cutter on wood grain backdrop.
 */
export function CutterCanvasThumb({
  cutterId,
  width = 64,
  height = 38,
  className = 'cutter-shop-thumb',
}: CutterCanvasThumbProps) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const scale = Math.min(width / 64, height / 38);
    ctx.save();
    ctx.translate(width * 0.5, height * 0.5);
    ctx.scale(scale, scale);
    drawSharpener(ctx, 0, 0, -0.08, SHARPENER_COLORS[0], false, cutterId);
    ctx.restore();
  }, [cutterId, width, height]);

  return (
    <canvas
      ref={ref}
      className={className}
      width={width}
      height={height}
      aria-hidden="true"
    />
  );
}

interface CutterShopGridProps {
  profile: PlayerProfile;
  submitting: boolean;
  onBuyCutter: (cutterId: CutterId) => void;
  onEquipCutter: (cutterId: CutterId) => void;
}

/**
 * Shared 4-cutter Armory grid used inside CutterShopModal and LeaderboardModal.
 */
export function CutterShopGrid({
  profile,
  submitting,
  onBuyCutter,
  onEquipCutter,
}: CutterShopGridProps) {
  return (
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
  );
}
