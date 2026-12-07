import { useState } from 'react';

interface AvatarBadgeProps {
  snoovatarUrl: string | null | undefined;
  username: string;
  size?: number;
}

export function AvatarBadge({ snoovatarUrl, username, size = 28 }: AvatarBadgeProps) {
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(snoovatarUrl) && !imgError;

  return (
    <span
      className="avatar-badge"
      style={{ width: size, height: size }}
      title={username}
    >
      {showImage ? (
        <img
          src={snoovatarUrl!}
          alt={username}
          onError={() => setImgError(true)}
        />
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="13" r="6.5" fill="#f7f3ea" stroke="#4d4338" strokeWidth="1.6" />
          <path d="M12 6.5 L14 3.5 L16.5 4.2" fill="none" stroke="#4d4338" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="9.8" cy="12.5" r="1" fill="#b9382c" />
          <circle cx="14.2" cy="12.5" r="1" fill="#b9382c" />
          <path d="M9.6 15.2 Q12 16.8 14.4 15.2" fill="none" stroke="#4d4338" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}
