import { useCallback } from 'react';
import { wsClient } from '../ws/client';
import { GameModeName, RoomSettings } from '../store/types';
import { useGameStore } from '../store/useGameStore';

export function useActions() {
  const setMyRabbitVote = useGameStore((s) => s.setMyRabbitVote);

  const sendBetAction = useCallback(
    (action: 'fold' | 'check' | 'call' | 'raise' | 'all_in', amount?: number) => {
      wsClient.send('player:action', { action, amount });
    },
    []
  );

  const submitDiscard = useCallback((cardIndex: number) => {
    wsClient.send('player:discard', { card_index: cardIndex });
  }, []);

  const submitPartition = useCallback((tpIndices: number[], heIndices: number[]) => {
    wsClient.send('player:partition', { tp_indices: tpIndices, he_indices: heIndices });
  }, []);

  const updatePartitionDraft = useCallback((tpIndices: number[], heIndices: number[]) => {
    wsClient.send('player:partition_draft', { tp_indices: tpIndices, he_indices: heIndices });
  }, []);

  const submitPartition321 = useCallback((groups: number[][]) => {
    wsClient.send('player:partition', { groups });
  }, []);

  const updatePartition321Draft = useCallback((groups: number[][]) => {
    wsClient.send('player:partition_draft', { groups });
  }, []);

  const submitDraw = useCallback((discardIndices: number[]) => {
    wsClient.send('player:draw', { discard_indices: discardIndices });
  }, []);

  const submitBlackjackAction = useCallback((action: 'hit' | 'stand') => {
    wsClient.send('player:blackjack_action', { action });
  }, []);

  const submitRouletteSuit = useCallback((suit: 's' | 'h' | 'd' | 'c') => {
    wsClient.send('player:roulette_suit', { suit });
  }, []);

  const selectKillCard = useCallback((rank: number) => {
    wsClient.send('player:select_kill_card', { rank });
  }, []);

  const submitMegaBid = useCallback((amount: number) => {
    wsClient.send('player:mega_bid', { amount });
  }, []);

  const submitMegaPick = useCallback((slotIndex: number) => {
    wsClient.send('player:mega_pick', { slot_index: slotIndex });
  }, []);

  const voteRabbit = useCallback(
    (vote: boolean) => {
      setMyRabbitVote(vote);
      wsClient.send('vote:rabbit', { vote });
    },
    [setMyRabbitVote]
  );

  const requestRebuy = useCallback((amount: number) => {
    wsClient.send('player:request_rebuy', { amount });
  }, []);

  const sendChips = useCallback((targetPlayerId: string, amount: number) => {
    wsClient.send('player:send_chips', { target_player_id: targetPlayerId, amount });
  }, []);

  const showCards = useCallback(() => {
    wsClient.send('player:show_cards', {});
  }, []);

  const teaseCards = useCallback((cardCodes: string[]) => {
    wsClient.send('player:tease_cards', { card_codes: cardCodes });
  }, []);

  const toggleSitOut = useCallback((sittingOut: boolean) => {
    wsClient.send('player:sit_out', { sitting_out: sittingOut });
  }, []);

  const selectModeForHand = useCallback((mode: GameModeName) => {
    wsClient.send('player:select_mode', { mode });
  }, []);

  const castModePollVote = useCallback((mode: GameModeName) => {
    wsClient.send('player:poll_vote', { mode });
  }, []);

  const respondBalanceProposal = useCallback((accept: boolean) => {
    wsClient.send('player:respond_balance', { accept });
  }, []);

  const sendChat = useCallback((text: string) => {
    wsClient.send('chat:send', { text });
  }, []);

  // Host controls
  const approvePlayer = useCallback((playerId: string, buyInAmount: number) => {
    wsClient.send('host:approve', { player_id: playerId, buy_in_amount: buyInAmount });
  }, []);

  const rejectPlayer = useCallback((playerId: string) => {
    wsClient.send('host:reject', { player_id: playerId });
  }, []);

  // Guardrail #4: Distinct rebuy approval/rejection events
  const approveRebuy = useCallback((playerId: string, amount: number) => {
    wsClient.send('host:approve_rebuy', { player_id: playerId, amount });
  }, []);

  const rejectRebuy = useCallback((playerId: string) => {
    wsClient.send('host:reject_rebuy', { player_id: playerId });
  }, []);

  const kickPlayer = useCallback((playerId: string) => {
    wsClient.send('host:kick', { player_id: playerId });
  }, []);

  const setPlayerSitOut = useCallback((playerId: string, sittingOut: boolean) => {
    wsClient.send('host:sit_out_player', { player_id: playerId, sitting_out: sittingOut });
  }, []);

  const pauseGame = useCallback(() => wsClient.send('host:pause', {}), []);
  const resumeGame = useCallback(() => wsClient.send('host:resume', {}), []);
  const startHand = useCallback(() => wsClient.send('host:start_hand', {}), []);
  const setAutoDeal = useCallback((enabled: boolean) => {
    wsClient.send('host:set_auto_deal', { enabled });
  }, []);

  const setMode = useCallback((mode: GameModeName) => {
    wsClient.send('host:set_mode', { mode });
  }, []);

  const updateSettings = useCallback((settings: Partial<RoomSettings>) => {
    wsClient.send('host:update_settings', { settings });
  }, []);

  const lockRoom = useCallback((locked: boolean) => {
    wsClient.send('host:lock_room', { locked });
  }, []);

  const adjustStack = useCallback((playerId: string, delta: number) => {
    wsClient.send('host:adjust_stack', { player_id: playerId, delta });
  }, []);

  const proposeExactBalance = useCallback((playerId: string, targetBalance: number) => {
    wsClient.send('host:propose_balance', { player_id: playerId, target_balance: targetBalance });
  }, []);

  return {
    sendBetAction,
    submitDiscard,
    submitPartition,
    updatePartitionDraft,
    submitPartition321,
    updatePartition321Draft,
    submitDraw,
    submitBlackjackAction,
    submitRouletteSuit,
    selectKillCard,
    submitMegaBid,
    submitMegaPick,
    voteRabbit,
    requestRebuy,
    sendChips,
    showCards,
    teaseCards,
    toggleSitOut,
    selectModeForHand,
    castModePollVote,
    respondBalanceProposal,
    sendChat,
    approvePlayer,
    rejectPlayer,
    approveRebuy,
    rejectRebuy,
    kickPlayer,
    setPlayerSitOut,
    pauseGame,
    resumeGame,
    startHand,
    setAutoDeal,
    setMode,
    updateSettings,
    lockRoom,
    adjustStack,
    proposeExactBalance,
  };
}

