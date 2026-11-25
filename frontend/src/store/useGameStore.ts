import { create } from 'zustand';
import {
  Card,
  ChatMessage,
  KnockApplicant,
  RebuyApplicant,
  RoomProjection,
  SessionCredentials,
  TimerKind,
  ToastNotice,
} from './types';
import { clearStoredSession, loadStoredSession, saveStoredSession } from '../ws/protocol';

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
  logDrawerOpen: boolean;
  rebuyModalOpen: boolean;
  muted: boolean;
  myRabbitVote: boolean | null;
  chatMessages: ChatMessage[];
  toasts: ToastNotice[];
  lastError: string | null;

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
  setLogDrawerOpen: (open: boolean) => void;
  setRebuyModalOpen: (open: boolean) => void;
  toggleMuted: () => void;
  setMyRabbitVote: (vote: boolean | null) => void;
  addChatMessage: (msg: ChatMessage) => void;
  pushToast: (message: string, kind?: 'info' | 'gold' | 'error') => void;
  dismissToast: (id: string) => void;
  setError: (err: string | null) => void;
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
  logDrawerOpen: false,
  rebuyModalOpen: false,
  muted: false,
  myRabbitVote: null,
  chatMessages: [],
  toasts: [],
  lastError: null,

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
    const currentSession = get().session;
    const myPlayer = currentSession
      ? room.players.find((p) => p.player_id === currentSession.playerId)
      : undefined;

    const myCards = myPlayer?.hole_cards ?? get().myCards;
    const nextPending =
      myPlayer && myPlayer.seat_index !== null
        ? 'none'
        : get().pendingStatus;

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
    });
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
  setLogDrawerOpen: (logDrawerOpen) => set({ logDrawerOpen }),
  setRebuyModalOpen: (rebuyModalOpen) => set({ rebuyModalOpen }),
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

  resetAll: () => {
    clearStoredSession();
    set({
      session: null,
      pendingStatus: 'none',
      room: null,
      myCards: [],
      hostDrawerOpen: false,
      logDrawerOpen: false,
      rebuyModalOpen: false,
      isPaused: false,
      myRabbitVote: null,
      lastError: null,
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

