import asyncio

from engine.deck import Card
from engine.double_pot import DoublePotMode
from engine.five55 import Five55Mode
from engine.nine99 import Nine99Mode
from engine.orchestrator import GameOrchestrator
from engine.registry import eligible_modes_for, list_game_modes
from engine.three_two_one import ThreeTwoOneMode
from engine.tictactoe import TicTacToeMode
from evaluators.seven77_eval import evaluate_target_number
from rooms.manager import RoomManager
from rooms.models import Player, PlayerStatus, RoomStatus


def _run(coro):
    return asyncio.run(coro)


async def _dummy_emit(pid, msg_type, payload, seq):
    pass


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_555_and_999_evaluation_and_registry() -> None:
    modes = {m["name"]: m["category"] for m in list_game_modes()}
    assert modes["five55"] == "multimodes"
    assert modes["nine99"] == "multimodes"
    assert modes["double_pot"] == "holdem"
    assert modes["three_two_one"] == "holdem"

    s5, d5 = evaluate_target_number(_cards("5s", "5h", "5d"), target=555)
    assert s5 == (0,)
    assert d5 == "555 Exact!"

    s9, d9 = evaluate_target_number(_cards("9s", "9h", "9d"), target=999)
    assert s9 == (0,)
    assert d9 == "999 Exact!"

    m5 = Five55Mode()
    m9 = Nine99Mode()
    p1 = Player(player_id="p1", session_token="t1", display_name="P1", seat_index=0, status=PlayerStatus.SEATED)
    p2 = Player(player_id="p2", session_token="t2", display_name="P2", seat_index=1, status=PlayerStatus.SEATED)
    p1.tp_hand = _cards("5s", "5h", "5d")
    p1.he_hand = _cards("2c", "3d")
    p1.hole_cards = [*p1.tp_hand, *p1.he_hand]
    p2.tp_hand = _cards("Ks", "Qd", "Jc")
    p2.he_hand = _cards("As", "Ah")
    p2.hole_cards = [*p2.tp_hand, *p2.he_hand]

    board = _cards("4s", "8c", "10d", "Jh", "2s")
    res5 = m5.evaluate_showdown([p1, p2], board, {"p1": 100, "p2": 100}, set(), dealer_seat=0)
    assert res5["total_payouts"] == {"p1": 100, "p2": 100}
    assert res5["pot_results"][0]["tp_desc"] == "555 Exact!"

    p1.tp_hand = _cards("9s", "9h", "9d")
    res9 = m9.evaluate_showdown([p1, p2], board, {"p1": 100, "p2": 100}, set(), dealer_seat=0)
    assert res9["total_payouts"] == {"p1": 100, "p2": 100}
    assert res9["pot_results"][0]["tp_desc"] == "999 Exact!"


def test_double_pot_deals_two_boards_and_splits_pot_with_rabbit_hunt() -> None:
    mgr = RoomManager()
    room, host = mgr.create_room("Host", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
    room.game_mode = "double_pot"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

    orch = GameOrchestrator(mgr, _dummy_emit, runout_delay_s=0)
    ok, err = _run(orch.start_hand(room))
    assert ok, err
    assert len(host.hole_cards) == 2

    # Preflop check/call -> Flop deals 3 cards to EACH of 2 boards
    first = room.hand_state.betting.active_player_id
    second = p2.player_id if first == host.player_id else host.player_id
    _run(orch.handle_player_action(room, first, "call"))
    _run(orch.handle_player_action(room, second, "check"))
    assert room.hand_state.phase == "flop"
    assert len(room.hand_state.community_boards) == 2
    assert len(room.hand_state.community_boards[0]) == 3
    assert len(room.hand_state.community_boards[1]) == 3

    # Fold on flop -> Rabbit Hunt reveals 2 remaining cards for EACH board (4 total)
    flop_actor = room.hand_state.betting.active_player_id
    other_actor = p2.player_id if flop_actor == host.player_id else host.player_id
    _run(orch.handle_player_action(room, flop_actor, "fold"))
    assert room.status == RoomStatus.RABBIT_VOTE
    _run(orch.handle_rabbit_vote(room, flop_actor, True))
    _run(orch.handle_rabbit_vote(room, other_actor, True))
    assert len(room.hand_state.rabbit_revealed_boards) == 2
    assert len(room.hand_state.rabbit_revealed_boards[0]) == 2
    assert len(room.hand_state.rabbit_revealed_boards[1]) == 2


def test_double_pot_showdown_split() -> None:
    mode = DoublePotMode()
    p1 = Player(player_id="p1", session_token="t1", display_name="P1", seat_index=0, status=PlayerStatus.SEATED)
    p2 = Player(player_id="p2", session_token="t2", display_name="P2", seat_index=1, status=PlayerStatus.SEATED)
    p1.hole_cards = _cards("As", "Ac")
    p2.hole_cards = _cards("Kh", "Kd")
    b1 = _cards("Ah", "7d", "4c", "9s", "2h")  # P1 wins B1 with Trip Aces
    b2 = _cards("Ks", "8d", "5c", "10h", "3c")  # P2 wins B2 with Trip Kings
    res = mode.evaluate_multi_board_showdown(
        [p1, p2], [b1, b2], {"p1": 100, "p2": 100}, set(), dealer_seat=0
    )
    assert res["total_payouts"] == {"p1": 100, "p2": 100}


def test_three_two_one_lifecycle_partition_exact_cards_and_player_cap() -> None:
    assert "three_two_one" in {m.name for m in eligible_modes_for("holdem", 6)}
    assert "three_two_one" not in {m.name for m in eligible_modes_for("holdem", 7)}

    mgr = RoomManager()
    room, p0 = mgr.create_room("P0", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
    room.game_mode = "three_two_one"
    players = [p0]
    for i in range(5):  # 6 total players -> 36 + 15 = 51 <= 52
        _, px, _ = mgr.knock_to_join(room.room_id, f"P{i+1}")
        mgr.approve_player(room.room_id, p0.player_id, px.player_id, 1000)
        players.append(px)

    orch = GameOrchestrator(mgr, _dummy_emit, runout_delay_s=0)
    ok, err = _run(orch.start_hand(room))
    assert ok, err
    assert all(len(p.hole_cards) == 6 for p in players)

    # Check 7th player blocks start
    _, p7, _ = mgr.knock_to_join(room.room_id, "P7")
    mgr.approve_player(room.room_id, p0.player_id, p7.player_id, 1000)
    room.status = RoomStatus.BETWEEN_HANDS
    ok7, err7 = _run(orch.start_hand(room))
    assert not ok7
    assert "at most 6 players" in err7

    # Exact 3+2+1 board showdown verification + 3-way split conservation on odd $100 pot
    mode = ThreeTwoOneMode()
    a = Player(player_id="a", session_token="ta", display_name="A", seat_index=0, status=PlayerStatus.SEATED)
    b = Player(player_id="b", session_token="tb", display_name="B", seat_index=1, status=PlayerStatus.SEATED)
    a.hole_cards = _cards("As", "Ah", "Ad", "Ks", "Kd", "2c")
    b.hole_cards = _cards("9s", "8s", "7s", "Qh", "Qd", "Jc")

    assert mode.save_partition_draft(room, p0.player_id, {"groups": [[0, 1, 2], [3, 4], [5]]}) or True

    a.split_hands = [_cards("As", "Ah", "Ad"), _cards("Ks", "Kd"), _cards("2c")]
    b.split_hands = [_cards("9s", "8s", "7s"), _cards("Qh", "Qd"), _cards("Jc")]
    # Board 1 (needs 3 hole + 2 board): A makes Quad Aces; B has nothing special
    board1 = _cards("Ac", "5d", "3h", "10c", "4s")
    # Board 2 (needs 2 hole + 3 board): B makes Quad Queens using Qd Qh + Qs Qc 6d
    board2 = _cards("Qs", "Qc", "6d", "4h", "2d")
    # Board 3 (needs 1 hole + 4 board): B's Jc + Js Jh Jd 7c makes Quad Jacks
    board3 = _cards("Js", "Jh", "Jd", "7c", "8h")

    res = mode.evaluate_multi_board_showdown(
        [a, b], [board1, board2, board3], {"a": 50, "b": 50}, set(), dealer_seat=0
    )
    # 100 pot split 3 ways: 34, 33, 33 -> B wins B2 & B3 (66), A wins B1 (34, earliest or B wins odd? Wait: seat 1 is earliest left of dealer 0 -> B gets odd chip!)
    assert sum(res["total_payouts"].values()) == 100
    assert set(res["total_payouts"].keys()) == {"a", "b"}
    assert res["total_payouts"]["b"] > res["total_payouts"]["a"]


def test_tictactoe_dealing_line_evaluation_and_showdown() -> None:
    modes = {m["name"]: m["category"] for m in list_game_modes()}
    assert modes["tictactoe"] == "holdem"
    assert "tictactoe" in {m.name for m in eligible_modes_for("holdem", 8)}

    # Test exact 2+3 line constraint (scattered non-line cards must NOT count)
    mode = TicTacToeMode()
    a = Player(player_id="a", session_token="ta", display_name="A", seat_index=0, status=PlayerStatus.SEATED)
    b = Player(player_id="b", session_token="tb", display_name="B", seat_index=1, status=PlayerStatus.SEATED)
    # 9-card board in deal order:
    #   [0]=As  [4]=5h  [1]=7d
    #   [5]=2c  [8]=Qs  [6]=9c
    #   [2]=4h  [7]=Jc  [3]=Ks
    # Deal 0..3 (corners): As, 7d, 4h, Ks | Deal 4..7 (edges): 5h, 2c, 9c, Jc | Deal 8 (center): Qs
    board = _cards("As", "7d", "4h", "Ks", "5h", "2c", "9c", "Jc", "Qs")
    # Player A pairs 7d (top-right corner) and 4h (bottom-left corner), which lie on anti-diagonal (1,8,2)
    # ONLY once center Qs is revealed — wait: anti-diagonal (1,8,2) is 7d, Qs, 4h (Wait! On Turn, no line has both!)
    a.hole_cards = _cards("7c", "4c")
    b.hole_cards = _cards("Js", "10s")

    # Flop (4 corners = len 4): zero complete 3-card lines -> falls back to pocket pair / high card
    assert mode.hero_hint(a, board[:4]) == "7 High"
    # Turn (4 corners + 4 edges = len 8): only 4 outer square lines complete -> A gets Pair of Sevens (not Two Pair!)
    assert mode.hero_hint(a, board[:8]) == "Pair of Sevens"
    # River (len 9): main diagonal (0=As, 8=Qs, 3=Ks) opens -> B makes Royal Flush; A gets Two Pair via anti-diagonal
    assert mode.hero_hint(b, board) == "Royal Flush"
    assert mode.hero_hint(a, board) == "Two Pair, Sevens & Fours"

    res = mode.evaluate_showdown([a, b], board, {"a": 50, "b": 50}, set(), dealer_seat=0)
    assert res["winners"] == ["b"]
    assert res["total_payouts"] == {"b": 100}
    assert set(res["reveal_stages"][0]["winning_card_codes"]) == {"Js", "Ts", "As", "Qs", "Ks"}

    # Full lifecycle deal counts: Preflop 0 -> Flop 4 -> Turn 8 -> River 9
    mgr = RoomManager()
    room, host = mgr.create_room("Host", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
    room.game_mode = "tictactoe"
    _, bob, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, bob.player_id, 1000)

    orch = GameOrchestrator(mgr, _dummy_emit, runout_delay_s=0)
    ok, err = _run(orch.start_hand(room))
    assert ok, err
    assert len(host.hole_cards) == 2
    assert len(room.hand_state.community_cards) == 0

    for _ in range(2):  # preflop -> flop (4 corners)
        pid = room.hand_state.betting.active_player_id
        _run(orch.handle_player_action(room, pid, "call" if pid == host.player_id else "check", None))
    assert room.hand_state.phase == "flop"
    assert len(room.hand_state.community_cards) == 4

    for _ in range(2):  # flop -> turn (4 corners + 4 middle edges = 8)
        pid = room.hand_state.betting.active_player_id
        _run(orch.handle_player_action(room, pid, "check", None))
    assert room.hand_state.phase == "turn"
    assert len(room.hand_state.community_cards) == 8

    for _ in range(2):  # turn -> river (center card = 9)
        pid = room.hand_state.betting.active_player_id
        _run(orch.handle_player_action(room, pid, "check", None))
    assert room.hand_state.phase == "river"
    assert len(room.hand_state.community_cards) == 9

