import { MARGIN_STAMP_OPTIONS } from '../../shared/stamps';
import type { MarginStampId } from '../../shared/types';

interface MarginStampTrayProps {
  pageNumber: number;
  stampedText: string | null;
  submitting: boolean;
  inlineMode?: boolean;
  onSelectStamp: (stampId: MarginStampId) => void;
  onDismiss?: () => void;
}

export function MarginStampTray({
  pageNumber,
  stampedText,
  submitting,
  inlineMode = false,
  onSelectStamp,
  onDismiss,
}: MarginStampTrayProps) {
  return (
    <div
      className={`margin-stamp-tray ${inlineMode ? 'is-inline' : 'is-floating'}`}
      role="region"
      aria-label="Class Margin Stamps"
    >
      <div className="margin-stamp-header">
        <span>
          ✎ {stampedText ? `Stamped Page ${pageNumber}: "${stampedText}"` : `Doodle in Page ${pageNumber} margin:`}
        </span>
        {!inlineMode && onDismiss && (
          <button
            type="button"
            className="stamp-dismiss-btn"
            onClick={onDismiss}
            aria-label="Dismiss margin stamps"
          >
            ×
          </button>
        )}
      </div>

      {!stampedText && (
        <div className="margin-stamp-chips">
          {MARGIN_STAMP_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              className="stamp-chip"
              disabled={submitting}
              onClick={() => onSelectStamp(opt.id)}
            >
              {opt.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
