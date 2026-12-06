import { useEffect } from 'react';
import { wsClient } from './ws/client';
import { useGameStore } from './store/useGameStore';
import { useSound } from './hooks/useSound';
import { Header } from './components/layout/Header';
import { OvalTable } from './components/table/OvalTable';
import { SeatLayout } from './components/seats/SeatLayout';
import { HeroZone } from './components/hero/HeroZone';
import { ActionConsole } from './components/actions/ActionConsole';
import { PreActionBar } from './components/actions/PreActionBar';
import { ChipFlightLayer } from './components/table/ChipFlightLayer';
import { useTimer } from './hooks/useTimer';
import { DealerLogDrawer } from './components/overlays/DealerLogDrawer';
import { HostDrawer } from './components/host/HostDrawer';
import { PauseOverlay } from './components/overlays/PauseOverlay';
import { ShowdownBanner } from './components/overlays/ShowdownBanner';
import { RebuyModal } from './components/overlays/RebuyModal';
import { BalanceProposalModal } from './components/overlays/BalanceProposalModal';
import { SessionLedgerModal } from './components/overlays/SessionLedgerModal';
import { ModesGuideModal } from './components/modes/ModesGuideModal';
import { RabbitHuntVote } from './components/modes/RabbitHuntVote';
import { ModeSelectionOverlay } from './components/modes/ModeSelectionOverlay';
import { ModeAnnouncementPopup } from './components/modes/ModeAnnouncementPopup';
import { KillCardOverlay } from './components/modes/KillCardOverlay';
import { LobbyFlow } from './components/lobby/LobbyFlow';
import { ToastStack } from './components/shared/Toast';
import { CursorBackgroundGlow } from './components/shared/CursorBackgroundGlow';
import { preloadDeckAssets } from './components/table/PlayingCard';

function ScreenEdgePulse() {
  const session = useGameStore((s) => s.session);
  const timerTargetPlayerId = useGameStore((s) => s.timerTargetPlayerId);
  const timerKind = useGameStore((s) => s.timerKind);
  const { secondsLeft, isPaused } = useTimer();

  const isMyTimedTurn = Boolean(
    session &&
    timerTargetPlayerId === session.playerId &&
    (timerKind === 'turn' ||
      timerKind === 'blackjack_hit' ||
      timerKind === 'mode_select' ||
      timerKind === 'kill_card_select')
  );
  if (!isMyTimedTurn || isPaused || secondsLeft <= 0 || secondsLeft > 5) {
    return null;
  }

  return (
    <div className="fixed inset-0 pointer-events-none z-50 animate-pulse shadow-[inset_0_0_64px_rgba(242,202,80,0.28)] border-2 border-primary/25" />
  );
}

export function App() {
  const room = useGameStore((s) => s.room);
  const pendingStatus = useGameStore((s) => s.pendingStatus);

  useSound();

  useEffect(() => {
    preloadDeckAssets();
    wsClient.connect();
  }, []);

  return (
    <div className="relative min-h-screen bg-surface-container-lowest text-on-surface select-none">
      <CursorBackgroundGlow className="z-[1]" />
      <ToastStack />
      {!room || pendingStatus === 'pending' ? (
        <LobbyFlow />
      ) : (
        <>
          <Header />

          <main className="relative z-10 w-full pt-12 h-screen overflow-hidden">
            <div
              className="flex flex-col w-full select-none overflow-hidden relative"
              style={{ height: 'calc(100vh - 48px)' }}
            >
              {/* Ambient Luxury Vignette (transparent outer fade so root backdrop + cursor glow shine through) */}
              <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_45%,_rgba(39,78,64,0.12)_0%,_transparent_75%)]" />

              {/* Table Canvas Arena — reserves top clearance for top seats and bottom clearance for Hero/HUD & mobile console */}
              <div className="relative z-10 w-full h-full flex items-center justify-center pt-4 md:pt-12 pb-44 md:pb-24 px-4 md:px-16">
                <OvalTable>
                  <SeatLayout />
                  <HeroZone />
                </OvalTable>

                <ChipFlightLayer />
                <RabbitHuntVote />
                <ModesGuideModal />
                <PreActionBar />
                <ActionConsole />
                <DealerLogDrawer />
              </div>
            </div>
          </main>

          <ScreenEdgePulse />
          <PauseOverlay />
          <ModeSelectionOverlay />
          <KillCardOverlay />
          <ModeAnnouncementPopup />
          <HostDrawer />
          <RebuyModal />
          <BalanceProposalModal />
          <SessionLedgerModal />
        </>
      )}
    </div>
  );
}

export default App;

