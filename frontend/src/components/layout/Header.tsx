import { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { MaterialIcon } from '../shared/MaterialIcon';
import { AntehausLogo } from '../shared/AntehausLogo';

const MODE_LABELS: Record<string, string> = {
  holdem: "Texas Hold'em",
  elevator: 'Elevator Poker',
  haunted_holdem: "Haunted Hold'em",
  tictactoe: 'Tic-Tac-Toe',
  pineapple: 'Crazy Pineapple',
  double_pot: 'Double Pot',
  three_two_one: '3-2-1 Split',
  seven_card_double: '7 Card Double',
  hilo_holdem: "Hi-Lo Hold'em",
  pokerpatti: 'PokerPatti 3+2',
  poker21: 'Poker 21 (2+2)',
  omaha: 'Omaha (4-Card)',
  hilo_omaha: 'Hi-Lo Omaha',
  five55: '555 (3+2)',
  seven77: '777 (3+2)',
  nine99: '999 (3+2)',
  five_card_draw: '5 Card Draw',
  deuce_wild_draw: 'Deuce Wild Draw',
  joker_holdem: "Joker Hold'em",
  blackjack_mayhem: 'Blackjack Mayhem',
  roulette_flop: 'Roulette Flop',
  kill_card: 'Kill Card',
  good_bad_ugly: 'Good, Bad, Ugly',
  mega_draft: 'Mega Draft',
};

import { FeltTheme } from '../../store/types';

const FELT_OPTIONS: Array<{ id: FeltTheme; label: string; dotClass: string }> = [
  { id: 'emerald', label: 'Classic Emerald', dotClass: 'bg-[#163f31]' },
  { id: 'obsidian', label: 'Obsidian Velvet', dotClass: 'bg-[#232732]' },
  { id: 'burgundy', label: 'Burgundy VIP', dotClass: 'bg-[#4d1a24]' },
];

export function Header() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const muted = useGameStore((s) => s.muted);
  const toggleMuted = useGameStore((s) => s.toggleMuted);
  const feltTheme = useGameStore((s) => s.feltTheme);
  const setFeltTheme = useGameStore((s) => s.setFeltTheme);
  const setHostDrawerOpen = useGameStore((s) => s.setHostDrawerOpen);
  const setLedgerModalOpen = useGameStore((s) => s.setLedgerModalOpen);
  const activeHeaderPanel = useGameStore((s) => s.activeHeaderPanel);
  const setActiveHeaderPanel = useGameStore((s) => s.setActiveHeaderPanel);
  const pushToast = useGameStore((s) => s.pushToast);
  const timerKind = useGameStore((s) => s.timerKind);
  const { secondsLeft, progress: timerProgress } = useTimer();

  const { pauseGame, resumeGame, startHand, setAutoDeal } = useActions();
  const [copied, setCopied] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [holdingAuto, setHoldingAuto] = useState(false);
  const holdTimerRef = useRef<number | null>(null);
  const holdingAutoRef = useRef(false);
  const holdCompletedRef = useRef(false);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdingAutoRef.current = false;
    setHoldingAuto(false);
  }, []);

  useEffect(() => clearHoldTimer, [clearHoldTimer]);

  if (!room) return null;

  const isHost = Boolean(session && room.host_id === session.playerId);
  const isPaused = room.status === 'paused';
  const canPause =
    room.status === 'playing' ||
    room.status === 'rabbit_vote' ||
    room.status === 'mode_select' ||
    room.status === 'mode_announce';
  const canStartHand = room.status === 'waiting' || room.status === 'between_hands';
  const fundedSeatedCount = room.players.filter(
    (p) => (p.status === 'seated' || p.status === 'waiting_next_hand') && p.stack > 0 && !p.wants_sit_out
  ).length;
  const isAutoDeal = Boolean(room.auto_deal_enabled);
  const isAutoDealCounting = Boolean(canStartHand && isAutoDeal && timerKind === 'auto_deal');
  const showHostDealControl = isHost && (canStartHand || isAutoDeal);
  const isDealControlDisabled = !isAutoDeal && (!canStartHand || fundedSeatedCount < 2);
  const pendingCount = (room.pending_applicants?.length ?? 0) + (room.pending_rebuys?.length ?? 0);

  const copyInvite = () => {
    const inviteUrl = `${window.location.origin}/?room=${room.room_id}`;
    navigator.clipboard?.writeText(inviteUrl).catch(() => {});
    setCopied(true);
    pushToast(`Invite link copied for ${room.room_id}`, 'gold');
    setTimeout(() => setCopied(false), 1800);
  };

  const initials = (session?.displayName ?? 'PL')
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-surface-container-lowest/85 backdrop-blur-xl border-b border-outline-variant/40">
      <div className="h-12 w-full px-gutter flex items-center justify-between gap-space-md">
        <div className="flex items-center gap-1.5 md:gap-space-md min-w-0">
          <div className="flex items-center gap-1.5 md:gap-space-sm flex-shrink-0">
            <div className="w-6 h-6 md:w-7 md:h-7 rounded-lg bg-surface-container-lowest border border-primary/50 flex items-center justify-center shadow-[0_2px_10px_rgba(242,202,80,0.2)]">
              <AntehausLogo className="w-4 h-4 md:w-4.5 md:h-4.5 text-primary" />
            </div>
            <span className="hidden sm:inline font-headline-md text-title-table tracking-widest text-primary uppercase">
              Antehaus
            </span>
          </div>

          <div className="hidden sm:block h-4 w-px bg-outline-variant/60" />

          <div className="flex items-center bg-surface-container-low px-1.5 md:px-space-sm py-0.5 md:py-1 rounded gap-1 md:gap-space-xs border border-outline-variant/50">
            <span className="hidden sm:inline font-label-fine text-label-fine text-on-surface-variant uppercase tracking-wider">
              Room
            </span>
            <span className="font-label-action text-[10px] md:text-label-action text-primary font-semibold tracking-wider">
              {room.room_id}
            </span>
            <button
              type="button"
              onClick={copyInvite}
              title="Copy Invite Link"
              className="flex items-center text-outline hover:text-primary transition-colors ml-0.5"
            >
              <MaterialIcon name={copied ? 'check' : 'content_copy'} className="text-[13px] md:text-[15px]" />
            </button>
          </div>

          <div className="hidden md:flex items-center bg-secondary-container/40 px-space-sm py-1 rounded gap-space-xs border border-secondary/20">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isPaused ? 'bg-primary' : 'bg-secondary animate-pulse'
              }`}
            />
            <span className="font-label-fine text-label-fine text-secondary font-medium uppercase tracking-wider">
              {room.available_modes?.find((m) => m.name === room.game_mode)?.label ??
                MODE_LABELS[room.game_mode] ??
                room.game_mode}
              {room.game_mode === 'joker_holdem' ? ` (${room.settings.joker_count}J)` : ''} • Blinds{' '}
              {room.settings.small_blind}/{room.settings.big_blind}
            </span>
            {room.is_locked && (
              <MaterialIcon name="lock" className="text-[13px] text-primary ml-1" />
            )}
          </div>
        </div>

        <div className="flex items-center gap-1 md:gap-space-sm flex-shrink-0">
          <button
            type="button"
            onClick={() => {
              setThemeOpen(false);
              setActiveHeaderPanel(activeHeaderPanel === 'history' ? 'none' : 'history');
            }}
            title="Session Log"
            className={`h-7 px-1.5 md:h-8 md:px-2.5 flex items-center gap-1 rounded border transition-colors ${
              activeHeaderPanel === 'history'
                ? 'bg-primary text-on-primary border-primary font-bold'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border-outline-variant/30'
            }`}
          >
            <MaterialIcon name="history" className="text-[17px]" />
            <span className="hidden md:inline font-label-action text-label-action uppercase tracking-wider">
              Log
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setThemeOpen(false);
              setActiveHeaderPanel(activeHeaderPanel === 'chat' ? 'none' : 'chat');
            }}
            title="Table Chat"
            className={`h-7 w-7 md:h-8 md:w-8 flex items-center justify-center rounded border transition-colors ${
              activeHeaderPanel === 'chat'
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface border-outline-variant/30'
            }`}
          >
            <MaterialIcon name="chat_bubble" className="text-[16px]" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setActiveHeaderPanel('none');
                setThemeOpen((v) => !v);
              }}
              title="Felt Theme"
              className="h-7 px-1.5 md:h-8 md:px-2 flex items-center gap-1 rounded bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors border border-outline-variant/30"
            >
              <span
                className={`w-3 h-3 rounded-full border border-primary/60 ${
                  FELT_OPTIONS.find((f) => f.id === feltTheme)?.dotClass ?? 'bg-[#163f31]'
                }`}
              />
              <MaterialIcon name="palette" className="text-[15px] hidden sm:inline" />
            </button>
            {themeOpen && (
              <div className="absolute right-0 mt-1.5 w-44 rounded-xl bg-surface-container-lowest/95 backdrop-blur-xl border border-outline-variant/40 shadow-[0_14px_36px_rgba(0,0,0,0.9)] p-1.5 z-50 flex flex-col gap-1">
                {FELT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setFeltTheme(opt.id);
                      setThemeOpen(false);
                    }}
                    className={`w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 text-left text-xs font-label-action transition-colors ${
                      feltTheme === opt.id
                        ? 'bg-primary text-on-primary font-bold'
                        : 'hover:bg-surface-container text-on-surface-variant'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full border border-white/30 ${opt.dotClass}`} />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={toggleMuted}
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
            className="h-7 w-7 md:h-8 md:w-8 flex items-center justify-center rounded bg-surface-container hover:bg-surface-container-high text-on-surface-variant hover:text-on-surface transition-colors border border-outline-variant/30"
          >
            <MaterialIcon name={muted ? 'volume_off' : 'volume_up'} className="text-[18px]" />
          </button>

          {showHostDealControl && (
            <button
              type="button"
              disabled={isDealControlDisabled}
              title={
                isAutoDeal
                  ? canStartHand
                    ? 'Tap to deal now • Hold 3s to switch Auto-Deal OFF'
                    : 'Auto-Deal active • Hold 3s to switch OFF'
                  : 'Tap to deal now • Hold 3s for Auto-Deal (7s)'
              }
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                if (isDealControlDisabled) return;
                clearHoldTimer();
                holdCompletedRef.current = false;
                holdingAutoRef.current = true;
                setHoldingAuto(true);
                holdTimerRef.current = window.setTimeout(() => {
                  holdCompletedRef.current = true;
                  clearHoldTimer();
                  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate(35);
                  }
                  setAutoDeal(!isAutoDeal);
                }, 3000);
              }}
              onPointerUp={() => {
                const wasHolding = holdingAutoRef.current;
                clearHoldTimer();
                if (holdCompletedRef.current) {
                  holdCompletedRef.current = false;
                  return;
                }
                if (!wasHolding) return;
                if (canStartHand && fundedSeatedCount >= 2) {
                  startHand();
                } else if (isAutoDeal) {
                  pushToast('Hold 3s to turn Auto-Deal off', 'info');
                }
              }}
              onPointerLeave={clearHoldTimer}
              onPointerCancel={clearHoldTimer}
              onContextMenu={(e) => e.preventDefault()}
              onClick={(e) => {
                if (e.detail === 0 && canStartHand && fundedSeatedCount >= 2) {
                  startHand();
                }
              }}
              className={`relative overflow-hidden select-none touch-none h-8 px-space-sm flex items-center gap-space-xs rounded border font-label-action text-label-action transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                isAutoDeal
                  ? 'bg-emerald-950/90 text-secondary border-primary/60 shadow-[0_0_12px_rgba(242,202,80,0.22)] hover:border-primary'
                  : 'bg-secondary-container hover:bg-secondary text-secondary-fixed hover:text-on-secondary border-secondary/40'
              }`}
            >
              {/* 3s left-to-right animated fill & progress bar on hold */}
              <motion.span
                aria-hidden="true"
                initial={false}
                animate={{ scaleX: holdingAuto ? 1 : 0 }}
                transition={
                  holdingAuto
                    ? { duration: 3, ease: 'linear' }
                    : { duration: 0.14, ease: 'easeOut' }
                }
                style={{ transformOrigin: 'left center' }}
                className={`absolute inset-0 pointer-events-none ${
                  isAutoDeal
                    ? 'bg-gradient-to-r from-red-500/40 via-red-500/65 to-red-500/85'
                    : 'bg-gradient-to-r from-[#f2ca50]/45 via-[#f2ca50]/75 to-[#f2ca50]'
                }`}
              />
              <motion.span
                aria-hidden="true"
                initial={false}
                animate={{ scaleX: holdingAuto ? 1 : 0 }}
                transition={
                  holdingAuto
                    ? { duration: 3, ease: 'linear' }
                    : { duration: 0.14, ease: 'easeOut' }
                }
                style={{ transformOrigin: 'left center' }}
                className={`absolute bottom-0 left-0 right-0 h-[3px] pointer-events-none ${
                  isAutoDeal ? 'bg-red-400' : 'bg-[#ffe088]'
                }`}
              />

              {/* Subtle 7s auto-deal countdown progress bar */}
              {isAutoDealCounting && !holdingAuto && (
                <span
                  aria-hidden="true"
                  style={{ width: `${Math.round(timerProgress * 100)}%` }}
                  className="absolute bottom-0 left-0 h-[2px] bg-primary transition-[width] duration-100 pointer-events-none"
                />
              )}

              <MaterialIcon
                name={isAutoDeal ? 'autorenew' : 'playing_cards'}
                className={`relative z-10 text-[17px] ${
                  isAutoDealCounting && !holdingAuto ? 'animate-spin [animation-duration:4s]' : ''
                }`}
              />
              <span className="relative z-10 hidden sm:inline uppercase tracking-wider">
                {holdingAuto
                  ? isAutoDeal
                    ? 'Disabling...'
                    : 'Auto-Deal...'
                  : isAutoDeal
                    ? isAutoDealCounting
                      ? `Auto ${secondsLeft}s`
                      : 'Auto On'
                    : room.hand_number === 0
                      ? 'Deal Hand'
                      : 'Next Hand'}
              </span>
              {isAutoDeal && (
                <span className="relative z-10 sm:hidden font-stack-counter text-[10px] font-bold uppercase">
                  {holdingAuto ? '...' : isAutoDealCounting ? `${secondsLeft}s` : 'AUTO'}
                </span>
              )}
            </button>
          )}

          {!isHost && canStartHand && isAutoDeal && (
            <div className="h-7 md:h-8 px-2 flex items-center gap-1 rounded bg-surface-container border border-primary/40 font-label-fine text-[10px] text-primary">
              <MaterialIcon
                name="autorenew"
                className={`text-[15px] ${isAutoDealCounting ? 'animate-spin [animation-duration:4s]' : ''}`}
              />
              <span className="hidden sm:inline uppercase tracking-wider">
                {isAutoDealCounting ? `Auto-Deal ${secondsLeft}s` : 'Auto-Deal'}
              </span>
              <span className="sm:hidden font-stack-counter font-bold">
                {isAutoDealCounting ? `${secondsLeft}s` : 'AUTO'}
              </span>
            </div>
          )}

          {isHost && (canPause || isPaused) && (
            <button
              type="button"
              onClick={isPaused ? resumeGame : pauseGame}
              className={`h-8 px-space-sm flex items-center gap-space-xs rounded border font-label-action text-label-action transition-all ${
                isPaused
                  ? 'bg-secondary-container text-secondary-fixed border-secondary hover:bg-secondary hover:text-on-secondary'
                  : 'bg-surface-container-high hover:bg-surface-bright text-primary border-primary/40'
              }`}
            >
              <MaterialIcon
                name={isPaused ? 'play_circle' : 'pause_circle'}
                className="text-[18px]"
              />
              <span className="hidden sm:inline uppercase tracking-wider">
                {isPaused ? 'Resume Table' : 'Pause Table'}
              </span>
            </button>
          )}

          {isHost && (
            <button
              type="button"
              onClick={() => setHostDrawerOpen(true)}
              className="relative h-8 px-space-sm flex items-center gap-space-xs rounded bg-primary-container text-on-primary font-label-action text-label-action font-semibold hover:bg-primary transition-all border border-primary"
            >
              <MaterialIcon name="crown" className="text-[18px]" />
              <span className="hidden sm:inline uppercase tracking-wider">Host Controls</span>
              {pendingCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-error-container text-on-error-container border border-error/50 font-label-fine text-[10px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                  {pendingCount}
                </span>
              )}
            </button>
          )}

          <div className="hidden sm:block h-4 w-px bg-outline-variant/60 ml-0.5" />
          <button
            type="button"
            onClick={() => setLedgerModalOpen(true)}
            title="View Session Ledger"
            className="w-7 h-7 md:w-8 md:h-8 rounded-full bg-surface-container-high hover:bg-surface-bright flex items-center justify-center ring-1 ring-primary/40 hover:ring-primary font-label-action text-[10px] md:text-xs text-primary font-bold transition-all"
          >
            {initials}
          </button>
        </div>
      </div>
    </header>
  );
}

