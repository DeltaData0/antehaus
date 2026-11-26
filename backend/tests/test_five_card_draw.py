import asyncio

from engine.deck import Card
from engine.orchestrator import GameOrchestrator
from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus


def _run(coro):
    return asyncio.run(coro)


async def _dummy_emit(pid, msg_type, payload, seq):
    pass


def test_five_card_draw_lifecycle_and_swap() -> None:
    mgr = RoomManager()
    room, host = mgr.create_room("Host", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
    room.game_mode = "five_card_draw"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

    orch = GameOrchestrator(mgr, _dummy_emit, runout_delay_s=0)
    ok, err = _run(orch.start_hand(room))
    assert ok, err
    assert room.hand_state.phase == "predraw"
    assert len(host.hole_cards) == 5
    assert len(p2.hole_cards) == 5
    assert room.hand_state.community_cards == []

    # Pre-draw betting: SB (host) calls 10, BB (p2) checks -> moves to "draw"
    first_id = room.hand_state.betting.active_player_id
    second_id = p2.player_id if first_id == host.player_id else host.player_id
    ok, err = _run(orch.handle_player_action(room, first_id, "call"))
    assert ok, err
    ok, err = _run(orch.handle_player_action(room, second_id, "check"))
    assert ok, err
    assert room.hand_state.phase == "draw"

    old_host_cards = list(host.hole_cards)
    # Host swaps indices 0, 2, 4; Bob stands pat (0 swaps)
    ok, err = _run(orch.handle_intermediate_submission(room, host.player_id, {"discard_indices": [0, 2, 4]}))
    assert ok, err
    assert host.hole_cards[1] == old_host_cards[1]
    assert host.hole_cards[3] == old_host_cards[3]
    assert host.hole_cards[0] != old_host_cards[0]

    ok, err = _run(orch.handle_intermediate_submission(room, p2.player_id, {"discard_indices": []}))
    assert ok, err
    assert room.hand_state.phase == "postdraw"
    assert room.hand_state.community_cards == []

    # Post-draw betting -> check, check -> showdown
    first_post = room.hand_state.betting.active_player_id
    second_post = p2.player_id if first_post == host.player_id else host.player_id
    _run(orch.handle_player_action(room, first_post, "check"))
    _run(orch.handle_player_action(room, second_post, "check"))

    assert room.status == RoomStatus.BETWEEN_HANDS
    assert room.hand_state.phase == "showdown"
    assert sum(p.stack for p in room.seated_players()) == 2000


def test_five_card_draw_locked_above_five_players_and_safe_at_five() -> None:
    mgr = RoomManager()
    room, host = mgr.create_room("Host", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
    room.game_mode = "five_card_draw"
    players = [host]
    for i in range(4):
        _, p, _ = mgr.knock_to_join(room.room_id, f"P{i+2}")
        mgr.approve_player(room.room_id, host.player_id, p.player_id, 1000)
        players.append(p)

    orch = GameOrchestrator(mgr, _dummy_emit, runout_delay_s=0)
    ok, err = _run(orch.start_hand(room))
    assert ok, err
    # Verify all 5 players can swap 5 cards (25 + 25 = 50 <= 52 deck)
    for p in players:
        p.status = PlayerStatus.SEATED
    room.hand_state.phase = "draw"
    room.hand_state.betting = None
    for idx, p in enumerate(players[:-1]):
        ok, err = _run(orch.handle_intermediate_submission(room, p.player_id, {"discard_indices": [0, 1, 2, 3, 4]}))
        assert ok, err
    ok, err = _run(orch.handle_intermediate_submission(room, players[-1].player_id, {"discard_indices": [0, 1, 2, 3, 4]}))
    assert ok, err
    assert room.hand_state.deck.remaining_count == 2

    # Reset and add 6th player -> start_hand rejects without bumping hand_number
    room.status = RoomStatus.BETWEEN_HANDS
    _, p6, _ = mgr.knock_to_join(room.room_id, "P6")
    mgr.approve_player(room.room_id, host.player_id, p6.player_id, 1000)
    hand_before = room.hand_number
    ok, err = _run(orch.start_hand(room))
    assert not ok
    assert "at most 5 players" in err
    assert room.hand_number == hand_before

