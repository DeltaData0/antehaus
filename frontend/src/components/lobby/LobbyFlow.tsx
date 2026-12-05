import { useEffect, useRef, useState } from 'react';
import { motion, useMotionTemplate, useMotionValue, useSpring } from 'motion/react';
import { useRoom } from '../../hooks/useRoom';
import { useGameStore } from '../../store/useGameStore';
import { Card } from '../../store/types';
import { MaterialIcon } from '../shared/MaterialIcon';
import { AntehausLogo } from '../shared/AntehausLogo';
import { PlayingCard } from '../table/PlayingCard';

const ROYAL_FLUSH_CARDS: Card[] = [
  { rank: 10, suit: 's', code: 'Ts' },
  { rank: 11, suit: 's', code: 'Js' },
  { rank: 12, suit: 's', code: 'Qs' },
  { rank: 13, suit: 's', code: 'Ks' },
  { rank: 14, suit: 's', code: 'As' },
];

const FELT_GRADIENTS: Record<'emerald' | 'obsidian' | 'burgundy', string> = {
  emerald: 'from-[#163f31] via-[#103427] to-[#0c281e]',
  obsidian: 'from-[#232732] via-[#171a22] to-[#0e1016]',
  burgundy: 'from-[#4d1a24] via-[#341018] to-[#20080d]',
};

interface HomescreenTiltCardProps {
  card: Card;
  index: number;
}

/**
 * Fixed-slot homescreen card with an independent 3D pivot and cursor-tracking front gloss.
 * Card position stays locked in the felt grid (zero x/y translation); only its front tilts.
 */
function HomescreenTiltCard({ card, index }: HomescreenTiltCardProps) {
  const slotRef = useRef<HTMLDivElement>(null);

  const targetRotateX = useMotionValue(0);
  const targetRotateY = useMotionValue(0);
  const targetGlossX = useMotionValue(50);
  const targetGlossY = useMotionValue(50);
  const targetGlossOpacity = useMotionValue(0);

  const rotateX = useSpring(targetRotateX, { stiffness: 170, damping: 22, mass: 0.55 });
  const rotateY = useSpring(targetRotateY, { stiffness: 170, damping: 22, mass: 0.55 });
  const glossX = useSpring(targetGlossX, { stiffness: 180, damping: 24 });
  const glossY = useSpring(targetGlossY, { stiffness: 180, damping: 24 });
  const glossOpacity = useSpring(targetGlossOpacity, { stiffness: 130, damping: 24 });

  const glossBackground = useMotionTemplate`radial-gradient(circle at ${glossX}% ${glossY}%, rgba(255, 248, 224, 0.34) 0%, rgba(242, 202, 80, 0.16) 34%, transparent 70%)`;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const resetTilt = () => {
      targetRotateX.set(0);
      targetRotateY.set(0);
      targetGlossOpacity.set(0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse' || !slotRef.current) return;
      const rect = slotRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const dx = e.clientX - cx;
      const dy = e.clientY - cy;

      const nx = Math.tanh(dx / 240);
      const ny = Math.tanh(dy / 240);

      targetRotateY.set(nx * 12);
      targetRotateX.set(-ny * 10);
      targetGlossX.set(50 + nx * 38);
      targetGlossY.set(50 + ny * 38);

      const proximity = Math.exp(-(dx * dx + dy * dy) / (240 * 240));
      targetGlossOpacity.set(0.5 + 0.5 * proximity);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', resetTilt);
    window.addEventListener('blur', resetTilt);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', resetTilt);
      window.removeEventListener('blur', resetTilt);
    };
  }, [targetGlossOpacity, targetGlossX, targetGlossY, targetRotateX, targetRotateY]);

  return (
    <div ref={slotRef} style={{ perspective: 750 }}>
      <motion.div
        style={{
          rotateX,
          rotateY,
          transformStyle: 'preserve-3d',
          transformOrigin: 'center center',
        }}
        className="relative will-change-transform"
      >
        <PlayingCard
          card={card}
          size="lg"
          index={index}
          className="!w-[clamp(50px,14.5vw,60px)] sm:!w-14 md:!w-16 lg:!w-[72px] shadow-[0_12px_26px_rgba(0,0,0,0.58)]"
        />
        <motion.div
          aria-hidden="true"
          className="absolute inset-0 rounded-[5px] pointer-events-none z-[5]"
          style={{
            background: glossBackground,
            opacity: glossOpacity,
          }}
        />
      </motion.div>
    </div>
  );
}

export function LobbyFlow() {
  const { createRoom, joinRoom } = useRoom();
  const pendingStatus = useGameStore((s) => s.pendingStatus);
  const session = useGameStore((s) => s.session);
  const connected = useGameStore((s) => s.connected);
  const lastError = useGameStore((s) => s.lastError);
  const feltTheme = useGameStore((s) => s.feltTheme);
  const resetAll = useGameStore((s) => s.resetAll);

  const [tab, setTab] = useState<'join' | 'create'>('create');
  const [displayName, setDisplayName] = useState('');
  const [roomCode, setRoomCode] = useState('');
  const [sb, setSb] = useState(10);
  const [bb, setBb] = useState(20);
  const [startingStack, setStartingStack] = useState(2000);

  const initialX = typeof window !== 'undefined' ? window.innerWidth / 2 : 640;
  const initialY = typeof window !== 'undefined' ? window.innerHeight / 2 : 360;

  const pointerX = useMotionValue(initialX);
  const pointerY = useMotionValue(initialY);
  const targetAuraOpacity = useMotionValue(0);

  const goldX = useSpring(pointerX, { stiffness: 190, damping: 28, mass: 0.5 });
  const goldY = useSpring(pointerY, { stiffness: 190, damping: 28, mass: 0.5 });
  const emberX = useSpring(pointerX, { stiffness: 110, damping: 30, mass: 0.9 });
  const emberY = useSpring(pointerY, { stiffness: 110, damping: 30, mass: 0.9 });
  const auraOpacity = useSpring(targetAuraOpacity, { stiffness: 120, damping: 24 });

  useEffect(() => {
    const paramRoom = new URLSearchParams(window.location.search).get('room');
    if (paramRoom) {
      setRoomCode(paramRoom.toUpperCase());
      setTab('join');
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) return;

    const resetPointer = () => {
      targetAuraOpacity.set(0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      pointerX.set(e.clientX);
      pointerY.set(e.clientY);
      targetAuraOpacity.set(1);
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    document.addEventListener('mouseleave', resetPointer);
    window.addEventListener('blur', resetPointer);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('mouseleave', resetPointer);
      window.removeEventListener('blur', resetPointer);
    };
  }, [pointerX, pointerY, targetAuraOpacity]);

  if (pendingStatus === 'pending') {
    return (
      <div className="min-h-screen bg-surface-container-lowest flex items-center justify-center p-6 relative overflow-hidden">
        <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_68%_58%_at_50%_42%,_rgba(39,78,64,0.16)_0%,_rgba(17,19,25,0.65)_55%,_#0b0e13_100%)]" />
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="relative z-10 w-full max-w-md bg-surface-container-low/95 border border-outline-variant/50 rounded-xl p-8 text-center shadow-[0_28px_72px_rgba(0,0,0,0.85)]"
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
    <div
      className="relative min-h-screen w-full text-on-surface overflow-x-hidden flex flex-col justify-between px-3 sm:px-5 lg:px-6 py-2.5 sm:py-3.5"
      style={{
        backgroundColor: '#0b0e13',
        backgroundImage:
          'radial-gradient(ellipse 68% 58% at 50% 42%, rgba(39, 78, 64, 0.16) 0%, rgba(17, 19, 25, 0.65) 55%, #0b0e13 100%)',
      }}
    >
      {/* Subtle Blurred Golden & Ember Cursor Aura on Dark Salon Background */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0" aria-hidden="true">
        <motion.div
          style={{ x: emberX, y: emberY, opacity: auraOpacity }}
          className="fixed top-0 left-0 will-change-transform"
        >
          <div
            className="w-[560px] h-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(217, 95, 38, 0.14) 0%, rgba(166, 52, 22, 0.06) 44%, transparent 74%)',
            }}
          />
        </motion.div>
        <motion.div
          style={{ x: goldX, y: goldY, opacity: auraOpacity }}
          className="fixed top-0 left-0 will-change-transform"
        >
          <div
            className="w-[420px] h-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
            style={{
              background:
                'radial-gradient(circle, rgba(242, 202, 80, 0.15) 0%, rgba(212, 175, 55, 0.06) 40%, transparent 72%)',
            }}
          />
        </motion.div>
      </div>

      <div className="relative z-10 w-full flex-1 flex flex-col justify-between gap-2">
        {/* Top Minimal Salon Header */}
        <header className="w-full flex items-center justify-between gap-3 z-20 flex-shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-surface-container-low/90 border border-outline-variant/80 flex items-center justify-center text-primary shrink-0 shadow-[0_2px_12px_rgba(242,202,80,0.18)]">
              <AntehausLogo className="w-5 h-5 sm:w-6 sm:h-6 text-primary" />
            </div>
            <div className="flex flex-col min-w-0">
              <h1 className="font-display-hero text-xl sm:text-2xl md:text-[30px] tracking-[2.5px] sm:tracking-[3.5px] text-primary uppercase leading-none font-semibold">
                ANTEHAUS
              </h1>
              <p className="font-label-fine text-[9px] sm:text-[10px] tracking-[1.3px] text-outline uppercase mt-0.5 truncate">
                PRIVATE SALON POKER • INVITE ONLY
              </p>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-container-low/90 border border-outline-variant/70 shrink-0 font-label-fine text-[10px] uppercase tracking-wider ${connected ? 'text-secondary' : 'text-error'
              }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${connected ? 'bg-secondary animate-pulse' : 'bg-error'}`}
              aria-hidden="true"
            />
            <span className="hidden xs:inline sm:inline">{connected ? 'Live' : 'Connecting'}</span>
          </div>
        </header>

        {/* Main Centerpiece: Luxury Oval Poker Table + Floating Entry Panel */}
        <main className="flex-1 flex flex-col items-center justify-center py-1 relative min-h-0">
          <div className="relative w-full flex flex-col items-center">
            {/* Outer Padded Charcoal Armrest Rail */}
            <div className="w-full rounded-[64px] sm:rounded-[110px] md:rounded-full p-2 sm:p-3 lg:p-3.5 bg-gradient-to-b from-surface-container-high to-surface-container-low border border-outline-variant/80 shadow-[0_24px_70px_rgba(0,0,0,0.85)] relative">
              {/* Thin Metallic Gold Inlay Trim */}
              <div
                className="w-full rounded-[56px] sm:rounded-[100px] md:rounded-full p-1 sm:p-1.5"
                style={{ border: '1px solid rgba(242, 202, 80, 0.16)' }}
              >
                {/* Matte Deep Felt Interior */}
                <div
                  className={`relative w-full min-h-[240px] sm:min-h-[280px] md:min-h-[305px] lg:min-h-[325px] rounded-[50px] sm:rounded-[92px] md:rounded-full bg-gradient-to-b ${FELT_GRADIENTS[feltTheme]} overflow-hidden flex flex-col items-center pt-3.5 sm:pt-4 md:pt-5 pb-20 sm:pb-24 md:pb-28 px-2 sm:px-8`}
                  style={{ boxShadow: 'inset 0 12px 36px rgba(0, 0, 0, 0.72)' }}
                >
                  {/* Warm Overhead Community Spotlight */}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(ellipse at 50% 35%, rgba(242, 202, 80, 0.14) 0%, rgba(242, 202, 80, 0.03) 45%, transparent 72%)',
                    }}
                  />

                  {/* Micro Dot-Grid Texture */}
                  <div
                    className="absolute inset-0 pointer-events-none opacity-[0.035]"
                    style={{
                      backgroundImage: 'radial-gradient(rgba(242, 202, 80, 0.9) 1px, transparent 1px)',
                      backgroundSize: '16px 16px',
                    }}
                    aria-hidden="true"
                  />

                  {/* Inset Hairline Gold Betting Track Border */}
                  <div
                    className="absolute inset-3 sm:inset-4 lg:inset-6 rounded-[40px] sm:rounded-[80px] md:rounded-full pointer-events-none"
                    style={{ border: '1px solid rgba(242, 202, 80, 0.12)' }}
                    aria-hidden="true"
                  />

                  {/* Centered Low-Opacity Gold Antehaus Watermark Emblem */}
                  <div
                    className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.06] text-primary"
                    aria-hidden="true"
                  >
                    <AntehausLogo className="w-28 h-28 sm:w-40 sm:h-40 lg:w-48 lg:h-48 text-primary" />
                  </div>

                  {/* Upper-Center Royal Flush Community Board Showcase */}
                  <div className="relative z-10 flex flex-col items-center gap-2 mt-0.5">
                    <div
                      className="grid grid-cols-5 gap-1.5 sm:gap-2.5 lg:gap-3 items-center justify-center"
                      aria-label="Royal Flush community cards showcase"
                    >
                      {ROYAL_FLUSH_CARDS.map((card, idx) => (
                        <HomescreenTiltCard key={card.code} card={card} index={idx} />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Floating Host / Player Entry Panel (Overlaid on Lower Table Half, Directly Below Royal Flush) */}
            <motion.section
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              aria-label="Private Salon Entry"
              className="relative z-20 -mt-20 sm:-mt-28 md:-mt-44 lg:-mt-48 w-full max-w-md rounded-xl bg-surface-container-low/92 backdrop-blur-xl border border-outline-variant/85 p-4"
              style={{
                boxShadow:
                  '0 28px 72px rgba(0, 0, 0, 0.78), 0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(242, 202, 80, 0.08)',
              }}
            >
              {(pendingStatus === 'rejected' || pendingStatus === 'kicked') && (
                <div className="mb-2.5 p-2 rounded-lg bg-error-container/60 border border-error/40 text-on-error-container text-xs">
                  {pendingStatus === 'rejected'
                    ? 'Your admission request was declined by the Host.'
                    : 'You were removed from the table by the Host.'}
                </div>
              )}

              {lastError && (
                <div className="mb-2.5 p-2 rounded-lg bg-error-container/60 border border-error/40 text-on-error-container text-xs">
                  {lastError}
                </div>
              )}

              {/* Segmented 2-Tab Switch */}
              <div
                role="tablist"
                aria-label="Salon entry mode"
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-surface-container-lowest border border-outline-variant/70 mb-3"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'create'}
                  onClick={() => setTab('create')}
                  className={`py-1.5 px-2 sm:px-3 rounded-md font-label-action text-[11px] uppercase tracking-wider transition-all ${tab === 'create'
                      ? 'bg-gradient-to-b from-primary to-primary-container text-on-primary font-bold shadow'
                      : 'text-on-surface-variant hover:text-primary'
                    }`}
                >
                  Host Private Room
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'join'}
                  onClick={() => setTab('join')}
                  className={`py-1.5 px-2 sm:px-3 rounded-md font-label-action text-[11px] uppercase tracking-wider transition-all ${tab === 'join'
                      ? 'bg-gradient-to-b from-primary to-primary-container text-on-primary font-bold shadow'
                      : 'text-on-surface-variant hover:text-primary'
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
                className="flex flex-col gap-2.5"
              >
                <div>
                  <label className="block font-label-fine text-[10px] uppercase tracking-widest text-on-surface-variant mb-1">
                    Display Name
                  </label>
                  <input
                    required
                    maxLength={24}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Enter your salon alias"
                    className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-3 py-2 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:border-primary"
                  />
                </div>

                {tab === 'join' ? (
                  <div>
                    <label className="block font-label-fine text-[10px] uppercase tracking-widest text-outline mb-1">
                      Room Invite Code
                    </label>
                    <input
                      required
                      maxLength={5}
                      value={roomCode}
                      onChange={(e) =>
                        setRoomCode(e.target.value.toUpperCase().replace(/[^2-9TJQKA]/g, ''))
                      }
                      placeholder="K7T2A"
                      className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-3 py-1.5 text-center text-lg font-stack-counter font-bold text-primary tracking-[0.35em] uppercase placeholder:text-outline/50 focus:outline-none focus:border-primary"
                    />
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2 sm:gap-2.5">
                    <div>
                      <label className="block font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider text-outline mb-1">
                        Small Blind
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={sb}
                        onChange={(e) => setSb(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-2 py-1.5 text-center text-base font-stack-counter font-bold text-primary tabular-nums focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider text-outline mb-1">
                        Big Blind
                      </label>
                      <input
                        type="number"
                        min={2}
                        value={bb}
                        onChange={(e) => setBb(Math.max(2, Number(e.target.value) || 2))}
                        className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-2 py-1.5 text-center text-base font-stack-counter font-bold text-primary tabular-nums focus:outline-none focus:border-primary"
                      />
                    </div>
                    <div>
                      <label className="block font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider text-outline mb-1">
                        Entry Stack
                      </label>
                      <input
                        type="number"
                        min={100}
                        step={100}
                        value={startingStack}
                        onChange={(e) =>
                          setStartingStack(Math.max(100, Number(e.target.value) || 100))
                        }
                        className="w-full bg-surface-container-lowest border border-outline-variant/75 rounded-lg px-2 py-1.5 text-center text-base font-stack-counter font-bold text-secondary tabular-nums focus:outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full mt-0.5 py-2.5 rounded-lg bg-gradient-to-b from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-[1.8px] font-bold shadow-[0_8px_24px_rgba(242,202,80,0.28)] hover:brightness-105 active:scale-[0.99] transition-all"
                >
                  {tab === 'create' ? 'OPEN PRIVATE TABLE' : 'KNOCK TO ENTER SALON'}
                </button>
              </form>
            </motion.section>
          </div>
        </main>

        {/* Subtle Salon Footer */}
        <footer className="w-full flex items-center justify-between gap-3 text-outline z-10 flex-shrink-0">
          <span className="font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider">
            PRIVATE SALON • 16 MODES
          </span>
          <span className="font-label-fine text-[9px] sm:text-[10px] uppercase tracking-wider">
            ENCRYPTED PRIVATE ROOMS
          </span>
        </footer>
      </div>
    </div>
  );
}
