import { useEffect } from 'react';
import { wsClient } from './ws/client';
import { useGameStore } from './store/useGameStore';
import { useSound } from './hooks/useSound';
import { Header } from './components/layout/Header';
import { OvalTable } from './components/table/OvalTable';
import { SeatLayout } from './components/seats/SeatLayout';
import { HeroZone } from './components/hero/HeroZone';
import { ActionConsole } from './components/actions/ActionConsole';
import { DealerLogDrawer } from './components/overlays/DealerLogDrawer';
import { HostDrawer } from './components/host/HostDrawer';
import { PauseOverlay } from './components/overlays/PauseOverlay';
import { ShowdownBanner } from './components/overlays/ShowdownBanner';
import { RebuyModal } from './components/overlays/RebuyModal';
import { BalanceProposalModal } from './components/overlays/BalanceProposalModal';
import { RabbitHuntVote } from './components/modes/RabbitHuntVote';
import { ModeSelectionOverlay } from './components/modes/ModeSelectionOverlay';
import { ModeAnnouncementPopup } from './components/modes/ModeAnnouncementPopup';
import { LobbyFlow } from './components/lobby/LobbyFlow';
import { ToastStack } from './components/shared/Toast';
import { preloadDeckAssets } from './components/table/PlayingCard';

export function App() {
  const room = useGameStore((s) => s.room);
  const pendingStatus = useGameStore((s) => s.pendingStatus);

  useSound();

  useEffect(() => {
    preloadDeckAssets();
    wsClient.connect();
  }, []);

  if (!room || pendingStatus === 'pending') {
    return (
      <>
        <ToastStack />
        <LobbyFlow />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-surface-container-lowest text-on-surface select-none">
      <ToastStack />
      <Header />

      <main className="w-full pt-12 bg-surface-container-lowest h-screen overflow-hidden">
        <div
          className="flex flex-col w-full select-none overflow-hidden relative"
          style={{ height: 'calc(100vh - 48px)' }}
        >
          {/* Ambient Luxury Vignette */}
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_45%,_rgba(39,78,64,0.12)_0%,_rgba(11,14,19,0.95)_75%)]" />

          {/* Table Canvas Arena — reserves top clearance for top seats and bottom clearance for Hero/HUD */}
          <div className="relative w-full h-full flex items-center justify-center pt-6 md:pt-12 pb-20 md:pb-24 px-4 md:px-16">
            <OvalTable>
              <SeatLayout />
              <HeroZone />
            </OvalTable>

            <RabbitHuntVote />
            <ActionConsole />
            <DealerLogDrawer />
          </div>
        </div>
      </main>

      <PauseOverlay />
      <ModeSelectionOverlay />
      <ModeAnnouncementPopup />
      <HostDrawer />
      <RebuyModal />
      <BalanceProposalModal />
    </div>
  );
}

export default App;

