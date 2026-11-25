from engine.betting import (
    BettingState,
    get_blind_seats,
    get_first_to_act,
    get_valid_actions,
    next_active_player,
    validate_and_apply_action,
)
from rooms.models import Player, PlayerStatus, RoomStatus


def make_player(pid: str, seat: int, stack: int = 1000) -> Player:
    return Player(
        player_id=pid,
        session_token=f"tok_{pid}",
        display_name=pid,
        seat_index=seat,
        stack=stack,
        status=PlayerStatus.SEATED,
    )


def test_heads_up_blinds_and_turn_order():
    """Guardrail #2: In 2P heads-up, Dealer posts SB, acts first pre-flop, and acts last post-flop."""
    dealer = make_player("p_dealer", seat=0)
    other = make_player("p_bb", seat=4)
    players = [dealer, other]

    sb_player, bb_player = get_blind_seats(players, dealer_seat=0)
    assert sb_player.player_id == "p_dealer"
    assert bb_player.player_id == "p_bb"

    first_preflop = get_first_to_act(players, dealer_seat=0, round_name="preflop")
    assert first_preflop is not None
    assert first_preflop.player_id == "p_dealer"

    first_flop = get_first_to_act(players, dealer_seat=0, round_name="flop")
    assert first_flop is not None
    assert first_flop.player_id == "p_bb"  # BB acts first post-flop, Dealer acts last


def test_min_raise_and_short_all_in_does_not_reopen_betting():
    p1 = make_player("p1", seat=0, stack=1000)
    p2 = make_player("p2", seat=1, stack=75)
    p3 = make_player("p3", seat=2, stack=1000)

    # Suppose blinds posted: p2=10, p3=20, and p1 raises to 60 (increment = 40)
    betting = BettingState(round_name="preflop", big_blind=20, current_bet=20, last_full_raise_delta=20)
    betting.active_player_id = "p1"
    ok, err, _ = validate_and_apply_action(RoomStatus.PLAYING, p1, betting, "raise", 60)
    assert ok, err
    assert betting.current_bet == 60
    assert betting.last_full_raise_delta == 40
    assert betting.last_full_raise_seq == 1

    # Below min-raise (min is 60 + 40 = 100) must fail if not all-in
    betting.active_player_id = "p3"
    ok_bad, _, _ = validate_and_apply_action(RoomStatus.PLAYING, p3, betting, "raise", 80)
    assert not ok_bad

    # p2 goes short all-in for 75 (increment = 15 < 40)
    betting.active_player_id = "p2"
    ok_short, err_short, _ = validate_and_apply_action(RoomStatus.PLAYING, p2, betting, "all_in")
    assert ok_short, err_short
    assert betting.current_bet == 75
    assert betting.last_full_raise_seq == 1  # NOT incremented!
    assert p2.status == PlayerStatus.ALL_IN

    # p3 hasn't acted at raise_seq 1 yet, so p3 CAN still raise
    p3_valid = get_valid_actions(p3, betting)
    assert p3_valid["can_raise"] is True
    # Suppose p3 folds
    betting.active_player_id = "p3"
    validate_and_apply_action(RoomStatus.PLAYING, p3, betting, "fold")

    # Now action comes back to p1 (who ALREADY acted at raise_seq 1!)
    nxt = next_active_player([p1, p2, p3], betting, p3)
    assert nxt is not None and nxt.player_id == "p1"
    p1_valid = get_valid_actions(p1, betting)
    assert p1_valid["can_raise"] is False
    assert p1_valid["to_call"] == 15

    betting.active_player_id = "p1"
    ok_illegal_raise, _, _ = validate_and_apply_action(RoomStatus.PLAYING, p1, betting, "raise", 200)
    assert not ok_illegal_raise

    ok_call, _, _ = validate_and_apply_action(RoomStatus.PLAYING, p1, betting, "call")
    assert ok_call


def test_action_rejected_while_paused():
    p1 = make_player("p1", seat=0, stack=500)
    betting = BettingState(round_name="flop", big_blind=20, current_bet=0, active_player_id="p1")
    ok, err, _ = validate_and_apply_action(RoomStatus.PAUSED, p1, betting, "check")
    assert not ok
    assert "paused" in err.lower()

