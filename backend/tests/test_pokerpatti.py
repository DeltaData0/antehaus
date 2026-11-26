from engine.deck import Card
from engine.pokerpatti import PokerPattiMode
from rooms.manager import RoomManager
from rooms.models import PlayerStatus


def cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_pokerpatti_partition_is_after_river_and_validates_3_plus_2():
    mode = PokerPattiMode()
    assert mode.get_intermediate_phase("preflop") is None
    assert mode.get_intermediate_phase("flop") is None
    assert mode.get_intermediate_phase("turn") is None
    assert mode.get_intermediate_phase("river") == "partition"

    mgr = RoomManager()
    room, host = mgr.create_room("Host")
    host.hole_cards = cards("As", "Ks", "Qs", "2d", "2c")

    # Wrong split counts must fail
    ok_bad, _, _ = mode.handle_intermediate_action(
        room, host.player_id, {"tp_indices": [0, 1], "he_indices": [2, 3, 4]}
    )
    assert not ok_bad

    # Duplicate indices must fail
    ok_dup, _, _ = mode.handle_intermediate_action(
        room, host.player_id, {"tp_indices": [0, 1, 1], "he_indices": [3, 4]}
    )
    assert not ok_dup

    ok, err, _ = mode.handle_intermediate_action(
        room, host.player_id, {"tp_indices": [0, 1, 2], "he_indices": [3, 4]}
    )
    assert ok, err
    assert [c.code for c in host.tp_hand] == ["As", "Ks", "Qs"]
    assert [c.code for c in host.he_hand] == ["2d", "2c"]


def test_pokerpatti_timeout_auto_partitions_first_3_and_last_2():
    mgr = RoomManager()
    room, host = mgr.create_room("Host")
    host.hole_cards = cards("Ah", "Kd", "9c", "Js", "Ts")

    mode = PokerPattiMode()
    events = mode.handle_intermediate_timeout(room)
    assert len(events) == 1
    assert [c.code for c in host.tp_hand] == ["Ah", "Kd", "9c"]
    assert [c.code for c in host.he_hand] == ["Js", "Ts"]


def test_pokerpatti_timeout_preserves_arranged_draft():
    mgr = RoomManager()
    room, host = mgr.create_room("Host")
    host.hole_cards = cards("Ah", "Kd", "9c", "Js", "Ts")

    mode = PokerPattiMode()
    assert mode.save_partition_draft(
        room, host.player_id, {"tp_indices": [0, 3, 4], "he_indices": [1, 2]}
    )
    assert not host.has_acted_intermediate

    events = mode.handle_intermediate_timeout(room)
    assert len(events) == 1
    assert host.has_acted_intermediate
    assert [c.code for c in host.tp_hand] == ["Ah", "Js", "Ts"]
    assert [c.code for c in host.he_hand] == ["Kd", "9c"]


def test_pokerpatti_split_pot_scoop_and_multiway_side_pots():
    mgr = RoomManager()
    room, p0 = mgr.create_room("P0")  # seat 0 (dealer)
    _, p1, _ = mgr.knock_to_join(room.room_id, "P1")
    mgr.approve_player(room.room_id, p0.player_id, p1.player_id, 2000)  # seat 1
    _, p2, _ = mgr.knock_to_join(room.room_id, "P2")
    mgr.approve_player(room.room_id, p0.player_id, p2.player_id, 2000)  # seat 2

    # P0 all-in 100 (Main Pot = 300), P1 & P2 put 300 (Side Pot = 400)
    # Board: As Kd 7s 4c 2h
    board = cards("As", "Kd", "7s", "4c", "2h")

    # P0: Pure Sequence (Qh Jh Th) in TP (strongest TP), weak Hold'em (9c 8d)
    p0.hole_cards = cards("Qh", "Jh", "Th", "9c", "8d")
    p0.tp_hand = cards("Qh", "Jh", "Th")
    p0.he_hand = cards("9c", "8d")

    # P1: Weak TP (9s 5d 3c), Strong Hold'em (Ad Kh -> Two Pair A & K)
    p1.hole_cards = cards("9s", "5d", "3c", "Ad", "Kh")
    p1.tp_hand = cards("9s", "5d", "3c")
    p1.he_hand = cards("Ad", "Kh")

    # P2: Medium TP (Kc Qd Js -> Seq K-Q-J, wins Side Pot TP!), Weak Hold'em (6c 3d)
    p2.hole_cards = cards("Kc", "Qd", "Js", "6c", "3d")
    p2.tp_hand = cards("Kc", "Qd", "Js")
    p2.he_hand = cards("6c", "3d")

    mode = PokerPattiMode()
    contribs = {p0.player_id: 100, p1.player_id: 300, p2.player_id: 300}
    result = mode.evaluate_showdown(
        [p0, p1, p2], board, contribs, folded_ids=set(), dealer_seat=0
    )

    # Main Pot (300): TP -> P0 (150), HE -> P1 (150)
    # Side Pot (400): TP -> P2 (200), HE -> P1 (200)
    assert result["total_payouts"] == {
        p0.player_id: 150,
        p1.player_id: 350,
        p2.player_id: 200,
    }

