from dataclasses import dataclass, field
from typing import Optional

from rooms.models import Player, PlayerStatus, RoomStatus


@dataclass
class BettingState:
    """Tracks street-level betting, min-raise increments, and short all-in rules."""

    round_name: str
    big_blind: int
    current_bet: int = 0
    last_full_raise_delta: int = 20
    last_full_raise_seq: int = 0
    active_player_id: Optional[str] = None
    acted_players_this_round: set[str] = field(default_factory=set)

    def __post_init__(self) -> None:
        if self.last_full_raise_delta <= 0:
            self.last_full_raise_delta = self.big_blind


def ordered_seats_from(
    players: list[Player],
    start_seat_exclusive: int,
    max_seats: int = 8,
) -> list[Player]:
    """Return players sorted clockwise starting strictly after start_seat_exclusive."""
    return sorted(
        [p for p in players if p.seat_index is not None],
        key=lambda p: (p.seat_index - start_seat_exclusive - 1) % max_seats,  # type: ignore[operator]
    )


def get_blind_seats(
    in_hand_players: list[Player],
    dealer_seat: int,
    max_seats: int = 8,
) -> tuple[Player, Player]:
    """Return (small_blind_player, big_blind_player) supporting Heads-Up (2P) and 3+P.

    Guardrail #2: In Heads-Up (exactly 2 players dealt in), the Dealer posts the Small Blind
    and the non-dealer posts the Big Blind.
    """
    if len(in_hand_players) < 2:
        raise ValueError("Need at least 2 players to post blinds")

    # Find dealer first, or order clockwise from dealer_seat
    by_seat = {p.seat_index: p for p in in_hand_players if p.seat_index is not None}
    if len(in_hand_players) == 2:
        dealer = by_seat.get(dealer_seat)
        if dealer is None:
            ordered = ordered_seats_from(in_hand_players, dealer_seat, max_seats)
            dealer = ordered[-1]
        other = next(p for p in in_hand_players if p.player_id != dealer.player_id)
        return dealer, other

    ordered = ordered_seats_from(in_hand_players, dealer_seat, max_seats)
    return ordered[0], ordered[1]


def get_first_to_act(
    in_hand_players: list[Player],
    dealer_seat: int,
    round_name: str,
    max_seats: int = 8,
) -> Optional[Player]:
    """Determine first non-folded, non-all-in player to act for a betting round.

    Guardrail #2:
    - Heads-up (2 total in hand): Dealer (SB) acts FIRST pre-flop, LAST post-flop (so BB acts first).
    - 3+ players: Left of BB (UTG) acts first pre-flop; first active left of dealer acts first post-flop.
    """
    able = [p for p in in_hand_players if p.status == PlayerStatus.SEATED and p.stack > 0]
    if not able:
        return None

    non_folded = [p for p in in_hand_players if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)]
    is_initial_round = round_name in ("preflop", "predraw")
    if len(non_folded) == 2 and is_initial_round:
        # Dealer acts first pre-flop/pre-draw in heads-up
        dealer = next((p for p in able if p.seat_index == dealer_seat), None)
        if dealer is not None:
            return dealer
        return ordered_seats_from(able, dealer_seat, max_seats)[0]

    if is_initial_round and len(non_folded) >= 3:
        _, bb_player = get_blind_seats(non_folded, dealer_seat, max_seats)
        start_after = bb_player.seat_index if bb_player.seat_index is not None else dealer_seat
        ordered = ordered_seats_from(able, start_after, max_seats)
        return ordered[0] if ordered else None

    # Post-flop (both 2P and 3+P): first active player clockwise left of dealer
    # In 2P heads-up, the dealer's seat is dealer_seat, so first left of dealer is BB!
    ordered = ordered_seats_from(able, dealer_seat, max_seats)
    return ordered[0] if ordered else None


def get_valid_actions(player: Player, betting: BettingState) -> dict:
    """Compute legal actions and raise bounds for the active player."""
    to_call = max(0, betting.current_bet - player.current_bet)
    can_check = to_call == 0
    can_call = to_call > 0 and player.stack > 0
    # Short all-in guard: player cannot re-raise if they already acted at the last FULL raise seq
    can_raise = (
        player.stack > to_call
        and player.acted_at_raise_seq < betting.last_full_raise_seq
    )
    max_total = player.current_bet + player.stack
    min_raise_total = min(max_total, betting.current_bet + betting.last_full_raise_delta)

    actions = ["fold"]
    if can_check:
        actions.append("check")
    if can_call:
        actions.append("call")
    if can_raise:
        actions.append("raise")
    if player.stack > 0 and (can_raise or to_call >= player.stack):
        actions.append("all_in")

    return {
        "valid_actions": actions,
        "to_call": min(to_call, player.stack),
        "can_raise": can_raise,
        "min_raise": min_raise_total,
        "max_raise": max_total,
    }


def validate_and_apply_action(
    room_status: RoomStatus,
    player: Player,
    betting: BettingState,
    action: str,
    amount: Optional[int] = None,
) -> tuple[bool, str, int]:
    """Validate and apply a player's betting action.

    Returns (ok, error_message, chips_put_in_now).
    """
    if room_status == RoomStatus.PAUSED:
        return False, "Table is currently paused by the host", 0
    if betting.active_player_id != player.player_id:
        return False, "It is not your turn to act", 0
    if player.status != PlayerStatus.SEATED:
        return False, "Player cannot act in current status", 0

    to_call = max(0, betting.current_bet - player.current_bet)
    action = action.lower()

    if action == "fold":
        player.status = PlayerStatus.FOLDED
        player.acted_at_raise_seq = betting.last_full_raise_seq
        betting.acted_players_this_round.add(player.player_id)
        return True, "", 0

    if action == "check":
        if to_call != 0:
            return False, f"Cannot check; {to_call} required to call", 0
        player.acted_at_raise_seq = betting.last_full_raise_seq
        betting.acted_players_this_round.add(player.player_id)
        return True, "", 0

    if action == "call":
        if to_call <= 0:
            return False, "Nothing to call; use check", 0
        paid = min(player.stack, to_call)
        player.stack -= paid
        player.current_bet += paid
        player.total_hand_bet += paid
        if player.stack == 0:
            player.status = PlayerStatus.ALL_IN
        player.acted_at_raise_seq = betting.last_full_raise_seq
        betting.acted_players_this_round.add(player.player_id)
        return True, "", paid

    if action in ("raise", "all_in"):
        if action == "all_in":
            target_total = player.current_bet + player.stack
        else:
            if amount is None:
                return False, "Raise amount is required", 0
            target_total = int(amount)

        needed = target_total - player.current_bet
        if needed <= 0:
            return False, "Raise amount must increase your bet", 0
        if needed > player.stack:
            return False, "Insufficient chips for raise", 0

        # If target does not exceed current_bet, treat as call/all-in call
        if target_total <= betting.current_bet:
            if needed < player.stack:
                return False, f"Raise must exceed current bet ({betting.current_bet})", 0
            # Short all-in call (doesn't reach current_bet)
            player.stack -= needed
            player.current_bet += needed
            player.total_hand_bet += needed
            player.status = PlayerStatus.ALL_IN
            player.acted_at_raise_seq = betting.last_full_raise_seq
            betting.acted_players_this_round.add(player.player_id)
            return True, "", needed

        # Trying to raise above current_bet: check if betting was re-opened
        if player.acted_at_raise_seq >= betting.last_full_raise_seq:
            return False, "Betting was not re-opened by an under-minimum all-in", 0

        raise_increment = target_total - betting.current_bet
        is_all_in = needed == player.stack
        if not is_all_in and raise_increment < betting.last_full_raise_delta:
            min_legal = betting.current_bet + betting.last_full_raise_delta
            return False, f"Minimum raise is to {min_legal}", 0

        # Apply wager
        player.stack -= needed
        player.current_bet = target_total
        player.total_hand_bet += needed
        if is_all_in:
            player.status = PlayerStatus.ALL_IN

        # Determine if this was a FULL raise (re-opens betting) or a SHORT all-in
        betting.current_bet = target_total
        if raise_increment >= betting.last_full_raise_delta:
            betting.last_full_raise_delta = raise_increment
            betting.last_full_raise_seq += 1

        player.acted_at_raise_seq = betting.last_full_raise_seq
        betting.acted_players_this_round.add(player.player_id)
        return True, "", needed

    return False, f"Unknown action: {action}", 0


def next_active_player(
    in_hand_players: list[Player],
    betting: BettingState,
    current_player: Player,
    max_seats: int = 8,
) -> Optional[Player]:
    """Find next player who still needs to act in the current betting round, or None if closed."""
    able = [p for p in in_hand_players if p.status == PlayerStatus.SEATED and p.stack > 0]
    if not able:
        return None

    # If only 1 non-all-in player has chips AND they already matched current_bet, round is over
    non_folded = [p for p in in_hand_players if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)]
    if len(non_folded) <= 1:
        return None

    start_seat = current_player.seat_index if current_player.seat_index is not None else 0
    ordered = ordered_seats_from(able, start_seat, max_seats)

    # If only 1 player has chips left and already matches the current bet, betting cannot continue
    if len(able) == 1 and able[0].current_bet >= betting.current_bet:
        return None

    for candidate in ordered:
        needs_to_match = candidate.current_bet < betting.current_bet
        has_not_acted = candidate.player_id not in betting.acted_players_this_round
        if needs_to_match or has_not_acted:
            return candidate

    return None
