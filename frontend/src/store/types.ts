export type Suit = 's' | 'h' | 'd' | 'c' | 'j' | 'w';

export interface Card {
  rank: number; // 2..14 (14=A), 15=Joker
  suit: Suit;
  code: string;
  is_joker?: boolean;
  is_wild_ace?: boolean;
}

export type PlayerStatus =
  | 'pending'
  | 'waiting_next_hand'
  | 'seated'
  | 'sitting_out'
  | 'folded'
  | 'all_in';

export type RoomStatus =
  | 'waiting'
  | 'playing'
  | 'paused'
  | 'rabbit_vote'
  | 'between_hands'
  | 'mode_select'
  | 'mode_announce'
  | 'kill_card_select';

export type GameModeName =
  | 'holdem'
  | 'elevator'
  | 'haunted_holdem'
  | 'tictactoe'
  | 'pineapple'
  | 'double_pot'
  | 'three_two_one'
  | 'seven_card_double'
  | 'hilo_holdem'
  | 'pokerpatti'
  | 'poker21'
  | 'omaha'
  | 'hilo_omaha'
  | 'five55'
  | 'seven77'
  | 'nine99'
  | 'five_card_draw'
  | 'deuce_wild_draw'
  | 'joker_holdem'
  | 'blackjack_mayhem'
  | 'roulette_flop'
  | 'kill_card'
  | 'good_bad_ugly'
  | 'mega_draft';

export type FeltTheme = 'emerald' | 'obsidian' | 'burgundy';

export type ModeSelectionPolicy = 'host' | 'random' | 'dealer' | 'winner' | 'polling';

export interface ModeMeta {
  name: GameModeName;
  label: string;
  category: string;
  tag: string;
  description: string;
  max_players_limit: number | null;
}

export interface CategoryMeta {
  id: string;
  label: string;
}

export interface ModeSelectionState {
  policy?: ModeSelectionPolicy;
  selector_id?: string | null;
  selector_name?: string | null;
  options?: GameModeName[];
  votes?: Record<string, GameModeName>;
  voter_ids?: string[];
  announced_mode?: GameModeName;
  label?: string;
  category?: string;
  tag?: string;
}

export type TimerKind =
  | 'turn'
  | 'discard'
  | 'partition'
  | 'draw'
  | 'blackjack_hit'
  | 'reveal'
  | 'rabbit_vote'
  | 'mode_select'
  | 'mode_announce'
  | 'kill_card_select'
  | 'roulette_suit'
  | 'roulette_reveal'
  | 'elevator_swap'
  | 'mega_auction'
  | 'mega_leaderboard'
  | 'mega_draft'
  | 'auto_deal';

export interface RoomSettings {
  small_blind: number;
  big_blind: number;
  ante: number;
  entry_stack: number;
  turn_timer_seconds: number;
  discard_timer_seconds: number;
  partition_timer_seconds: number;
  draw_timer_seconds: number;
  joker_count: number;
  rabbit_vote_seconds: number;
  mode_select_seconds: number;
  mode_selection_policy: ModeSelectionPolicy;
  mode_category_filter: string;
  max_players: number;
  rabbit_hunting_enabled: boolean;
  rabbit_vote_threshold: number;
  bounty_72o_enabled?: boolean;
  bounty_72o_bb?: number;
  duplicate_card_enabled?: boolean;
  wild_ace_enabled?: boolean;
}

export interface LedgerEntry {
  player_id: string;
  display_name: string;
  seat_index: number | null;
  total_buy_in: number;
  current_stack: number;
  left?: boolean;
  left_at_hand?: number;
  is_host?: boolean;
}

export interface PlayerProjection {
  player_id: string;
  display_name: string;
  seat_index: number | null;
  stack: number;
  total_buy_in?: number;
  pending_stack_delta: number;
  status: PlayerStatus;
  card_count: number;
  current_bet: number;
  total_hand_bet: number;
  is_host: boolean;
  connected: boolean;
  wants_sit_out: boolean;
  paid_first_sitout_blind?: boolean;
  pending_rebuy_request: number | null;
  pending_balance_proposal?: number | null;
  has_acted_intermediate: boolean;
  chosen_suit?: 's' | 'h' | 'd' | 'c' | null;
  teased_cards?: Card[];
  hole_cards?: Card[];
  tp_hand?: Card[];
  he_hand?: Card[];
  split_hands?: Card[][];
}

export interface SidePot {
  amount: number;
  eligible_player_ids: string[];
}

export interface TurnInfo {
  valid_actions: Array<'fold' | 'check' | 'call' | 'raise' | 'all_in'>;
  to_call: number;
  can_raise: boolean;
  min_raise: number;
  max_raise: number;
}

export interface PotResult {
  pot_index: number;
  name: string;
  amount: number;
  winners: string[];
  payouts: Record<string, number>;
  winning_desc?: string;
  tp_winners?: string[];
  he_winners?: string[];
  tp_desc?: string;
  he_desc?: string;
  scooped?: boolean;
  board_winners?: string[][];
  board_descs?: string[];
}

export interface RevealStage {
  stage_index: number;
  key: string;
  title: string;
  board_index: number | null;
  winners: string[];
  winning_desc: string;
  winning_card_codes: string[];
  payouts: Record<string, number>;
  pot_breakdown: Array<{
    pot_name: string;
    amount: number;
    winners: string[];
    desc: string;
  }>;
}

export interface ShowdownPayload {
  mode: GameModeName;
  uncontested?: boolean;
  pot_results: PotResult[];
  total_payouts: Record<string, number>;
  winners: string[];
  reveal_stages?: RevealStage[];
  revealed_hands: Record<
    string,
    {
      cards: Card[];
      holdem_desc?: string;
      tp_hand?: Card[];
      he_hand?: Card[];
      split_hands?: Card[][];
      tp_desc?: string;
      he_desc?: string;
    }
  >;
}

export interface RabbitVoteSummary {
  yes_count: number;
  no_count: number;
  total_voters: number;
  required_yes: number;
  resolved: boolean;
  passed: boolean | null;
  eligible_voter_ids?: string[];
}

export interface BlackjackInfo {
  total: number;
  desc: string;
  is_21: boolean;
  can_hit: boolean;
}

export interface RoulettePlayerResult {
  suit: 's' | 'h' | 'd' | 'c';
  matches: number;
  outcome: 'fold_penalty' | 'safe' | 'bounty_win' | 'flush_win';
  pot_paid: number;
  bounty_delta: number;
}

export interface RouletteInfo {
  my_suit: 's' | 'h' | 'd' | 'c' | null;
  votes_revealed: boolean;
  votes: Record<string, 's' | 'h' | 'd' | 'c'>;
  revealed_count: number;
  results: Record<string, RoulettePlayerResult> | null;
}

export interface KillSelectionState {
  dealer_id: string;
  dealer_name: string;
  ranks: number[];
}

export interface BettingInfo {
  current_bet: number;
  my_to_call: number;
}

export interface ElevatorHistoryEntry {
  street: string;
  dropped: Card;
  replacement: Card;
}

export interface ElevatorInfo {
  pending: boolean;
  street: string | null;
  dropped_idx: number | null;
  dropped_card: Card | null;
  history: ElevatorHistoryEntry[];
}

export interface HauntedCardEntry {
  card: Card;
  owner_name: string;
}

export interface GbuCardSlot {
  role: 'good' | 'bad' | 'ugly';
  card: Card | null;
}

export interface GbuInfo {
  revealed: number;
  cards: GbuCardSlot[];
  bad_overrides_good?: boolean;
  ugly_eliminated_names?: string[];
}

export interface MegaLeaderboardRow {
  rank: number;
  player_id: string;
  display_name: string;
  bid: number;
  role: string;
  delta: number;
  in_tiebreak?: boolean;
}

export interface MegaDraftPoolSlot {
  slot: number;
  card: Card | null;
  taken: boolean;
}

export interface MegaInfo {
  subphase: 'auction' | 'tiebreak' | 'leaderboard' | 'draft';
  my_bid_submitted: boolean;
  my_cumulative_bid: number;
  can_bid: boolean;
  min_bid: number;
  max_bid: number;
  submitted_player_ids: string[];
  active_bidder_ids: string[];
  tied_player_ids: string[];
  leaderboard: MegaLeaderboardRow[];
  pot_fallback: boolean;
  draft_round: number;
  draft_order: string[];
  active_drafter_id: string | null;
  draft_pool: MegaDraftPoolSlot[];
}

export interface HandProjection {
  hand_number: number;
  mode: GameModeName;
  phase: string;
  community_cards: Card[];
  community_boards?: Card[][];
  pot_total: number;
  side_pots: SidePot[];
  active_player_id: string | null;
  turn_info: TurnInfo | null;
  betting_info?: BettingInfo | null;
  blackjack_info?: BlackjackInfo | null;
  kill_rank?: number | null;
  elevator_info?: ElevatorInfo | null;
  haunted_cards?: HauntedCardEntry[];
  gbu_info?: GbuInfo | null;
  mega_info?: MegaInfo | null;
  roulette_info?: RouletteInfo | null;
  hero_hint: string | null;
  showdown_result: ShowdownPayload | null;
  reveal_stage_index?: number | null;
  current_reveal_stage?: RevealStage | null;
  rabbit_vote: RabbitVoteSummary | null;
  rabbit_revealed_cards: Card[];
  rabbit_revealed_boards?: Card[][];
}

export interface TimerState {
  kind: TimerKind | null;
  remaining_ms: number;
  total_ms: number;
  target_player_id: string | null;
  paused: boolean;
}

export interface KnockApplicant {
  player_id: string;
  display_name: string;
}

export interface RebuyApplicant {
  player_id: string;
  display_name: string;
  seat_index: number | null;
  amount: number;
  current_stack: number;
}

export interface RoomProjection {
  room_id: string;
  host_id: string;
  status: RoomStatus;
  is_locked: boolean;
  auto_deal_enabled?: boolean;
  game_mode: GameModeName;
  next_game_mode: GameModeName | null;
  hand_number: number;
  dealer_seat: number;
  settings: RoomSettings;
  pending_settings: RoomSettings | null;
  players: PlayerProjection[];
  ledger?: LedgerEntry[];
  timer: TimerState;
  hand: HandProjection | null;
  dealer_log: string[];
  pending_applicants?: KnockApplicant[];
  pending_rebuys?: RebuyApplicant[];
  available_modes?: ModeMeta[];
  mode_categories?: CategoryMeta[];
  mode_selection?: ModeSelectionState | null;
  kill_selection?: KillSelectionState | null;
}

export interface SessionCredentials {
  roomCode: string;
  playerId: string;
  sessionToken: string;
  displayName: string;
}

export interface ChatMessage {
  player_id: string;
  display_name: string;
  text: string;
  ts: number;
}

export interface ToastNotice {
  id: string;
  message: string;
  kind: 'info' | 'gold' | 'error';
}

