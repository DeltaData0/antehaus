import asyncio
import pytest

from engine.orchestrator import GameOrchestrator
from engine.timer import TimerKind
from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus


def make_harness():
    mgr = RoomManager()
    events: dict[str, list[dict]] = {}

    async def emit(pid: str, msg_type: str, payload: dict, seq):
        events.setdefault(pid, []).append({"type": msg_type, "payload": payload, "seq": seq})

    orch = GameOrchestrator(mgr, emit, runout_delay_s=0.0)
    return mgr, orch, events


@pytest.mark.asyncio
async def test_crazy_pineapple_all_in_runout_pauses_at_discard():
    """Guardrail #3: All-in pre-flop in Crazy Pineapple must pause after Flop for discard before Turn/River."""
    mgr, orch, events = make_harness()
    room, p1 = mgr.create_room("Host", initial_stack=500)
    room.game_mode = "pineapple"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Challenger")
    mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 500)

    ok, err = await orch.start_hand(room)
    assert ok, err
    assert len(p1.hole_cards) == 3
    assert len(p2.hole_cards) == 3

    # Verify projections never leak opponent hole cards
    proj_p1 = orch.project_room_state(room, p1.player_id)
    for p_dict in proj_p1["players"]:
        if p_dict["player_id"] == p2.player_id:
            assert "hole_cards" not in p_dict
            assert p_dict["card_count"] == 3

    # P1 (dealer/SB) goes all-in, P2 calls all-in
    active = room.hand_state.betting.active_player_id
    assert active == p1.player_id
    await orch.handle_player_action(room, p1.player_id, "all_in")
    await orch.handle_player_action(room, p2.player_id, "all_in")

    # Flop dealt, and runout MUST stop in 'discard' phase BEFORE Turn & River!
    assert room.hand_state.phase == "discard"
    assert len(room.hand_state.community_cards) == 3

    # Test Pause & Resume during discard phase!
    ok_p, _ = await orch.pause_game(room, p1.player_id)
    assert ok_p and room.status == RoomStatus.PAUSED
    ok_blocked, _ = await orch.handle_intermediate_submission(room, p1.player_id, {"card_index": 0})
    assert not ok_blocked
    await orch.resume_game(room, p1.player_id)
    assert room.status == RoomStatus.PLAYING

    # Both players discard -> Turn & River run out -> Showdown concludes hand!
    await orch.handle_intermediate_submission(room, p1.player_id, {"card_index": 0})
    assert room.hand_state.phase == "discard"  # Still waiting for p2
    await orch.handle_intermediate_submission(room, p2.player_id, {"card_index": 2})

    assert len(room.hand_state.community_cards) == 5
    assert room.hand_state.phase == "showdown"
    assert room.status == RoomStatus.BETWEEN_HANDS
    assert p1.stack + p2.stack == 1000


@pytest.mark.asyncio
async def test_pokerpatti_full_hand_partition_after_river_and_rabbit_vote_on_fold():
    mgr, orch, _ = make_harness()
    room, p1 = mgr.create_room("Host", initial_stack=1000)
    room.game_mode = "pokerpatti"
    _, p2, _ = mgr.knock_to_join(room.room_id, "Villain")
    mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

    await orch.start_hand(room)
    assert len(p1.hole_cards) == 5
    assert len(p2.hole_cards) == 5

    # Check/Call through preflop, flop, turn, river
    # Preflop: p1 (SB/dealer) calls 10, p2 (BB) checks
    await orch.handle_player_action(room, p1.player_id, "call")
    await orch.handle_player_action(room, p2.player_id, "check")
    assert room.hand_state.phase == "flop"

    for expected_phase in ("flop", "turn", "river"):
        assert room.hand_state.phase == expected_phase
        # Post-flop: p2 (BB) acts first, p1 (dealer) acts last
        await orch.handle_player_action(room, p2.player_id, "check")
        await orch.handle_player_action(room, p1.player_id, "check")

    # After River betting, phase MUST be 'partition' before showdown reveal
    assert room.hand_state.phase == "partition"
    assert len(room.hand_state.community_cards) == 5

    await orch.handle_intermediate_submission(
        room, p1.player_id, {"tp_indices": [0, 1, 2], "he_indices": [3, 4]}
    )
    await orch.handle_intermediate_submission(
        room, p2.player_id, {"tp_indices": [0, 2, 4], "he_indices": [1, 3]}
    )
    assert room.hand_state.phase == "showdown"
    assert room.status == RoomStatus.BETWEEN_HANDS
    assert p1.stack + p2.stack == 2000

    # Hand 2: early fold preflop -> triggers Rabbit Hunting Vote!
    room.next_game_mode = "holdem"
    await orch.start_hand(room)
    assert room.game_mode == "holdem"
    folder_id = room.hand_state.betting.active_player_id
    other_id = p2.player_id if folder_id == p1.player_id else p1.player_id
    await orch.handle_player_action(room, folder_id, "fold")

    assert room.status == RoomStatus.RABBIT_VOTE
    assert room.hand_state.rabbit_vote is not None

    # Post-fold: self cards remain visible, opponent cards remain hidden!
    proj_folder = orch.project_room_state(room, folder_id)
    by_pid = {p["player_id"]: p for p in proj_folder["players"]}
    assert len(by_pid[folder_id]["hole_cards"]) == 2
    assert "hole_cards" not in by_pid[other_id]
    assert proj_folder["hand"]["showdown_result"]["revealed_hands"] == {}

    # Choice to show cards before next round
    ok_show, err_show = await orch.show_player_cards(room, folder_id)
    assert ok_show, err_show
    proj_other = orch.project_room_state(room, other_id)
    assert folder_id in proj_other["hand"]["showdown_result"]["revealed_hands"]

    await orch.handle_rabbit_vote(room, p1.player_id, True)
    # 1 of 2 with threshold 0.5 -> required_yes = ceil(1.0) = 1 -> passes immediately!
    assert room.status == RoomStatus.BETWEEN_HANDS
    assert len(room.hand_state.rabbit_revealed_cards) == 5


@pytest.mark.asyncio
async def test_fold_clears_betting_and_blocks_post_rabbit_betting():
    """Regression: Folding on uncontested win must clear active turn and reject bets during/after rabbit vote."""
    mgr, orch, _ = make_harness()
    room, p1 = mgr.create_room("Host", initial_stack=1000)
    _, p2, _ = mgr.knock_to_join(room.room_id, "Villain")
    mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

    await orch.start_hand(room)
    folder_id = room.hand_state.betting.active_player_id
    winner_id = p2.player_id if folder_id == p1.player_id else p1.player_id

    ok, err = await orch.handle_player_action(room, folder_id, "fold")
    assert ok, err
    assert room.status == RoomStatus.RABBIT_VOTE
    assert room.hand_state.betting is None
    assert room.hand_state.phase == "showdown"

    # Neither folder nor winner has turn_info or active_player_id
    for pid in (folder_id, winner_id):
        proj = orch.project_room_state(room, pid)
        assert proj["hand"]["active_player_id"] is None
        assert proj["hand"]["turn_info"] is None
        assert pid in proj["hand"]["rabbit_vote"]["eligible_voter_ids"]

    # Betting during RABBIT_VOTE must be rejected
    ok_bet_rv, _ = await orch.handle_player_action(room, folder_id, "raise", 100)
    assert not ok_bet_rv

    # Vote yes to reveal remaining board cards, then try betting again -> must still be rejected!
    stacks_before = (p1.stack, p2.stack)
    await orch.handle_rabbit_vote(room, folder_id, True)
    assert room.status == RoomStatus.BETWEEN_HANDS
    assert len(room.hand_state.rabbit_revealed_cards) == 5

    ok_bet_after, _ = await orch.handle_player_action(room, folder_id, "call")
    assert not ok_bet_after
    ok_check_after, _ = await orch.handle_player_action(room, winner_id, "check")
    assert not ok_check_after
    assert (p1.stack, p2.stack) == stacks_before


@pytest.mark.asyncio
async def test_pokerpatti_rejects_duplicate_partition_and_kick_advances_phase():
    mgr, orch, _ = make_harness()
    room, p1 = mgr.create_room("Host", initial_stack=1000)
    room.game_mode = "pokerpatti"
    _, p2, _ = mgr.knock_to_join(room.room_id, "P2")
    mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)
    _, p3, _ = mgr.knock_to_join(room.room_id, "P3")
    mgr.approve_player(room.room_id, p1.player_id, p3.player_id, 1000)

    await orch.start_hand(room)
    # Fast-forward all-in so flop/turn/river run out to partition
    for _ in range(3):
        active = room.hand_state.betting.active_player_id
        await orch.handle_player_action(room, active, "all_in")

    assert room.hand_state.phase == "partition"
    ok1, err1 = await orch.handle_intermediate_submission(
        room, p1.player_id, {"tp_indices": [0, 1, 2], "he_indices": [3, 4]}
    )
    assert ok1, err1

    # Duplicate partition submission must be rejected
    ok_dup, _ = await orch.handle_intermediate_submission(
        room, p1.player_id, {"tp_indices": [2, 3, 4], "he_indices": [0, 1]}
    )
    assert not ok_dup

    await orch.handle_intermediate_submission(
        room, p2.player_id, {"tp_indices": [0, 1, 2], "he_indices": [3, 4]}
    )
    assert room.hand_state.phase == "partition"  # Still waiting on p3

    # Kicking p3 (the last un-partitioned player) advances immediately to showdown
    ok_kick, err_kick = await orch.kick_player_safely(room, p1.player_id, p3.player_id)
    assert ok_kick, err_kick
    assert room.hand_state.phase == "showdown"
    assert room.status == RoomStatus.BETWEEN_HANDS


@pytest.mark.asyncio
async def test_auto_deal_schedules_after_showdown_and_stops_when_disabled_or_underfunded():
    mgr = RoomManager()

    async def emit(pid: str, msg_type: str, payload: dict, seq):
        pass

    orch = GameOrchestrator(mgr, emit, runout_delay_s=0.0, auto_deal_delay_ms=60)
    room, host = mgr.create_room("Host", {"rabbit_hunting_enabled": False}, initial_stack=1000)
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

    # Non-host rejected
    ok_nonhost, _ = await orch.set_auto_deal(room, p2.player_id, True)
    assert not ok_nonhost

    # Host enables Auto-Deal -> schedules TimerKind.AUTO_DEAL and deals Hand #1 automatically
    ok_en, err_en = await orch.set_auto_deal(room, host.player_id, True)
    assert ok_en, err_en
    assert room.auto_deal_enabled is True
    assert room.timer_controller.kind == TimerKind.AUTO_DEAL

    await asyncio.sleep(0.12)
    assert room.hand_number == 1
    assert room.status == RoomStatus.PLAYING

    # Finish Hand #1 via fold -> schedules Auto-Deal automatically for Hand #2
    active = room.hand_state.betting.active_player_id
    await orch.handle_player_action(room, active, "fold")
    assert room.status == RoomStatus.BETWEEN_HANDS
    assert room.timer_controller.kind == TimerKind.AUTO_DEAL

    await asyncio.sleep(0.12)
    assert room.hand_number == 2
    assert room.status == RoomStatus.PLAYING

    # Disabling Auto-Deal stops subsequent automatic dealing
    ok_dis, _ = await orch.set_auto_deal(room, host.player_id, False)
    assert ok_dis and not room.auto_deal_enabled

    active2 = room.hand_state.betting.active_player_id
    await orch.handle_player_action(room, active2, "fold")
    assert room.status == RoomStatus.BETWEEN_HANDS
    assert room.timer_controller.kind is None

    # Re-enable Auto-Deal between hands when < 2 funded seated players -> disables automatically
    await orch.set_auto_deal(room, host.player_id, True)
    assert room.auto_deal_enabled
    p2.wants_sit_out = True
    await asyncio.sleep(0.12)
    assert room.hand_number == 2
    assert room.auto_deal_enabled is False



