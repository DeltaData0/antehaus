import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useRoom } from '../../hooks/useRoom';
import { useGameStore } from '../../store/useGameStore';
import { MaterialIcon } from '../shared/MaterialIcon';

export function LobbyFlow() {
  const { createRoom, joinRoom } = useRoom();
  const pendingStatus = useGameStore((s) => s.pendingStatus);
  const session = useGameStore((s) => s.session);
  const connected = useGameStore((s) => s.connected);
  const lastError = useGameStore((s) => s.lastError);
  const resetAll = useGameStore((s) => s.resetAll);

  const [tab, setTab] = useState<'join' | 'create'>('create');
  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [sb, setSb] = useState(10);
  const [bb, setBb] = useState(20);
  const [startingStack, setStartingStack] = useState(2000);

  useEffect(() => {
    const paramRoom = new URLSearchParams(window.location.search).get('room');
    if (paramRoom) {
      setRoomCode(paramRoom.toUpperCase());
      setTab('join');
    }
  }, []);

  if (pendingStatus === 'pending') {
    return (
      <div className="min-h-screen bg-surface-container-lowest flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_45%,_rgba(39,78,64,0.16)_0%,_rgba(11,14,19,0.98)_75%)]" />
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 w-full max-w-md bg-surface-container-low border border-outline-variant/40 rounded-xl p-8 text-center shadow-[0_24px_60px_rgba(0,0,0,0.85)]"
        >
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-secondary-container/60 border border-secondary/30 flex items-center justify-center">
            <MaterialIcon name="door_front" className="text-secondary text-3xl animate-pulse" />
          </div>
          <span className="font-label-fine text-[10px] uppercase tracking-[0.2em] text-primary">
            Salon Admission Queue
          </span>
          <h1 className="font-headline-lg text-2xl text-on-surface mt-1">
            Waiting for Host Approval
          </h1>
          <p className="text-on-surface-variant text-xs mt-3 leading-relaxed">
            You knocked on private table{' '}
            <strong className="text-primary">{session?.roomCode}</strong> as{' '}
            <strong className="text-on-surface">{session?.displayName}</strong>. Your seat and
            buy-in will activate once the Host admits you.
          </p>
          <button
            type="button"
            onClick={resetAll}
            className="mt-6 px-4 py-2 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface-variant text-xs font-label-action uppercase tracking-wider"
          >
            Cancel Knock
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-surface-container-lowest flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(circle_at_50%_45%,_rgba(39,78,64,0.16)_0%,_rgba(11,14,19,0.98)_75%)]" />

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative z-10 w-full max-w-lg bg-surface-container-low/95 backdrop-blur-xl border border-outline-variant/40 rounded-xl p-8 shadow-[0_25px_70px_rgba(0,0,0,0.9)]"
      >
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary-container flex items-center justify-center shadow-[0_2px_12px_rgba(242,202,80,0.28)]">
              <svg className="w-5 h-5 text-on-primary" viewBox="0 0 100 100" fill="currentColor">
                <path d="M50 8 C42 28, 20 42, 20 62 C20 74, 29 82, 40 82 C46 82, 48 78, 50 73 C52 78, 54 82, 60 82 C71 82, 80 74, 80 62 C80 42, 58 28, 50 8 Z" />
                <path d="M47 73 L41 94 L59 94 L53 73 Z" />
              </svg>
            </div>
            <div>
              <h1 className="font-headline-md text-2xl tracking-widest text-primary uppercase">
                Antehaus
              </h1>
              <p className="font-label-fine text-[10px] text-outline uppercase tracking-widest">
                Private Salon Poker • Invite Only
              </p>
            </div>
          </div>

          <span
            className={`px-2.5 py-1 rounded-full font-label-fine text-[10px] uppercase tracking-wider flex items-center gap-1.5 ${
              connected
                ? 'bg-secondary-container/60 text-secondary'
                : 'bg-error-container/60 text-error'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${connected ? 'bg-secondary' : 'bg-error'}`} />
            {connected ? 'Live' : 'Connecting'}
          </span>
        </div>

        {(pendingStatus === 'rejected' || pendingStatus === 'kicked') && (
          <div className="mb-4 p-3 rounded-lg bg-error-container/60 border border-error/40 text-on-error-container text-xs">
            {pendingStatus === 'rejected'
              ? 'Your admission request was declined by the Host.'
              : 'You were removed from the table by the Host.'}
          </div>
        )}

        {lastError && (
          <div className="mb-4 p-3 rounded-lg bg-error-container/60 border border-error/40 text-on-error-container text-xs">
            {lastError}
          </div>
        )}

        {/* Mode Tabs */}
        <div className="grid grid-cols-2 gap-2 bg-surface-container-lowest p-1 rounded-lg mb-6">
          <button
            type="button"
            onClick={() => setTab('create')}
            className={`py-2 rounded-md font-label-action text-xs uppercase tracking-wider transition-all ${
              tab === 'create'
                ? 'bg-primary-container text-on-primary font-bold shadow'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Host Private Room
          </button>
          <button
            type="button"
            onClick={() => setTab('join')}
            className={`py-2 rounded-md font-label-action text-xs uppercase tracking-wider transition-all ${
              tab === 'join'
                ? 'bg-primary-container text-on-primary font-bold shadow'
                : 'text-on-surface-variant hover:text-on-surface'
            }`}
          >
            Join With Code
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = displayName.trim();
            if (!clean) return;
            if (tab === 'create') {
              createRoom(clean, { small_blind: sb, big_blind: bb }, startingStack);
            } else {
              if (!roomCode.trim()) return;
              joinRoom(roomCode, clean);
            }
          }}
          className="space-y-4"
        >
          <div>
            <label className="block font-label-fine text-[10px] uppercase tracking-widest text-outline mb-1.5">
              Display Name
            </label>
            <input
              required
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Alexander"
              className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3.5 py-2.5 text-sm text-on-surface focus:outline-none focus:border-primary"
            />
          </div>

          {tab === 'join' ? (
            <div>
              <label className="block font-label-fine text-[10px] uppercase tracking-widest text-outline mb-1.5">
                Private Room Code
              </label>
              <input
                required
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="K7P-92X"
                className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3.5 py-2.5 text-sm font-stack-counter text-primary tracking-widest uppercase focus:outline-none focus:border-primary"
              />
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-label-fine text-[10px] uppercase tracking-widest text-outline mb-1.5">
                  Small Blind
                </label>
                <input
                  type="number"
                  min={1}
                  value={sb}
                  onChange={(e) => setSb(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-2 text-sm font-stack-counter text-primary focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block font-label-fine text-[10px] uppercase tracking-widest text-outline mb-1.5">
                  Big Blind
                </label>
                <input
                  type="number"
                  min={2}
                  value={bb}
                  onChange={(e) => setBb(Math.max(2, Number(e.target.value) || 2))}
                  className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-2 text-sm font-stack-counter text-primary focus:outline-none focus:border-primary"
                />
              </div>
              <div>
                <label className="block font-label-fine text-[10px] uppercase tracking-widest text-outline mb-1.5">
                  Host Stack
                </label>
                <input
                  type="number"
                  min={100}
                  step={100}
                  value={startingStack}
                  onChange={(e) => setStartingStack(Math.max(100, Number(e.target.value) || 100))}
                  className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-2 text-sm font-stack-counter text-secondary focus:outline-none focus:border-primary"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-lg bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-widest font-bold shadow-[0_4px_18px_rgba(242,202,80,0.28)] hover:brightness-105 transition-all"
          >
            {tab === 'create' ? 'Open Private Table' : 'Knock to Enter Salon'}
          </button>
        </form>
      </motion.div>
    </div>
  );
}

