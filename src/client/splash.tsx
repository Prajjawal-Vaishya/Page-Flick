import { StrictMode, useEffect, useState, type MouseEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { requestExpandedMode } from '@devvit/web/client';
import { AI_DIFFICULTIES, SUBJECTS } from '../shared/constants';
import { FLAIR_DEFINITIONS } from '../shared/flairs';
import { getUTCDateInfo } from '../shared/prng';
import { getDailyTwist } from '../shared/textbook';
import type { InitResponse } from '../shared/types';
import { AvatarBadge } from './components/AvatarBadge';
import { gameApi } from './services/gameApi';
import './styles/desk.css';

function SplashCard() {
  const fallbackDate = getUTCDateInfo();
  const fallbackSubject = SUBJECTS[fallbackDate.weekday % SUBJECTS.length];
  const [data, setData] = useState<InitResponse | null>(null);

  useEffect(() => {
    void gameApi.init().then(setData);
  }, []);

  const dateInfo = data?.dateInfo ?? fallbackDate;
  const subject = SUBJECTS[dateInfo.weekday % SUBJECTS.length] ?? fallbackSubject;
  const twist = data?.dailyTwist ?? getDailyTwist(dateInfo.isoDate);
  const officialGrade = data?.officialGrade ?? null;
  const monitor = data?.classMonitor ?? null;
  const user = data?.currentUser ?? null;
  const flair = user?.activeFlairId ? FLAIR_DEFINITIONS[user.activeFlairId] : null;

  const handleOpenBook = (event: MouseEvent<HTMLButtonElement>) => {
    try {
      requestExpandedMode(event.nativeEvent, 'game');
    } catch {
      window.location.href = './game.html';
    }
  };

  return (
    <div className="splash-shell">
      <div className="splash-book-card" style={{ borderColor: subject.coverTint }}>
        <div className="splash-spine" style={{ background: subject.coverTint }} />
        <div className="splash-body">
          <div className="splash-top">
            <span className="edition-pill" style={{ marginBottom: 0 }}>
              Page Flick #{dateInfo.editionNumber} • {twist.title}
            </span>
            {officialGrade ? (
              <span className="official-grade-badge">
                Grade: {officialGrade.grade} • vs {AI_DIFFICULTIES[officialGrade.difficulty].personaName}
              </span>
            ) : (
              <span className="splash-count">
                {data ? `${data.activePlayersToday} in class today` : subject.name}
              </span>
            )}
          </div>

          <h1 className="splash-title">📖 {subject.name}</h1>
          <p className="splash-desc">{twist.rule}</p>

          <div className="splash-monitor-strip">
            <span className="cover-monitor-tag">TODAY&apos;S CLASS MONITOR</span>
            {monitor ? (
              <span className="cover-monitor-holder">
                <AvatarBadge snoovatarUrl={monitor.snoovatarUrl} username={monitor.username} size={20} />
                <strong>u/{monitor.username}</strong>
                <span className="cover-monitor-stat">
                  ({monitor.score} pts • Pg {monitor.maxPage})
                </span>
              </span>
            ) : (
              <span className="cover-monitor-holder">
                <strong>Vacant</strong> — Claim #1 in Endless!
              </span>
            )}
          </div>

          <div className="splash-footer">
            <div className="splash-user-stats">
              {user && (
                <>
                  <AvatarBadge snoovatarUrl={user.snoovatarUrl} username={user.displayName} size={22} />
                  <span>
                    <strong>{user.displayName}</strong>
                    {flair ? ` • ${flair.text}` : ''} • 🪙 {user.pocketMoney} • 🔥 {user.currentStreak}d
                  </span>
                </>
              )}
            </div>

            <button
              type="button"
              className="tactile-btn btn-primary splash-cta"
              onClick={handleOpenBook}
            >
              Open Textbook →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SplashCard />
  </StrictMode>,
);
