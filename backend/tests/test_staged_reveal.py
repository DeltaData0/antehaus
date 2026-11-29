import asyncio

from engine.deck import Card
from engine.orchestrator import GameOrchestrator
from rooms.manager import RoomManager
from rooms.models import RoomStatus


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_pokerpatti_staged_reveal_holdem_first_privacy_and_winning_cards() -> None:
    async def _scenario() -> None:
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        room.game_mode = "pokerpatti"
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

        captured_events: list[str] = []

        async def _emit(pid, msg_type, payload, seq):
            captured_events.append(msg_type)

        orch = GameOrchestrator(mgr, _emit, runout_delay_s=0.01, announce_delay_ms=0, reveal_delay_ms=500)
        await orch.start_hand(room, skip_announce=True)

        # Match SB/BB so both are eligible in Main Pot, then jump to partition
        first = room.hand_state.betting.active_player_id
        await orch.handle_player_action(room, first, "call")

        hand = room.hand_state
        assert hand is not None
        p1.hole_cards = _cards("9s", "5d", "3c", "As", "Ah")  # Strong HE (Trip Aces), Weak TP
        p2.hole_cards = _cards("Qh", "Jh", "Th", "Kd", "2c")  # Pure Seq TP, Weak HE
        hand.community_cards = _cards("Ac", "7d", "4h", "8s", "3s")
        hand.community_boards = [list(hand.community_cards)]
        hand.round_index = 3
        hand.phase = "partition"
        hand.betting = None

        await orch.handle_intermediate_submission(room, p1.player_id, {"tp_indices": [0, 1, 2], "he_indices": [3, 4]})
        await orch.handle_intermediate_submission(room, p2.player_id, {"tp_indices": [0, 1, 2], "he_indices": [3, 4]})

        # Stage 0 must be Hold'em first!
        assert hand.phase == "reveal"
        assert hand.reveal_stage_index == 0
        assert "hand:reveal_stage" in captured_events

        proj_p1 = orch.project_room_state(room, p1.player_id)
        stage0 = proj_p1["hand"]["current_reveal_stage"]
        assert stage0["key"] == "he"
        assert stage0["title"] == "Hold'em Pot"
        assert stage0["winners"] == [p1.player_id]
        # Winning 5-card hand includes hole Aces + board Ac, 8s, 7d
        assert {"As", "Ah", "Ac"}.issubset(set(stage0["winning_card_codes"]))

        # Privacy: p1 MUST NOT see p2's Stage 1 tp_hand during Stage 0!
        p2_public_at_s0 = next(pl for pl in proj_p1["players"] if pl["player_id"] == p2.player_id)
        assert "he_hand" in p2_public_at_s0
        assert "tp_hand" not in p2_public_at_s0
        assert "tp_hand" not in proj_p1["hand"]["showdown_result"]["revealed_hands"][p2.player_id]

        # Advance to Stage 1 (Teen Patti)
        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.phase == "reveal"
        assert hand.reveal_stage_index == 1
        proj_p1_s1 = orch.project_room_state(room, p1.player_id)
        stage1 = proj_p1_s1["hand"]["current_reveal_stage"]
        assert stage1["key"] == "tp"
        assert stage1["winners"] == [p2.player_id]
        assert set(stage1["winning_card_codes"]) == {"Qh", "Jh", "Th"}

        # Now p2's tp_hand IS visible
        p2_public_at_s1 = next(pl for pl in proj_p1_s1["players"] if pl["player_id"] == p2.player_id)
        assert "tp_hand" in p2_public_at_s1

        # Final stage completion concludes showdown & awards chips
        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.phase == "showdown"
        assert room.status == RoomStatus.BETWEEN_HANDS
        assert p1.stack + p2.stack == 2000

    asyncio.run(_scenario())


def test_three_two_one_top_to_down_reveal_and_double_pot_instant() -> None:
    async def _scenario() -> None:
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        room.game_mode = "three_two_one"
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0.01, announce_delay_ms=0, reveal_delay_ms=500)
        await orch.start_hand(room, skip_announce=True)

        hand = room.hand_state
        assert hand is not None
        p1.hole_cards = _cards("As", "Ah", "Ad", "Ks", "Kd", "2c")
        p2.hole_cards = _cards("9s", "8s", "7s", "Qh", "Qd", "Jc")
        hand.community_boards = [
            _cards("Ac", "5d", "3h", "10c", "4s"),
            _cards("Qs", "Qc", "6d", "4h", "2d"),
            _cards("Js", "Jh", "Jd", "7c", "8h"),
        ]
        hand.community_cards = list(hand.community_boards[0])
        hand.round_index = 3
        hand.phase = "partition"
        hand.betting = None

        await orch.handle_intermediate_submission(room, p1.player_id, {"groups": [[0, 1, 2], [3, 4], [5]]})
        await orch.handle_intermediate_submission(room, p2.player_id, {"groups": [[0, 1, 2], [3, 4], [5]]})

        # Stage 0: Board 1 (3+2) top-to-down; Stage 1 & 2 stay hidden from opponent
        assert hand.phase == "reveal"
        assert hand.reveal_stage_index == 0
        proj0 = orch.project_room_state(room, p2.player_id)
        assert proj0["hand"]["current_reveal_stage"]["board_index"] == 0
        p1_s0 = next(pl for pl in proj0["players"] if pl["player_id"] == p1.player_id)
        assert len(p1_s0["split_hands"]) == 1

        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.reveal_stage_index == 1
        proj1 = orch.project_room_state(room, p2.player_id)
        assert proj1["hand"]["current_reveal_stage"]["board_index"] == 1
        p1_s1 = next(pl for pl in proj1["players"] if pl["player_id"] == p1.player_id)
        assert len(p1_s1["split_hands"]) == 2

        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.reveal_stage_index == 2
        proj2 = orch.project_room_state(room, p2.player_id)
        assert proj2["hand"]["current_reveal_stage"]["board_index"] == 2
        p1_s2 = next(pl for pl in proj2["players"] if pl["player_id"] == p1.player_id)
        assert len(p1_s2["split_hands"]) == 3

        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.phase == "showdown"
        assert room.status == RoomStatus.BETWEEN_HANDS

        # Verify Double Pot remains instant showdown (no staged reveal)
        room.game_mode = "double_pot"
        await orch.start_hand(room, skip_announce=True)
        h2 = room.hand_state
        assert h2 is not None
        h2.community_boards = [
            _cards("Ac", "5d", "3h", "10c", "4s"),
            _cards("Qs", "Qc", "6d", "4h", "2d"),
        ]
        h2.community_cards = list(h2.community_boards[0])
        h2.round_index = 3
        h2.phase = "river"
        h2.betting = None
        await orch._advance_to_next_street_or_showdown(room, __import__("engine.double_pot", fromlist=["DoublePotMode"]).DoublePotMode())
        assert h2.phase == "showdown"
        assert room.status == RoomStatus.BETWEEN_HANDS
        proj_dp = orch.project_room_state(room, p1.player_id)
        dp_stage = proj_dp["hand"]["current_reveal_stage"]
        assert dp_stage is not None
        assert dp_stage["board_index"] is None
        assert len(dp_stage["winning_card_codes"]) >= 5

    asyncio.run(_scenario())


def test_non_split_modes_emit_winning_card_codes():
    from engine.holdem import TexasHoldemMode
    from engine.joker_holdem import JokerHoldemMode
    from engine.omaha import OmahaMode
    from engine.five_card_draw import FiveCardDrawMode
    from rooms.models import Player

    p1 = Player(player_id="p1", display_name="Alice", session_token="s1", seat_index=0, stack=1000)
    p2 = Player(player_id="p2", display_name="Bob", session_token="s2", seat_index=1, stack=1000)

    # Hold'em: p1 has As Ah on board Ad Ks Qh 7c 2d -> winning 5 cards must include As, Ah, Ad, Ks, Qh
    p1.hole_cards = _cards("As", "Ah")
    p2.hole_cards = _cards("9c", "8c")
    he_res = TexasHoldemMode().evaluate_showdown(
        [p1, p2], _cards("Ad", "Ks", "Qh", "7c", "2d"), {"p1": 50, "p2": 50}, set(), 0
    )
    stage_he = he_res["reveal_stages"][0]
    assert stage_he["board_index"] == 0
    assert set(stage_he["winning_card_codes"]) == {"As", "Ah", "Ad", "Ks", "Qh"}

    # Omaha: must use exact 2 hole + 3 board even if 4 hearts are on the board
    p1.hole_cards = _cards("As", "Kd", "2c", "3c")
    p2.hole_cards = _cards("4h", "5d", "6c", "7d")
    om_res = OmahaMode().evaluate_showdown(
        [p1, p2], _cards("Ah", "Kh", "Qh", "Jh", "9s"), {"p1": 50, "p2": 50}, set(), 0
    )
    stage_om = om_res["reveal_stages"][0]
    assert stage_om["board_index"] == 0
    assert len(stage_om["winning_card_codes"]) == 5
    assert {"As", "Kd"}.issubset(set(stage_om["winning_card_codes"]))

    # Joker Hold'em: wild joker counts in winning_card_codes
    joker = Card(rank=15, suit="j")
    p1.hole_cards = [joker, _cards("As")[0]]
    p2.hole_cards = _cards("2c", "7d")
    jk_res = JokerHoldemMode().evaluate_showdown(
        [p1, p2], _cards("Ah", "Ad", "Ac", "9s", "4d"), {"p1": 50, "p2": 50}, set(), 0
    )
    stage_jk = jk_res["reveal_stages"][0]
    assert joker.code in stage_jk["winning_card_codes"]
    assert len(stage_jk["winning_card_codes"]) == 5

    # 5 Card Draw: no board, 5 hole cards highlighted
    p1.hole_cards = _cards("As", "Ks", "Qs", "Js", "Ts")
    p2.hole_cards = _cards("2c", "2d", "5h", "7s", "9c")
    fd_res = FiveCardDrawMode().evaluate_showdown(
        [p1, p2], [], {"p1": 50, "p2": 50}, set(), 0
    )
    stage_fd = fd_res["reveal_stages"][0]
    assert stage_fd["board_index"] is None
    assert set(stage_fd["winning_card_codes"]) == {"As", "Ks", "Qs", "Js", "Ts"}
