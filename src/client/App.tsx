import { useCallback, useEffect, useRef, useState } from 'react';
import { SHARPENER_COLORS } from '../shared/constants';
import { STARTER_POCKET_MONEY } from '../shared/economy';
import { getUTCDateInfo } from '../shared/prng';
import { getMarginStampText } from '../shared/stamps';
import { getDailyTwist, generateDailyTextbook } from '../shared/textbook';
import type {
  AiDifficulty,
  ClassMonitorInfo,
  CutterId,
  EndlessLeaderboardEntry,
  FlairAwardResult,
  GameMode,
  MarginStampId,
  OfficialDailyGradeRecord,
  PlayerProfile,
  PocketMoneyBreakdown,
  SubmitCommentResponse,
} from '../shared/types';
import { CutterShopModal } from './components/CutterShopModal';
import { EndlessReviveModal } from './components/EndlessReviveModal';
import { EndResultModal } from './components/EndResultModal';
import { HudBar } from './components/HudBar';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MarginStampTray } from './components/MarginStampTray';
import { StartCoverModal } from './components/StartCoverModal';
import {
  GameController,
  type EndlessReviveEvent,
  type HudSnapshot,
  type MatchSummary,
  type MissPromptEvent,
} from './engine/GameController';
import { gameApi } from './services/gameApi';

const INITIAL_DATE = getUTCDateInfo();
const INITIAL_TEXTBOOK = generateDailyTextbook(INITIAL_DATE);

const DEFAULT_PROFILE: PlayerProfile = {
  username: null,
  displayName: 'You',
  snoovatarUrl: null,
  isLoggedIn: false,
  currentStreak: 0,
  bestDuelScore: 0,
  bestEndlessScore: 0,
  bestEndlessPage: 0,
  matchesPlayed: 0,
  duelWins: 0,
  defeatedMidAi: false,
  defeatedHardAi: false,
  unlockedFlairs: [],
  activeFlairId: null,
  pocketMoney: STARTER_POCKET_MONEY,
  unlockedCutters: ['classic'],
  equippedCutterId: 'classic',
};

export function App() {
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const controllerRef = useRef<GameController | null>(null);

  const [screen, setScreen] = useState<'start' | 'playing' | 'end'>('start');
  const [selectedDifficulty, setSelectedDifficulty] = useState<AiDifficulty>('mid');
  const [isRedditConnected, setIsRedditConnected] = useState(false);
  const [subredditName, setSubredditName] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(DEFAULT_PROFILE);
  const [officialGrade, setOfficialGrade] = useState<OfficialDailyGradeRecord | null>(null);
  const [officialGradeLockedNow, setOfficialGradeLockedNow] = useState(false);
  const [classMonitor, setClassMonitor] = useState<ClassMonitorInfo | null>(null);
  const [leaderboard, setLeaderboard] = useState<EndlessLeaderboardEntry[]>([]);
  const [activePlayersToday, setActivePlayersToday] = useState(1);

  const [bannerText, setBannerText] = useState<string | null>(null);
  const [missPrompt, setMissPrompt] = useState<MissPromptEvent | null>(null);
  const [reviveEvent, setReviveEvent] = useState<EndlessReviveEvent | null>(null);
  const [reviveSubmitting, setReviveSubmitting] = useState(false);
  const [stampedPages, setStampedPages] = useState<Record<number, string>>({});
  const [stampSubmitting, setStampSubmitting] = useState(false);

  const [matchSummary, setMatchSummary] = useState<MatchSummary | null>(null);
  const [matchId, setMatchId] = useState(0);
  const [flairAward, setFlairAward] = useState<FlairAwardResult | null>(null);
  const [coinsEarned, setCoinsEarned] = useState<PocketMoneyBreakdown | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [shopSubmitting, setShopSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | undefined>(undefined);

  const [hud, setHud] = useState<HudSnapshot>({
    screen: 'start',
    mode: 'duel',
    aiDifficulty: 'mid',
    p1Name: 'You',
    p1Snoovatar: null,
    p1Color: SHARPENER_COLORS[0],
    p1Score: 0,
    p2Name: 'Class Topper',
    p2Snoovatar: null,
    p2Color: SHARPENER_COLORS[1],
    p2Score: 0,
    activePlayer: 0,
    pageNumber: 1,
    totalPages: 10,
    tierLabel: 'Chapter Intro',
    twistBadge: getDailyTwist(INITIAL_DATE.isoDate).shortBadge,
    consecutiveMisses: 0,
    bullseyeStreak: 0,
    pageOutcomes: [],
    muted: false,
  });

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2400);
  }, []);

  const handleMatchEnd = useCallback(
    async (summary: MatchSummary) => {
      setMatchSummary(summary);
      setMatchId((n) => n + 1);
      setScreen('end');
      setFlairAward(null);
      setCoinsEarned(null);
      setReviveEvent(null);
      setOfficialGradeLockedNow(false);

      const isoDate = controllerRef.current?.textbook.dateInfo.isoDate ?? INITIAL_DATE.isoDate;

      if (summary.mode === 'duel') {
        const res = await gameApi.submitDuel({
          isoDate,
          score: summary.p1Score,
          opponentScore: summary.p2Score,
          difficulty: summary.aiDifficulty,
          colorIdx: 0,
          shots: summary.recordedShots,
          marks: summary.recordedMarks,
        });
        setProfile(res.profile);
        setFlairAward(res.flairAward);
        setCoinsEarned(res.coinsEarned ?? null);
        if (res.officialGrade) setOfficialGrade(res.officialGrade);
        setOfficialGradeLockedNow(Boolean(res.officialGradeLockedNow));
        if (res.classMonitor) setClassMonitor(res.classMonitor);
        if (res.endlessLeaderboard.length > 0) setLeaderboard(res.endlessLeaderboard);
      } else if (summary.mode === 'endless') {
        const res = await gameApi.submitEndless({
          isoDate,
          score: summary.p1Score,
          pagesCleared: summary.endlessPagesCleared,
          maxPageReached: summary.endlessMaxPageReached,
          directHits: summary.p1Stats.direct,
          marks: summary.recordedMarks,
        });
        setProfile(res.profile);
        setFlairAward(res.flairAward);
        setCoinsEarned(res.coinsEarned ?? null);
        setClassMonitor(res.classMonitor);
        setLeaderboard(res.endlessLeaderboard);
      } else {
        const res = await gameApi.submitPassPlay(isoDate);
        setProfile(res.profile);
        setFlairAward(res.flairAward);
        setCoinsEarned(res.coinsEarned ?? null);
      }
    },
    [],
  );

  const handleMatchEndRef = useRef(handleMatchEnd);
  handleMatchEndRef.current = handleMatchEnd;

  useEffect(() => {
    const canvas = canvasRef.current;
    const stageWrap = stageWrapRef.current;
    if (!canvas || !stageWrap) return;

    const ctrl = new GameController(canvas, stageWrap, INITIAL_DATE, {
      onHudChange: (nextHud) => setHud(nextHud),
      onBannerChange: (text) => setBannerText(text),
      onMissPrompt: (prompt) => setMissPrompt(prompt),
      onEndlessRevivePrompt: (evt) => setReviveEvent(evt),
      onMatchEnd: (summary) => {
        void handleMatchEndRef.current(summary);
      },
      onRequestPageCommunity: (pageIndex) => {
        const isoDate = ctrl.textbook.dateInfo.isoDate;
        void gameApi.fetchPageCommunity(isoDate, pageIndex).then(({ marks, stamps }) => {
          ctrl.mergePageCommunity(pageIndex, marks, stamps);
        });
      },
    });

    controllerRef.current = ctrl;

    void gameApi.init().then((data) => {
      setIsRedditConnected(data.isRedditConnected);
      setSubredditName(data.subredditName);
      setProfile(data.currentUser);
      setOfficialGrade(data.officialGrade);
      setClassMonitor(data.classMonitor);
      setLeaderboard(data.endlessLeaderboard);
      setActivePlayersToday(data.activePlayersToday);

      ctrl.syncServerData({
        dateInfo: data.dateInfo,
        currentUser: data.currentUser,
        classMonitor: data.classMonitor,
        ghostOpponent: data.ghostOpponent,
        communityMarksByPage: data.communityMarksByPage,
        marginStampsByPage: data.marginStampsByPage,
      });
    });

    return () => {
      ctrl.destroy();
      controllerRef.current = null;
    };
  }, []);

  const handleSelectDifficulty = (diff: AiDifficulty) => {
    setSelectedDifficulty(diff);
    controllerRef.current?.sound.unlock();
    controllerRef.current?.setAiDifficulty(diff);
  };

  const handleStartMode = (mode: GameMode) => {
    setMatchSummary(null);
    setFlairAward(null);
    setCoinsEarned(null);
    setOfficialGradeLockedNow(false);
    setMissPrompt(null);
    setReviveEvent(null);
    setStampedPages({});
    setShopOpen(false);
    setScreen('playing');
    controllerRef.current?.startMatch(mode, selectedDifficulty);
  };

  const handleReturnHome = () => {
    setMatchSummary(null);
    setMissPrompt(null);
    setReviveEvent(null);
    setScreen('start');
    controllerRef.current?.returnToCover();
  };

  const handleOpenLeaderboard = async () => {
    setLeaderboardOpen(true);
    const fresh = await gameApi.fetchLeaderboard();
    setClassMonitor(fresh.classMonitor);
    setLeaderboard(fresh.endlessLeaderboard);
  };

  const handleBuyCutter = async (cutterId: CutterId) => {
    if (shopSubmitting) return;
    setShopSubmitting(true);
    const res = await gameApi.buyCutter(cutterId);
    setShopSubmitting(false);
    if (res.ok && res.profile) {
      setProfile(res.profile);
      controllerRef.current?.setEquippedCutter(res.profile.equippedCutterId);
      showToast('Unlocked & equipped new Pencil Cutter!');
    } else {
      showToast(res.error ?? 'Could not unlock cutter');
    }
  };

  const handleEquipCutter = async (cutterId: CutterId) => {
    if (shopSubmitting) return;
    setShopSubmitting(true);
    const res = await gameApi.equipCutter(cutterId);
    setShopSubmitting(false);
    if (res.ok && res.profile) {
      setProfile(res.profile);
      controllerRef.current?.setEquippedCutter(res.profile.equippedCutterId);
      showToast('Equipped Pencil Cutter!');
    } else {
      showToast(res.error ?? 'Could not equip cutter');
    }
  };

  const handleConfirmRevive = async () => {
    if (reviveSubmitting || !reviveEvent) return;
    setReviveSubmitting(true);
    const isoDate = controllerRef.current?.textbook.dateInfo.isoDate ?? INITIAL_DATE.isoDate;
    const res = await gameApi.reviveEndless(isoDate);
    setReviveSubmitting(false);

    if (res.ok && res.profile) {
      setProfile(res.profile);
      controllerRef.current?.confirmEndlessRevive();
      showToast(`Used Extra Chance (-${res.cost} 🪙)!`);
    } else {
      showToast(res.error ?? 'Not enough Pocket Money for Extra Chance');
      controllerRef.current?.declineEndlessRevive();
    }
  };

  const handleDeclineRevive = () => {
    if (reviveSubmitting) return;
    controllerRef.current?.declineEndlessRevive();
  };

  const handleSelectMarginStamp = async (pageIndex: number, stampId: MarginStampId) => {
    if (stampSubmitting || stampedPages[pageIndex]) return;
    setStampSubmitting(true);
    const isoDate = controllerRef.current?.textbook.dateInfo.isoDate ?? INITIAL_DATE.isoDate;

    const res = await gameApi.submitMarginStamp({
      isoDate,
      pageIndex,
      stampId,
    });

    setStampSubmitting(false);
    if (res.ok && res.stamp) {
      controllerRef.current?.addLiveMarginStamp(res.stamp);
      setStampedPages((prev) => ({ ...prev, [pageIndex]: res.stamp!.text }));
      showToast(`Doodled "${res.stamp.text}" in Page ${pageIndex + 1} margin!`);
    } else {
      const label = getMarginStampText(stampId);
      setStampedPages((prev) => ({ ...prev, [pageIndex]: label }));
      showToast(res.error ?? 'Sign in on Reddit to save community margin stamps');
    }
  };

  const handlePostComment = async (text: string): Promise<SubmitCommentResponse> => {
    const res = await gameApi.submitComment({ text });
    if (res.ok) {
      showToast('Scorecard posted directly to the thread!');
    }
    return res;
  };

  const handleCopyFallback = async (text: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast('Copied scorecard to clipboard!');
        return;
      }
    } catch {
      // Fallback textarea copy below
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand('copy');
      showToast('Copied scorecard to clipboard!');
    } catch {
      showToast('Select & copy scorecard above');
    }
    document.body.removeChild(ta);
  };

  const textbook = controllerRef.current?.textbook ?? INITIAL_TEXTBOOK;

  return (
    <div className={`game-shell ${screen === 'playing' ? 'is-playing' : ''}`}>
      <HudBar
        hud={hud}
        pocketMoney={profile.pocketMoney}
        onToggleSound={() => controllerRef.current?.toggleMute()}
        onOpenLeaderboard={() => void handleOpenLeaderboard()}
        onOpenShop={() => setShopOpen(true)}
        onReturnHome={handleReturnHome}
      />

      <main className="desk-stage stage-wrap" ref={stageWrapRef}>
        <div className={`turn-banner ${bannerText ? 'show' : ''}`} aria-live="polite">
          {bannerText ?? ''}
        </div>

        <canvas ref={canvasRef} id="gameCanvas" aria-label="Page Flick school desk and textbook" />

        {screen === 'playing' && missPrompt && hud.mode !== 'endless' && (
          <MarginStampTray
            pageNumber={missPrompt.pageNumber}
            stampedText={stampedPages[missPrompt.pageIndex] ?? null}
            submitting={stampSubmitting}
            onSelectStamp={(stampId) => void handleSelectMarginStamp(missPrompt.pageIndex, stampId)}
            onDismiss={() => setMissPrompt(null)}
          />
        )}
      </main>

      <StartCoverModal
        visible={screen === 'start'}
        textbook={textbook}
        currentUser={profile}
        classMonitor={classMonitor}
        officialGrade={officialGrade}
        activePlayersToday={activePlayersToday}
        selectedDifficulty={selectedDifficulty}
        shopSubmitting={shopSubmitting}
        onSelectDifficulty={handleSelectDifficulty}
        onBuyCutter={(id) => void handleBuyCutter(id)}
        onEquipCutter={(id) => void handleEquipCutter(id)}
        onStartMode={handleStartMode}
        onOpenLeaderboard={() => void handleOpenLeaderboard()}
        onOpenShop={() => setShopOpen(true)}
      />

      {screen === 'playing' && reviveEvent && (
        <EndlessReviveModal
          event={reviveEvent}
          pocketMoney={profile.pocketMoney}
          submitting={reviveSubmitting}
          onConfirmRevive={() => void handleConfirmRevive()}
          onDeclineRevive={handleDeclineRevive}
        />
      )}

      {screen === 'end' && (
        <EndResultModal
          key={matchId}
          summary={matchSummary}
          textbook={textbook}
          profile={profile}
          flairAward={flairAward}
          coinsEarned={coinsEarned}
          officialGrade={officialGrade}
          officialGradeLockedNow={officialGradeLockedNow}
          subredditName={subredditName}
          isRedditConnected={isRedditConnected}
          endlessStampedText={
            matchSummary?.endlessFailedPageIndex !== null &&
            matchSummary?.endlessFailedPageIndex !== undefined
              ? (stampedPages[matchSummary.endlessFailedPageIndex] ?? null)
              : null
          }
          stampSubmitting={stampSubmitting}
          onSelectEndlessStamp={(pageIndex, stampId) =>
            void handleSelectMarginStamp(pageIndex, stampId)
          }
          onPostComment={handlePostComment}
          onCopyFallback={handleCopyFallback}
          onRematch={() => handleStartMode(matchSummary?.mode ?? 'duel')}
          onMainMenu={handleReturnHome}
          onOpenLeaderboard={() => void handleOpenLeaderboard()}
          onOpenShop={() => setShopOpen(true)}
        />
      )}

      <LeaderboardModal
        open={leaderboardOpen}
        classMonitor={classMonitor}
        entries={leaderboard}
        profile={profile}
        shopSubmitting={shopSubmitting}
        onBuyCutter={(id) => void handleBuyCutter(id)}
        onEquipCutter={(id) => void handleEquipCutter(id)}
        onClose={() => setLeaderboardOpen(false)}
      />

      <CutterShopModal
        open={shopOpen}
        profile={profile}
        submitting={shopSubmitting}
        onBuyCutter={(id) => void handleBuyCutter(id)}
        onEquipCutter={(id) => void handleEquipCutter(id)}
        onClose={() => setShopOpen(false)}
      />

      <div className={`toast ${toastMsg ? 'show' : ''}`} role="status" aria-live="polite">
        {toastMsg ?? ''}
      </div>
    </div>
  );
}
