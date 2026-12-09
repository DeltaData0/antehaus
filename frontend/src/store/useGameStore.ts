import { create } from 'zustand';
import {
  Card,
  ChatMessage,
  FeltTheme,
  KnockApplicant,
  RebuyApplicant,
  RoomProjection,
  SessionCredentials,
  TimerKind,
  ToastNotice,
} from './types';
import { clearStoredSession, loadStoredSession, saveStoredSession } from '../ws/protocol';

const FELT_STORAGE_KEY = 'antehaus_felt_theme';

function loadInitialFeltTheme(): FeltTheme {
  try {
    const saved = localStorage.getItem(FELT_STORAGE_KEY);
    if (saved === 'emerald' || saved === 'obsidian' || saved === 'burgundy') {
      return saved;
    }
  } catch {
    // ignore storage errors
  }
  return 'emerald';
}

export interface SeatBadge {
  label: string;
  tone: 'gold' | 'emerald' | 'error' | 'neutral';
  sticky?: boolean;
}

export interface ChipFlightItem {
  id: string;
  fromId: string; // player_id or 'pot'
  toId: string; // 'pot' or player_id
  amount: number;
}

export type PreActionChoice = 'none' | 'fold' | 'check' | 'call_exact' | 'auto_stand';
export type HeaderPanel = 'none' | 'history' | 'chat';

interface GameStoreState {
  connected: boolean;
  reconnecting: boolean;
  session: SessionCredentials | null;
  pendingStatus: 'none' | 'pending' | 'rejected' | 'kicked';
  room: RoomProjection | null;
  myCards: Card[];

  // Synced timer snapshot
  timerKind: TimerKind | null;
  timerRemainingMs: number;
  timerTotalMs: number;
  timerTargetPlayerId: string | null;
  timerSyncedAt: number;
  isPaused: boolean;

  // UI state
  hostDrawerOpen: boolean;
  activeHeaderPanel: HeaderPanel;
  rebuyModalOpen: boolean;
  ledgerModalOpen: boolean;
  modesModalOpen: boolean;
  feltTheme: FeltTheme;
  muted: boolean;
  myRabbitVote: boolean | null;
  chatMessages: ChatMessage[];
  toasts: ToastNotice[];
  lastError: string | null;
  seatBadges: Record<string, SeatBadge>;
  chipFlights: ChipFlightItem[];
  preAction: PreActionChoice;
  preActionCallAmount: number | null;

  // Actions
  setConnected: (connected: boolean, reconnecting?: boolean) => void;
  setSession: (session: SessionCredentials | null) => void;
  setPendingStatus: (status: 'none' | 'pending' | 'rejected' | 'kicked') => void;
  applyRoomState: (room: RoomProjection) => void;
  setMyCards: (cards: Card[]) => void;
  setTimerSnapshot: (
    kind: TimerKind | null,
    remainingMs: number,
    totalMs: number,
    targetPlayerId: string | null,
    paused: boolean
  ) => void;
  setPaused: (paused: boolean, remainingMs?: number, kind?: TimerKind | null) => void;
  setHostDrawerOpen: (open: boolean) => void;
  setActiveHeaderPanel: (panel: HeaderPanel) => void;
  setRebuyModalOpen: (open: boolean) => void;
  setLedgerModalOpen: (open: boolean) => void;
  setModesModalOpen: (open: boolean) => void;
  setFeltTheme: (theme: FeltTheme) => void;
  toggleMuted: () => void;
  setMyRabbitVote: (vote: boolean | null) => void;
  addChatMessage: (msg: ChatMessage) => void;
  pushToast: (message: string, kind?: 'info' | 'gold' | 'error') => void;
  dismissToast: (id: string) => void;
  setError: (err: string | null) => void;
  setSeatBadge: (playerId: string, badge: SeatBadge) => void;
  clearSeatBadges: (keepSticky?: boolean) => void;
  enqueueChipFlights: (items: Array<{ fromId: string; toId: string; amount: number }>) => void;
  removeChipFlight: (id: string) => void;
  setPreAction: (choice: PreActionChoice, callAmount?: number | null) => void;
  resetAll: () => void;
}

const initialSession = loadStoredSession();

export const useGameStore = create<GameStoreState>((set, get) => ({
  connected: false,
  reconnecting: false,
  session: initialSession,
  pendingStatus: 'none',
  room: null,
  myCards: [],

  timerKind: null,
  timerRemainingMs: 0,
  timerTotalMs: 0,
  timerTargetPlayerId: null,
  timerSyncedAt: Date.now(),
  isPaused: false,

  hostDrawerOpen: false,
  activeHeaderPanel: 'none',
  rebuyModalOpen: false,
  ledgerModalOpen: false,
  modesModalOpen: false,
  feltTheme: loadInitialFeltTheme(),
  muted: false,
  myRabbitVote: null,
  chatMessages: [],
  toasts: [],
  lastError: null,
  seatBadges: {},
  chipFlights: [],
  preAction: 'none',
  preActionCallAmount: null,

  setConnected: (connected, reconnecting = false) => set({ connected, reconnecting }),

  setSession: (session) => {
    if (session) {
      saveStoredSession(session);
    } else {
      clearStoredSession();
    }
    set({ session });
  },

  setPendingStatus: (pendingStatus) => set({ pendingStatus }),

  applyRoomState: (room) => {
    const prevRoom = get().room;
    const currentSession = get().session;
    const myPlayer = currentSession
      ? room.players.find((p) => p.player_id === currentSession.playerId)
      : undefined;

    const myCards = myPlayer?.hole_cards ?? get().myCards;
    const nextPending =
      myPlayer && myPlayer.seat_index !== null
        ? 'none'
        : get().pendingStatus;

    const sameHand =
      prevRoom?.hand && room.hand && prevRoom.hand.hand_number === room.hand.hand_number;
    const phaseChanged = Boolean(sameHand && prevRoom?.hand?.phase !== room.hand?.phase);
    const newHand = Boolean(room.hand && (!prevRoom?.hand || prevRoom.hand.hand_number !== room.hand.hand_number));

    let nextBadges = get().seatBadges;
    if (newHand || !room.hand) {
      nextBadges = {};
    } else if (phaseChanged) {
      nextBadges = Object.fromEntries(
        Object.entries(nextBadges).filter(([, b]) => b.sticky)
      );
    }

    const queuedFlights: Array<{ fromId: string; toId: string; amount: number }> = [];
    if (phaseChanged && prevRoom) {
      const anySwept = prevRoom.players.some(
        (prevP) =>
          prevP.current_bet > 0 &&
          (room.players.find((np) => np.player_id === prevP.player_id)?.current_bet ?? 0) === 0
      );
      if (anySwept) {
        for (const prevP of prevRoom.players) {
          if (prevP.current_bet > 0) {
            queuedFlights.push({
              fromId: prevP.player_id,
              toId: 'pot',
              amount: prevP.current_bet,
            });
          }
        }
      }
    }

    if (
      room.hand?.phase === 'reveal' &&
      room.hand.current_reveal_stage &&
      (prevRoom?.hand?.phase !== 'reveal' ||
        prevRoom?.hand?.reveal_stage_index !== room.hand.reveal_stage_index)
    ) {
      for (const [pid, amt] of Object.entries(room.hand.current_reveal_stage.payouts)) {
        if (amt > 0) {
          queuedFlights.push({ fromId: 'pot', toId: pid, amount: amt });
        }
      }
    } else if (
      room.hand?.phase === 'showdown' &&
      room.hand.showdown_result &&
      prevRoom?.hand?.phase !== 'showdown' &&
      prevRoom?.hand?.phase !== 'reveal'
    ) {
      for (const [pid, amt] of Object.entries(room.hand.showdown_result.total_payouts)) {
        if (amt > 0) {
          queuedFlights.push({ fromId: 'pot', toId: pid, amount: amt });
        }
      }
    }

    let nextPreAction = get().preAction;
    if (
      newHand ||
      phaseChanged ||
      !room.hand ||
      room.status !== 'playing' ||
      myPlayer?.status === 'folded' ||
      myPlayer?.status === 'sitting_out'
    ) {
      nextPreAction = 'none';
    }

    set({
      room,
      myCards: room.hand ? (myPlayer?.hole_cards ?? []) : [],
      pendingStatus: nextPending,
      isPaused: room.status === 'paused',
      timerKind: room.timer.kind,
      timerRemainingMs: room.timer.remaining_ms,
      timerTotalMs: room.timer.total_ms,
      timerTargetPlayerId: room.timer.target_player_id,
      timerSyncedAt: Date.now(),
      myRabbitVote: room.status === 'rabbit_vote' ? get().myRabbitVote : null,
      seatBadges: nextBadges,
      preAction: nextPreAction,
    });

    if (queuedFlights.length > 0) {
      get().enqueueChipFlights(queuedFlights);
    }
  },

  setMyCards: (myCards) => set({ myCards }),

  setTimerSnapshot: (timerKind, timerRemainingMs, timerTotalMs, timerTargetPlayerId, paused) =>
    set({
      timerKind,
      timerRemainingMs,
      timerTotalMs,
      timerTargetPlayerId,
      timerSyncedAt: Date.now(),
      isPaused: paused,
    }),

  setPaused: (isPaused, remainingMs, kind) =>
    set((state) => ({
      isPaused,
      timerRemainingMs: remainingMs !== undefined ? remainingMs : state.timerRemainingMs,
      timerKind: kind !== undefined ? kind : state.timerKind,
      timerSyncedAt: Date.now(),
    })),

  setHostDrawerOpen: (hostDrawerOpen) => set({ hostDrawerOpen }),
  setActiveHeaderPanel: (activeHeaderPanel) => set({ activeHeaderPanel }),
  setRebuyModalOpen: (rebuyModalOpen) => set({ rebuyModalOpen }),
  setLedgerModalOpen: (ledgerModalOpen) => set({ ledgerModalOpen }),
  setModesModalOpen: (modesModalOpen) => set({ modesModalOpen }),
  setFeltTheme: (feltTheme) => {
    try {
      localStorage.setItem(FELT_STORAGE_KEY, feltTheme);
    } catch {
      // ignore storage errors
    }
    set({ feltTheme });
  },
  toggleMuted: () => set((s) => ({ muted: !s.muted })),
  setMyRabbitVote: (myRabbitVote) => set({ myRabbitVote }),

  addChatMessage: (msg) =>
    set((s) => ({ chatMessages: [...s.chatMessages.slice(-49), msg] })),

  pushToast: (message, kind = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, message, kind }] }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4000);
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setError: (lastError) => set({ lastError }),

  setSeatBadge: (playerId, badge) =>
    set((s) => ({ seatBadges: { ...s.seatBadges, [playerId]: badge } })),

  clearSeatBadges: (keepSticky = true) =>
    set((s) => ({
      seatBadges: keepSticky
        ? Object.fromEntries(Object.entries(s.seatBadges).filter(([, b]) => b.sticky))
        : {},
    })),

  enqueueChipFlights: (items) => {
    const stamped = items.map((item, idx) => ({
      ...item,
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    set((s) => ({ chipFlights: [...s.chipFlights.slice(-16), ...stamped] }));
  },

  removeChipFlight: (id) =>
    set((s) => ({ chipFlights: s.chipFlights.filter((f) => f.id !== id) })),

  setPreAction: (preAction, callAmount = null) =>
    set({
      preAction,
      preActionCallAmount: preAction === 'call_exact' ? callAmount : null,
    }),

  resetAll: () => {
    clearStoredSession();
    set({
      session: null,
      pendingStatus: 'none',
      room: null,
      myCards: [],
      hostDrawerOpen: false,
      activeHeaderPanel: 'none',
      rebuyModalOpen: false,
      isPaused: false,
      myRabbitVote: null,
      lastError: null,
      seatBadges: {},
      chipFlights: [],
      preAction: 'none',
      preActionCallAmount: null,
    });
  },
}));

export function selectIsHost(): boolean {
  const { room, session } = useGameStore.getState();
  return Boolean(room && session && room.host_id === session.playerId);
}

export function selectPendingKnocks(room: RoomProjection | null): KnockApplicant[] {
  return room?.pending_applicants ?? [];
}

export function selectPendingRebuys(room: RoomProjection | null): RebuyApplicant[] {
  return room?.pending_rebuys ?? [];
}

