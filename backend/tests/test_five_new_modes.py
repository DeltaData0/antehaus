from itertools import combinations
import pytest

from engine.deck import Card, Deck
from engine.elevator import find_lowest_board_index
from engine.mega_draft import resolve_mega_auction
from engine.orchestrator import GameOrchestrator
from evaluators.gbu_eval import evaluate_gbu_hand_with_cards
from evaluators.holdem_eval import evaluate_5card, evaluate_best_holdem_with_cards
from evaluators.joker_eval import evaluate_5card_with_jokers
from rooms.manager import RoomManager
from rooms.models import Player, PlayerStatus, RoomStatus


def make_harness():
    mgr = RoomManager()
    events: dict[str, list[dict]] = {}

    async def emit(pid: str, msg_type: str, payload: dict, seq):
        events.setdefault(pid, []).append({"type": msg_type, "payload": payload, "seq": seq})

    orch = GameOrchestrator(mgr, emit, runout_delay_s=0.0, announce_delay_ms=0, reveal_delay_ms=0, roulette_step_ms=0)
    return mgr, orch, events


def test_elevator_lowest_card_aces_high_and_suit_tiebreak():
    # Aces are high (14); lowest card among Aces and 2s is 2c < 2d < 2h < 2s
    cards = [Card(14, "c"), Card(2, "s"), Card(2, "c"), Card(2, "h")]
    assert find_lowest_board_index(cards) == 2

    all_aces = [Card(14, "s"), Card(14, "d"), Card(14, "c")]
    assert find_lowest_board_index(all_aces) == 2


@pytest.mark.asyncio
async def test_elevator_poker_replaces_lowest_on_flop_turn_river():
    mgr, orch, _ = make_harness()
    room, host = mgr.create_room("Host", initial_stack=1000)
    room.game_mode = "elevator"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Alice")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

    ok, err = await orch.start_hand(room)
    assert ok, err
    active = room.hand_state.betting.active_player_id
    other = p2.player_id if active == host.player_id else host.player_id
    await orch.handle_player_action(room, active, "call")
    await orch.handle_player_action(room, other, "check")

    # Flop completes with 3 board cards and 1 swap recorded in history
    assert room.hand_state.phase == "flop"
    assert len(room.hand_state.community_cards) == 3
    assert len(room.hand_state.elevator_history) == 1


def test_fast_n_card_eval_matches_bruteforce():
    deck = Deck()
    pool = deck.draw(19)
    fast_sc, _, fast_cards = evaluate_best_holdem_with_cards(pool[:2], pool[2:])
    bf_sc = max(evaluate_5card(list(c))[0] for c in combinations(pool, 5))
    assert fast_sc == bf_sc
    assert len(fast_cards) == 5


@pytest.mark.asyncio
async def test_haunted_holdem_fold_adds_faceup_cards_immediately_and_evaluates():
    mgr, orch, events = make_harness()
    room, host = mgr.create_room("Host", initial_stack=1000)
    room.game_mode = "haunted_holdem"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Alice")
    _, p3, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)
    mgr.approve_player(room.room_id, host.player_id, p3.player_id, 1000)

    ok, err = await orch.start_hand(room)
    assert ok, err

    # First player to act folds preflop -> cards join haunted_cards immediately
    first_pid = room.hand_state.betting.active_player_id
    first_p = room.players[first_pid]
    folded_codes = [c.code for c in first_p.hole_cards]
    await orch.handle_player_action(room, first_pid, "fold")

    assert len(room.hand_state.haunted_cards) == 2
    assert [c.code for c in room.hand_state.haunted_cards] == folded_codes
    assert any(ev["type"] == "hand:haunted_fold" for ev in events[host.player_id])


@pytest.mark.asyncio
async def test_good_bad_ugly_wild_dead_and_ugly_knockout_rules():
    # Direct evaluator check: Bad overrides Good if same rank, else Good is wild & Bad is dead
    sc_same, _, _ = evaluate_gbu_hand_with_cards(
        [Card(7, "s"), Card(14, "s")],
        [Card(7, "h"), Card(13, "s"), Card(12, "s"), Card(11, "s"), Card(2, "c")],
        good_rank=7,
        bad_rank=7,
    )
    assert sc_same[0] == 0  # Only 4 spades (<5 cards since both 7s died) -> Ace High

    sc_diff, _, _ = evaluate_gbu_hand_with_cards(
        [Card(7, "s"), Card(14, "s")],
        [Card(13, "s"), Card(12, "s"), Card(11, "s"), Card(10, "s"), Card(3, "c")],
        good_rank=7,
        bad_rank=3,
    )
    assert sc_diff[0] == 8  # Royal Flush using 7 as wild T? Wait: AKQJT spades is already RF!

    # Orchestrator Ugly knockout: if all remaining players hold Ugly rank, nobody goes out
    mgr, orch, _ = make_harness()
    room, host = mgr.create_room("Host", initial_stack=1000)
    room.game_mode = "good_bad_ugly"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Alice")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)
    await orch.start_hand(room)

    host.hole_cards = [Card(9, "s"), Card(14, "h")]
    p2.hole_cards = [Card(9, "d"), Card(13, "c")]
    room.hand_state.gbu_cards = [Card(5, "c"), Card(2, "d"), Card(9, "h")]

    sole = await orch._apply_gbu_ugly_knockout(room, Card(9, "h"))
    assert sole is None
    assert host.status == PlayerStatus.SEATED and p2.status == PlayerStatus.SEATED

    # Now only p2 holds Ugly -> p2 knocked out and host survives as sole winner
    host.hole_cards = [Card(8, "s"), Card(14, "h")]
    sole2 = await orch._apply_gbu_ugly_knockout(room, Card(9, "h"))
    assert sole2 is host
    assert p2.status == PlayerStatus.FOLDED


def test_deuce_wild_draw_evaluation():
    # Three Aces + two 2s = Five of a Kind, Aces (category 9)
    sc, lbl = evaluate_5card_with_jokers(
        [Card(14, "s"), Card(14, "h"), Card(14, "d"), Card(2, "c"), Card(2, "s")],
        wild_ranks={2},
    )
    assert sc == (9, (14,))
    assert "Five of a Kind" in lbl


def test_mega_draft_auction_tiebreaks_and_splits():
    players = [
        Player(player_id="p1", display_name="P1", session_token="t1", seat_index=0, stack=1000),
        Player(player_id="p2", display_name="P2", session_token="t2", seat_index=1, stack=1000),
        Player(player_id="p3", display_name="P3", session_token="t3", seat_index=2, stack=1000),
        Player(player_id="p4", display_name="P4", session_token="t4", seat_index=3, stack=1000),
    ]
    # Tie for 1st triggers tiebreak
    res_tie = resolve_mega_auction(players, {"p1": 100, "p2": 100, "p3": 20, "p4": 20}, 0, 8)
    assert res_tie["status"] == "tiebreak"
    assert set(res_tie["tied_ids"]) == {"p1", "p2"}

    # Tie for 2nd: 1st ($150) + both 2nds ($100, $100) pay ($350) -> P4 keeps bid & gets +$350
    res_2nd_tie = resolve_mega_auction(players, {"p1": 150, "p2": 100, "p3": 100, "p4": 20}, 0, 8)
    assert res_2nd_tie["status"] == "resolved"
    assert res_2nd_tie["pot_fallback"] is False
    assert res_2nd_tie["stack_deltas"] == {"p1": -150, "p2": -100, "p3": -100, "p4": 350}

    # Everyone except winner tied for 2nd -> all money goes to pot
    res_all_2nd = resolve_mega_auction(players, {"p1": 150, "p2": 50, "p3": 50, "p4": 50}, 0, 8)
    assert res_all_2nd["pot_fallback"] is True
    assert res_all_2nd["pot_adds"] == {"p1": 150, "p2": 50, "p3": 50, "p4": 50}


@pytest.mark.asyncio
async def test_mega_draft_full_auction_privacy_and_direct_flop():
    mgr, orch, _ = make_harness()
    room, host = mgr.create_room("Host", initial_stack=1000)
    room.game_mode = "mega_draft"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Alice")
    _, p3, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)
    mgr.approve_player(room.room_id, host.player_id, p3.player_id, 1000)

    ok, err = await orch.start_hand(room)
    assert ok, err
    assert room.hand_state.phase == "mega_auction"

    await orch.handle_mega_bid(room, host.player_id, 100)
    await orch.handle_mega_bid(room, p2.player_id, 60)
    await orch.handle_mega_bid(room, p3.player_id, 20)

    # Since announce_delay_ms=0 in harness, moves straight to Draft Round 1 (8s pick timer)!
    assert room.hand_state.phase == "mega_draft"
    assert room.timer_controller.current_state()["total_ms"] == 8000
    order = room.hand_state.mega_state["draft_order"]
    assert order == [host.player_id, p2.player_id, p3.player_id]

    # Active drafter sees ceil(1.5 * 3) = 5 face-up cards; non-active drafter sees 5 hidden slots!
    proj_host = orch.project_room_state(room, host.player_id)
    proj_p2 = orch.project_room_state(room, p2.player_id)
    assert len(proj_host["hand"]["mega_info"]["draft_pool"]) == 5
    assert all(s["card"] is not None for s in proj_host["hand"]["mega_info"]["draft_pool"])
    assert all(s["card"] is None for s in proj_p2["hand"]["mega_info"]["draft_pool"])

    # Draft Round 1 + Round 2 picks
    for slot_idx in range(3):
        picker = room.hand_state.mega_state["active_drafter_id"]
        ok_p, err_p = await orch.handle_mega_pick(room, picker, slot_idx)
        assert ok_p, err_p
    assert room.hand_state.mega_state["draft_round"] == 2
    for slot_idx in range(3):
        picker = room.hand_state.mega_state["active_drafter_id"]
        ok_p, err_p = await orch.handle_mega_pick(room, picker, slot_idx)
        assert ok_p, err_p

    # Draft finished -> jumps straight to Flop (no Preflop betting!)
    assert room.hand_state.phase == "flop"
    assert len(room.hand_state.community_cards) == 3
    assert len(host.hole_cards) == 2 and len(p2.hole_cards) == 2 and len(p3.hole_cards) == 2


@pytest.mark.asyncio
async def test_mega_draft_heads_up_all_in_bid_stays_in_pot_without_refund():
    """In 1v1 Mega Draft, an all-in auction bid stays in the pot and is never refunded as uncalled excess."""
    mgr, orch, _ = make_harness()
    room, host = mgr.create_room("Host", initial_stack=1000)
    room.game_mode = "mega_draft"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Alice")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

    ok, err = await orch.start_hand(room)
    assert ok, err

    # Host goes all-in on sealed bid, p2 bids minimum 20
    host_rem = host.stack
    await orch.handle_mega_bid(room, host.player_id, host_rem)
    await orch.handle_mega_bid(room, p2.player_id, 20)

    assert host.stack == 0
    assert host.status == PlayerStatus.ALL_IN
    expected_bonus = host_rem + 20
    assert room.hand_state.bonus_pot == expected_bonus

    # Draft both rounds (ceil(1.5 * 2) = 3 cards opened per round)
    for _ in range(2):
        for slot_idx in range(2):
            picker = room.hand_state.mega_state["active_drafter_id"]
            await orch.handle_mega_pick(room, picker, slot_idx)

    # All-in runout finishes the hand automatically; total chips conserved and pot included full auction
    assert room.status == RoomStatus.BETWEEN_HANDS
    assert host.stack + p2.stack == 2000
    assert room.hand_state.showdown_result["pot_results"][0]["amount"] >= expected_bonus
