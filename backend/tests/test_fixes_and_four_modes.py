import asyncio

from engine.blackjack_mayhem import BlackjackMayhemMode
from engine.deck import Card
from engine.hilo_omaha import HiLoOmahaMode
from engine.orchestrator import GameOrchestrator
from engine.pineapple import CrazyPineappleMode
from engine.poker21 import Poker21Mode
from engine.registry import get_game_mode, list_categories
from engine.seven_card_double import SevenCardDoubleMode
from evaluators.blackjack_eval import evaluate_blackjack_hand
from evaluators.lowball_eval import evaluate_5card_low_27
from rooms.codes import generate_room_code
from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_five_char_card_rank_room_codes():
    allowed = set("23456789TJQKA")
    for _ in range(50):
        code = generate_room_code()
        assert len(code) == 5
        assert set(code).issubset(allowed)


def test_entry_stack_stored_and_used_as_default():
    mgr = RoomManager()
    room, host = mgr.create_room("Host", {"small_blind": 25, "big_blind": 50}, initial_stack=5000)
    assert host.stack == 5000
    assert room.settings.entry_stack == 5000

    orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0)
    proj = orch.project_room_state(room, host.player_id)
    assert proj["settings"]["entry_stack"] == 5000


def test_uncalled_all_in_excess_immediately_returned():
    async def _run():
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 400)

        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0)
        await orch.start_hand(room, skip_announce=True)

        # Preflop heads-up: dealer acts first
        hand = room.hand_state
        assert hand is not None and hand.betting is not None
        first_id = hand.betting.active_player_id
        other_id = p2.player_id if first_id == p1.player_id else p1.player_id
        first = room.players[first_id]
        other = room.players[other_id]

        # Make first go all-in, second calls all-in -> whichever had 1000 must get 600 back immediately
        ok, err = await orch.handle_player_action(room, first.player_id, "all_in")
        assert ok, err
        ok, err = await orch.handle_player_action(room, other.player_id, "all_in" if other.stack > 0 else "call")
        if not ok:
            ok, err = await orch.handle_player_action(room, other.player_id, "call")
            assert ok, err

        # With runout_delay_s=0 the hand finishes to showdown; total payout must be 800 (400*2) and winner+loser stacks sum to 1400
        assert p1.stack + p2.stack == 1400
        res = hand.showdown_result
        assert res is not None
        assert len(res["pot_results"]) == 1
        assert res["pot_results"][0]["amount"] == 800

    asyncio.run(_run())


def test_crazy_pineapple_moved_to_omaha_with_exact_two_cards():
    mode = CrazyPineappleMode()
    assert mode.category == "omaha"
    # Even if board has 4 hearts, player with only 1 heart cannot make a flush (must use 2 hole cards)
    from rooms.models import Player

    p1 = Player(player_id="p1", session_token="s1", display_name="A", seat_index=0, stack=1000)
    p2 = Player(player_id="p2", session_token="s2", display_name="B", seat_index=1, stack=1000)
    p1.hole_cards = _cards("Ah", "2c")  # Only 1 heart -> cannot make flush! Best is One Pair (2s or board Aces?)
    p2.hole_cards = _cards("Ks", "Kc")  # Pocket Kings beats One Pair if p1 can't make flush
    board = _cards("9h", "7h", "5h", "3h", "Jd")

    res = mode.evaluate_showdown([p1, p2], board, {"p1": 50, "p2": 50}, set(), 0)
    assert res["winners"] == ["p2"]


def test_poker21_evaluation_and_staged_reveal():
    # Ace + Ace = 12 (22 would be bust, so soft Ace gives 12)
    s_aa, t_aa, _ = evaluate_blackjack_hand(_cards("As", "Ah"))
    assert t_aa == 12 and s_aa == 12
    s_ak, t_ak, _ = evaluate_blackjack_hand(_cards("As", "Kh"))
    assert t_ak == 21 and s_ak == 21
    s_akq, t_akq, _ = evaluate_blackjack_hand(_cards("As", "Kh", "Qd"))
    assert t_akq == 21
    s_bust, t_bust, _ = evaluate_blackjack_hand(_cards("Ks", "Qh", "2d"))
    assert t_bust == 22 and s_bust < 0

    async def _run():
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        room.game_mode = "poker21"
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0.01, announce_delay_ms=0, reveal_delay_ms=500)
        await orch.start_hand(room, skip_announce=True)
        hand = room.hand_state
        assert hand is not None
        assert len(p1.hole_cards) == 4

        p1.hole_cards = _cards("As", "Kh", "9c", "8c")
        p2.hole_cards = _cards("10s" if False else "Ts", "9d", "Kd", "Ks")
        hand.community_cards = _cards("2c", "3c", "4c", "Jd", "5h")
        hand.community_boards = [list(hand.community_cards)]
        hand.round_index = 3
        hand.phase = "partition"
        hand.betting = None

        await orch.handle_intermediate_submission(room, p1.player_id, {"tp_indices": [0, 1], "he_indices": [2, 3]})
        await orch.handle_intermediate_submission(room, p2.player_id, {"tp_indices": [0, 1], "he_indices": [2, 3]})

        assert hand.phase == "reveal"
        assert hand.reveal_stage_index == 0
        # Stage 0: Hold'em pot (p1 flushes 9c 8c) -> tp_hand hidden from p2
        proj0 = orch.project_room_state(room, p2.player_id)
        assert proj0["hand"]["current_reveal_stage"]["title"] == "Hold'em Pot"
        p1_view = next(pl for pl in proj0["players"] if pl["player_id"] == p1.player_id)
        assert "tp_hand" not in p1_view

        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.reveal_stage_index == 1
        proj1 = orch.project_room_state(room, p2.player_id)
        assert proj1["hand"]["current_reveal_stage"]["title"] == "Blackjack 21 Pot"
        assert proj1["hand"]["current_reveal_stage"]["winners"] == [p1.player_id]

        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.phase == "showdown"

    asyncio.run(_run())


def test_blackjack_mayhem_natural_stand_bounty_hit_21_and_bust():
    async def _run():
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        room.game_mode = "blackjack_mayhem"
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)
        _, p3, _ = mgr.knock_to_join(room.room_id, "Charlie")
        mgr.approve_player(room.room_id, p1.player_id, p3.player_id, 1000)

        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0, reveal_delay_ms=0)
        await orch.start_hand(room, skip_announce=True)
        hand = room.hand_state
        assert hand is not None and hand.betting is not None

        # Finish preflop betting quickly (everyone calls / checks)
        while hand.phase == "preflop" and hand.betting and hand.betting.active_player_id:
            act_id = hand.betting.active_player_id
            pl = room.players[act_id]
            act = "call" if hand.betting.current_bet > pl.current_bet else "check"
            ok, err = await orch.handle_player_action(room, act_id, act)
            assert ok, err

        assert hand.phase == "blackjack_hit"
        assert hand.blackjack_active_id is not None

        # Set controlled cards for ordered Hit queue [q0, q1, q2]
        q0 = room.players[hand.blackjack_queue[0]]
        q1 = room.players[hand.blackjack_queue[1]]
        q2 = room.players[hand.blackjack_queue[2]]

        q0.hole_cards = _cards("As", "Kh")  # Natural 21! Does not auto-stand; can choose Hit or Stand!
        q1.hole_cards = _cards("Ts", "Qh")  # 20 -> hit will likely bust if >1 card (or test controlled deck)
        q2.hole_cards = _cards("9d", "Td")  # 19 -> hits 2 to score 21!

        # Stack next 2 draws from cursor: q1 gets 5c (bust 25), q2 gets 2c (hits 21!)
        hand.deck._cards[hand.deck._cursor : hand.deck._cursor + 2] = _cards("5c", "2c")

        q0_stack_before = q0.stack
        q1_stack_before = q1.stack
        q2_stack_before = q2.stack

        # q0 chooses Stand on Natural 21 -> earns BB (20) from q1 and q2 = +40!
        ok, err = await orch.handle_blackjack_action(room, q0.player_id, "stand")
        assert ok, err
        assert q0.stack == q0_stack_before + 40
        assert q1.stack == q1_stack_before - 20
        assert q2.stack == q2_stack_before - 20

        # q1 hits 5c -> Busts (25) and folds!
        assert hand.blackjack_active_id == q1.player_id
        ok, err = await orch.handle_blackjack_action(room, q1.player_id, "hit")
        assert ok, err
        assert q1.status == PlayerStatus.FOLDED

        # q2 hits 2c -> Scores 21! Even folded/busted q1 + q0 must pay BB (20 each = +40), and q2's turn ends -> Flop opens!
        assert hand.blackjack_active_id == q2.player_id
        ok, err = await orch.handle_blackjack_action(room, q2.player_id, "hit")
        assert ok, err
        assert q2.stack == (q2_stack_before - 20) + 40
        assert q1.stack == q1_stack_before - 40
        assert q0.stack == (q0_stack_before + 40) - 20

        # Flop should now be open!
        assert hand.phase == "flop"
        assert len(hand.community_cards) == 3

    asyncio.run(_run())


def test_seven_card_double_and_hilo_omaha_27_lowball():
    cats = {c["id"] for c in list_categories()}
    assert "special" in cats
    for name in ("poker21", "blackjack_mayhem", "seven_card_double", "hilo_omaha"):
        get_game_mode(name)

    mode_7 = SevenCardDoubleMode()
    assert mode_7.hole_card_count == 7
    assert mode_7.max_players_limit == 6

    # 2-7 Lowball: 2-3-4-5-7 offsuit strictly beats A-2-3-4-5 (Ace is high!)
    s_wheel_lo, _ = evaluate_5card_low_27(_cards("As", "2d", "3c", "4h", "5s"))
    s_nut_lo, _ = evaluate_5card_low_27(_cards("2s", "3d", "4c", "5h", "7s"))
    assert s_nut_lo < s_wheel_lo

    from rooms.models import Player
    p1 = Player(player_id="p1", session_token="s1", display_name="Hi", seat_index=0, stack=1000)
    p2 = Player(player_id="p2", session_token="s2", display_name="Lo", seat_index=1, stack=1000)
    # p1 makes Ace-high Straight Flush / Royal Flush (terrible Low); p2 makes 2-3-4-5-7 offsuit Low
    p1.hole_cards = _cards("As", "Ks", "Kd", "Kc")
    p2.hole_cards = _cards("2c", "3d", "8h", "9c")
    board = _cards("Qs", "Js", "Ts", "5h", "7s")
    hilo_res = HiLoOmahaMode().evaluate_showdown([p1, p2], board, {"p1": 100, "p2": 100}, set(), 0)
    assert hilo_res["total_payouts"] == {"p1": 100, "p2": 100}
    assert len(hilo_res["reveal_stages"]) == 2
    assert hilo_res["reveal_stages"][0]["title"] == "High Hand Pot"
    assert hilo_res["reveal_stages"][1]["title"] == "Low (2-7) Hand Pot"


def test_hilo_omaha_and_hilo_holdem_staged_reveals():
    from engine.hilo_holdem import HiLoHoldemMode

    mode_hh = get_game_mode("hilo_holdem")
    assert isinstance(mode_hh, HiLoHoldemMode)
    assert mode_hh.category == "holdem"
    assert mode_hh.hole_card_count == 4

    async def _run():
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        room.game_mode = "hilo_omaha"
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0.01, announce_delay_ms=0, reveal_delay_ms=500)
        await orch.start_hand(room, skip_announce=True)
        hand = room.hand_state
        assert hand is not None
        p1.hole_cards = _cards("As", "Ks", "Kd", "Kc")
        p2.hole_cards = _cards("2c", "3d", "8h", "9c")
        hand.community_cards = _cards("Qs", "Js", "Ts", "5h", "7s")
        hand.community_boards = [list(hand.community_cards)]
        hand.round_index = 3
        hand.phase = "river"
        hand.betting = None
        await orch._advance_to_next_street_or_showdown(room, HiLoOmahaMode())

        # Hi-Lo Omaha now runs 2 staged reveals (Stage 0 High, Stage 1 Low) and keeps opponents' 4 cards visible
        assert hand.phase == "reveal"
        assert hand.reveal_stage_index == 0
        proj0 = orch.project_room_state(room, p2.player_id)
        assert proj0["hand"]["current_reveal_stage"]["title"] == "High Hand Pot"
        assert p1.player_id in proj0["hand"]["showdown_result"]["revealed_hands"]
        assert len(proj0["hand"]["showdown_result"]["revealed_hands"][p1.player_id]["cards"]) == 4

        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.reveal_stage_index == 1
        proj1 = orch.project_room_state(room, p2.player_id)
        assert proj1["hand"]["current_reveal_stage"]["title"] == "Low (2-7) Hand Pot"

        await orch._on_reveal_stage_timeout(room.room_id)
        assert hand.phase == "showdown"

        # Now test Hi-Lo Hold'em: 4 cards split 2+2 after River, allowing 0, 1, or 2 hole cards
        room.game_mode = "hilo_holdem"
        await orch.start_hand(room, skip_announce=True)
        h2 = room.hand_state
        assert h2 is not None and len(p1.hole_cards) == 4
        # Board contains 2c 3d 4h 5s 7c (already 2-3-4-5-7 offsuit nut low on board -> 0 hole cards needed!)
        h2.community_cards = _cards("2c", "3d", "4h", "5s", "7c")
        h2.community_boards = [list(h2.community_cards)]
        p1.hole_cards = _cards("As", "Ac", "Kh", "Qh")  # High split [0,1] pair Aces; Low split [2,3] plays board 7-5-4-3-2
        p2.hole_cards = _cards("2d", "3s", "Kd", "Qd")
        h2.round_index = 3
        h2.phase = "partition"
        h2.betting = None

        await orch.handle_intermediate_submission(room, p1.player_id, {"tp_indices": [2, 3], "he_indices": [0, 1]})
        await orch.handle_intermediate_submission(room, p2.player_id, {"tp_indices": [2, 3], "he_indices": [0, 1]})

        assert h2.phase == "reveal"
        assert h2.reveal_stage_index == 0
        hh0 = orch.project_room_state(room, p2.player_id)
        assert hh0["hand"]["current_reveal_stage"]["title"] == "High Hold'em Pot"
        assert hh0["hand"]["current_reveal_stage"]["board_index"] == 0
        p1_hh0 = next(pl for pl in hh0["players"] if pl["player_id"] == p1.player_id)
        assert "tp_hand" not in p1_hh0  # Low cards stay hidden until Stage 1

        await orch._on_reveal_stage_timeout(room.room_id)
        assert h2.reveal_stage_index == 1
        hh1 = orch.project_room_state(room, p2.player_id)
        assert hh1["hand"]["current_reveal_stage"]["title"] == "Low (2-7) Hold'em Pot"
        assert hh1["hand"]["current_reveal_stage"]["board_index"] == 0

        await orch._on_reveal_stage_timeout(room.room_id)
        assert h2.phase == "showdown"

    asyncio.run(_run())
