import asyncio

from engine.orchestrator import GameOrchestrator
from engine.registry import eligible_modes_for, list_categories, list_game_modes
from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus


def _run(coro):
    return asyncio.run(coro)


async def _dummy_emit(pid, msg_type, payload, seq):
    pass


def test_categories_and_eligible_pool_filtering() -> None:
    cats = {c["id"] for c in list_categories()}
    assert {"all", "holdem", "omaha", "wilds", "multimodes", "draw", "special"}.issubset(cats)
    modes = {m["name"]: m["category"] for m in list_game_modes()}
    assert modes["holdem"] == "holdem"
    assert modes["seven_card_double"] == "holdem"
    assert modes["pineapple"] == "omaha"
    assert modes["hilo_omaha"] == "omaha"
    assert modes["omaha"] == "omaha"
    assert modes["joker_holdem"] == "wilds"
    assert modes["pokerpatti"] == "multimodes"
    assert modes["poker21"] == "multimodes"
    assert modes["seven77"] == "multimodes"
    assert modes["five_card_draw"] == "draw"
    assert modes["blackjack_mayhem"] == "special"

    # With 5 players, five_card_draw is eligible; with 6 players, it is excluded
    all_5 = {m.name for m in eligible_modes_for("all", 5)}
    all_6 = {m.name for m in eligible_modes_for("all", 6)}
    assert "five_card_draw" in all_5
    assert "five_card_draw" not in all_6

    multimodes = {m.name for m in eligible_modes_for("multimodes", 4)}
    assert multimodes == {"pokerpatti", "poker21", "five55", "seven77", "nine99"}


def test_dealer_winner_random_and_polling_selection_policies() -> None:
    mgr = RoomManager()
    room, host = mgr.create_room("Host", {"mode_selection_policy": "dealer"}, initial_stack=1000)
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)
    _, p3, _ = mgr.knock_to_join(room.room_id, "Cara")
    mgr.approve_player(room.room_id, host.player_id, p3.player_id, 1000)

    orch = GameOrchestrator(mgr, _dummy_emit, runout_delay_s=0)

    # 1. Dealer selection
    ok, err = _run(orch.start_hand(room))
    assert ok, err
    assert room.status == RoomStatus.MODE_SELECT
    sel = room.pending_mode_selection
    assert sel["policy"] == "dealer"
    picker_id = sel["selector_id"]
    other_id = p2.player_id if picker_id != p2.player_id else p3.player_id

    ok_wrong, _ = _run(orch.handle_mode_selection(room, other_id, "omaha"))
    assert not ok_wrong
    ok_pick, err_pick = _run(orch.handle_mode_selection(room, picker_id, "omaha"))
    assert ok_pick, err_pick
    assert room.status == RoomStatus.PLAYING
    assert room.game_mode == "omaha"
    assert len(host.hole_cards) == 4

    # 2. Winner's Choice after a fold win by p2
    room.status = RoomStatus.BETWEEN_HANDS
    room.last_winner_ids = [p2.player_id]
    room.settings = room.settings.copy_with({"mode_selection_policy": "winner"})
    _run(orch.start_hand(room))
    assert room.status == RoomStatus.MODE_SELECT
    assert room.pending_mode_selection["policy"] == "winner"
    assert room.pending_mode_selection["selector_id"] == p2.player_id
    ok_win_pick, _ = _run(orch.handle_mode_selection(room, p2.player_id, "joker_holdem"))
    assert ok_win_pick
    assert room.game_mode == "joker_holdem"

    # 3. Weighted Polling (concludes immediately once all 3 vote)
    room.status = RoomStatus.BETWEEN_HANDS
    room.settings = room.settings.copy_with({"mode_selection_policy": "polling", "mode_category_filter": "holdem"})
    _run(orch.start_hand(room))
    assert room.status == RoomStatus.MODE_SELECT
    assert room.pending_mode_selection["policy"] == "polling"
    opts = room.pending_mode_selection["options"]
    assert set(opts).issubset({"holdem", "elevator", "haunted_holdem", "tictactoe", "double_pot", "three_two_one", "seven_card_double", "hilo_holdem"})
    _run(orch.handle_poll_vote(room, host.player_id, opts[0]))
    _run(orch.handle_poll_vote(room, p2.player_id, opts[0]))
    _run(orch.handle_poll_vote(room, p3.player_id, opts[-1]))
    assert room.status == RoomStatus.PLAYING
    assert room.game_mode in opts

    # 4. Random selection strictly respects category filter
    room.status = RoomStatus.BETWEEN_HANDS
    room.settings = room.settings.copy_with({"mode_selection_policy": "random", "mode_category_filter": "multimodes"})
    _run(orch.start_hand(room))
    assert room.status == RoomStatus.PLAYING
    assert room.game_mode in ("pokerpatti", "poker21", "five55", "seven77", "nine99")


def test_mode_announcement_popup_waits_before_deal() -> None:
    async def _scenario() -> None:
        mgr = RoomManager()
        room, host = mgr.create_room("Host", initial_stack=1000)
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

        events: list[str] = []

        async def _capture(pid, msg_type, payload, seq):
            events.append(msg_type)

        orch = GameOrchestrator(mgr, _capture, runout_delay_s=0.01, announce_delay_ms=40)
        ok, err = await orch.start_hand(room)
        assert ok, err
        assert room.status == RoomStatus.MODE_ANNOUNCE
        assert "hand:mode_announced" in events
        assert host.hole_cards == []

        await asyncio.sleep(0.08)
        assert room.status == RoomStatus.PLAYING
        assert len(host.hole_cards) == 2

    asyncio.run(_scenario())


def test_sit_out_pays_only_first_missed_blind_into_pot() -> None:
    mgr = RoomManager()
    room, p0 = mgr.create_room("P0", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
    _, p1, _ = mgr.knock_to_join(room.room_id, "P1")
    mgr.approve_player(room.room_id, p0.player_id, p1.player_id, 1000)
    _, p2, _ = mgr.knock_to_join(room.room_id, "P2")
    mgr.approve_player(room.room_id, p0.player_id, p2.player_id, 1000)

    orch = GameOrchestrator(mgr, _dummy_emit, runout_delay_s=0)

    # Hand 1: all 3 play -> dealer=0, SB=1, BB=2
    _run(orch.start_hand(room))
    assert room.last_bb_seat == 2
    room.status = RoomStatus.BETWEEN_HANDS
    mgr.finalize_hand_and_promote_staged(room)
    for p in room.seated_players():
        p.stack = 1000

    # P0 sits out!
    # Hand 2 (2P Heads-Up): dealer=1(SB), BB stays 2 -> BB has not reached Seat 0 yet ($0)
    p0.wants_sit_out = True
    p0.status = PlayerStatus.SITTING_OUT
    _run(orch.start_hand(room))
    assert room.last_bb_seat == 2
    assert p0.stack == 1000
    assert not p0.paid_first_sitout_blind

    # Hand 3: dealer=2(SB), BB rotates past Seat 0 to Seat 1 -> Seat 0 pays first missed BB ($20)
    room.status = RoomStatus.BETWEEN_HANDS
    _run(orch.start_hand(room))
    assert room.last_bb_seat == 1
    assert p0.paid_first_sitout_blind is True
    assert p0.stack == 980
    assert room.hand_state.dead_contributions.get(p0.player_id) == 20

    # Hand 4 & Hand 5: P0 remains sitting out -> subsequent blinds are skipped ($0 deducted)
    room.status = RoomStatus.BETWEEN_HANDS
    _run(orch.start_hand(room))
    room.status = RoomStatus.BETWEEN_HANDS
    _run(orch.start_hand(room))
    assert p0.stack == 980
    assert p0.player_id not in room.hand_state.dead_contributions


def test_exact_balance_modification_approval_and_host_self_edit() -> None:
    mgr = RoomManager()
    room, host = mgr.create_room("Host", initial_stack=1000)
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

    # Host modifies self -> skips approval & updates stack immediately + logs
    ok, err, _, needs_approval, staged = mgr.propose_exact_balance(
        room.room_id, host.player_id, host.player_id, 3450
    )
    assert ok, err
    assert not needs_approval
    assert not staged
    assert host.stack == 3450
    assert any("self balance" in entry.lower() for entry in room.dealer_log)

    # Host proposes balance change for p2 -> pending approval until p2 responds
    ok2, err2, _, needs_app2, _ = mgr.propose_exact_balance(
        room.room_id, host.player_id, p2.player_id, 2500
    )
    assert ok2, err2
    assert needs_app2
    assert p2.pending_balance_proposal == 2500
    assert p2.stack == 1000

    # Decline keeps original stack
    ok_dec, _, _, res_bal, _ = mgr.respond_balance_proposal(room.room_id, p2.player_id, accept=False)
    assert ok_dec
    assert res_bal is None
    assert p2.stack == 1000

    # Propose & accept updates exact balance
    mgr.propose_exact_balance(room.room_id, host.player_id, p2.player_id, 2500)
    ok_acc, _, _, res_bal2, _ = mgr.respond_balance_proposal(room.room_id, p2.player_id, accept=True)
    assert ok_acc
    assert res_bal2 == 2500
    assert p2.stack == 2500
