from engine.deck import Card, Deck
from engine.pineapple import CrazyPineappleMode
from rooms.manager import RoomManager
from rooms.models import PlayerStatus


def cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_pineapple_deals_3_cards_and_discards_after_flop():
    mgr = RoomManager()
    room, host = mgr.create_room("Host")
    _, g1, _ = mgr.knock_to_join(room.room_id, "Alice")
    mgr.approve_player(room.room_id, host.player_id, g1.player_id, 2000)

    mode = CrazyPineappleMode()
    assert mode.get_intermediate_phase("preflop") is None
    assert mode.get_intermediate_phase("flop") == "discard"
    assert mode.get_intermediate_phase("turn") is None

    dealt = mode.deal_hole_cards([host, g1], Deck())
    assert len(dealt[host.player_id]) == 3
    assert len(dealt[g1.player_id]) == 3

    ok, err, res = mode.handle_intermediate_action(room, host.player_id, {"card_index": 1})
    assert ok, err
    assert len(host.hole_cards) == 2
    assert len(res["remaining_cards"]) == 2

    # Duplicate discard rejected
    ok2, _, _ = mode.handle_intermediate_action(room, host.player_id, {"card_index": 0})
    assert not ok2


def test_pineapple_timeout_discards_lowest_face_value_card():
    mgr = RoomManager()
    room, host = mgr.create_room("Host")
    _, g1, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, g1.player_id, 2000)

    host.hole_cards = cards("As", "4d", "Kh")
    g1.hole_cards = cards("5h", "5c", "Qc")  # Tie in rank (5), 5c < 5h by suit order

    mode = CrazyPineappleMode()
    events = mode.handle_intermediate_timeout(room)
    assert len(events) == 2

    assert [c.code for c in host.hole_cards] == ["As", "Kh"]
    assert host.discarded_card == Card.from_code("4d")

    assert [c.code for c in g1.hole_cards] == ["5h", "Qc"]
    assert g1.discarded_card == Card.from_code("5c")

