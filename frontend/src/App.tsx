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
import { useTableTension } from './hooks/useTableTension';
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
import { MegaDraftModal } from './components/modes/MegaDraftModal';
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
      timerKind === 'kill_card_select' ||
      timerKind === 'mega_draft')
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
  const tension = useTableTension();

  useSound();

  useEffect(() => {
    preloadDeckAssets();
    wsClient.connect();
  }, []);

  const arenaVignetteStyle =
    tension === 'intense'
      ? {
        backgroundImage:
          'radial-gradient(circle at 50% 45%, rgba(242, 202, 80, 0.12) 0%, rgba(217, 95, 38, 0.08) 38%, rgba(5, 7, 11, 0.52) 78%)',
      }
      : tension === 'warm'
        ? {
          backgroundImage:
            'radial-gradient(circle at 50% 45%, rgba(242, 202, 80, 0.08) 0%, rgba(39, 78, 64, 0.10) 42%, rgba(8, 10, 15, 0.28) 78%)',
        }
        : {
          backgroundImage:
            'radial-gradient(circle at 50% 45%, rgba(39, 78, 64, 0.12) 0%, transparent 75%)',
        };

  return (
    <div className="relative min-h-screen bg-surface-container-lowest text-on-surface select-none">
      <CursorBackgroundGlow className="z-[1]" tension={room ? tension : 'calm'} />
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
              {/* Reactive Ambient Luxury Vignette */}
              <div
                className="absolute inset-0 pointer-events-none transition-all duration-700"
                style={arenaVignetteStyle}
              />

              {/* Table Canvas Arena — reserves top clearance for top seats and bottom clearance for Hero/HUD & slim mobile console */}
              <div className="relative z-10 w-full h-full flex items-center justify-center pt-9 md:pt-12 pb-[158px] md:pb-24 px-4 md:px-16">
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
          <MegaDraftModal />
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

