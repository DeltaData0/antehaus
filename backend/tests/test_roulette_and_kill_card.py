import asyncio
from typing import Any

from engine.deck import Card
from engine.orchestrator import GameOrchestrator
from engine.registry import get_game_mode, list_game_modes
from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def _setup_three_player_room(mode_name: str, stack: int = 1000):
    mgr = RoomManager()
    room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=stack)
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, p1.player_id, p2.player_id, stack)
    _, p3, _ = mgr.knock_to_join(room.room_id, "Cara")
    mgr.approve_player(room.room_id, p1.player_id, p3.player_id, stack)
    room.game_mode = mode_name
    return mgr, room, [p1, p2, p3]


async def _complete_preflop_by_calling_and_checking(orch: GameOrchestrator, room) -> None:
    hand = room.hand_state
    assert hand is not None
    safety = 0
    while hand.phase == "preflop" and hand.betting and hand.betting.active_player_id:
        safety += 1
        assert safety < 20
        pid = hand.betting.active_player_id
        p = room.players[pid]
        to_call = max(0, hand.betting.current_bet - p.current_bet)
        act = "check" if to_call == 0 else "call"
        ok, err = await orch.handle_player_action(room, pid, act)
        assert ok, err


def test_modes_registered_in_special_category():
    metas = {m["name"]: m for m in list_game_modes()}
    assert metas["roulette_flop"]["category"] == "special"
    assert metas["kill_card"]["category"] == "special"
    assert get_game_mode("roulette_flop").max_players_limit == 8
    assert get_game_mode("kill_card").max_players_limit == 8


def test_roulette_flop_blind_privacy_step_reveal_and_outcomes(monkeypatch):
    async def _run():
        events: list[tuple[str, str, dict[str, Any]]] = []

        async def capture(pid: str, msg_type: str, payload: dict[str, Any], _seq):
            events.append((pid, msg_type, payload))

        mgr, room, [p1, p2, p3] = _setup_three_player_room("roulette_flop", stack=1000)
        orch = GameOrchestrator(mgr, capture, runout_delay_s=0, announce_delay_ms=0, roulette_step_ms=0)

        # Deterministic flop: 2 Hearts, 1 Spade -> Heart picker hits 2x (bounty), Spade hits 1x (safe), Club hits 0x (fold + 1BB)
        mode = get_game_mode("roulette_flop")
        orig_deal_comm = mode.deal_community

        def fake_deal_comm(deck, street: str):
            if street == "flop":
                return _cards("Ah", "Kh", "9s")
            return orig_deal_comm(deck, street)

        monkeypatch.setattr("engine.roulette_flop.RouletteFlopMode.deal_community", lambda self, deck, street: fake_deal_comm(deck, street))

        await orch.start_hand(room, skip_announce=True)
        await _complete_preflop_by_calling_and_checking(orch, room)

        hand = room.hand_state
        assert hand is not None
        assert hand.phase == "roulette_suit"

        # p1 locks 'h', p2 locks 's' -> p2 must NOT see p1's suit before p3 also locks in
        ok, err = await orch.handle_roulette_suit(room, p1.player_id, "h")
        assert ok, err
        proj_p2 = orch.project_room_state(room, p2.player_id)
        p1_from_p2 = next(pl for pl in proj_p2["players"] if pl["player_id"] == p1.player_id)
        assert p1_from_p2["has_acted_intermediate"] is True
        assert "chosen_suit" not in p1_from_p2
        assert proj_p2["hand"]["roulette_info"]["votes_revealed"] is False

        ok, err = await orch.handle_roulette_suit(room, p2.player_id, "s")
        assert ok, err

        # p3 locks 'c' (last player -> triggers reveal + resolution)
        p1_before = p1.stack
        p2_before = p2.stack
        p3_before = p3.stack

        ok, err = await orch.handle_roulette_suit(room, p3.player_id, "c")
        assert ok, err

        # Flop cards should now be on board and phase should advance cleanly to 'flop' betting
        assert len(hand.community_cards) == 3
        assert hand.phase == "flop"
        assert hand.round_index == 1

        # Verify outcomes:
        # - p3 (0 clubs): paid 20 into pot & autofolded
        assert p3.status == PlayerStatus.FOLDED
        assert p3.stack == p3_before - 20 - 20  # 20 fold penalty to pot + 20 bounty to p1
        # - p2 (1 spade): safe (0 pot penalty), paid 20 bounty to p1
        assert p2.status == PlayerStatus.SEATED
        assert p2.stack == p2_before - 20
        # - p1 (2 hearts): kept playing + collected 40 bounty (20 from p2, 20 from p3)
        assert p1.status == PlayerStatus.SEATED
        assert p1.stack == p1_before + 40

        # Revealed votes now visible in projection
        proj_p1 = orch.project_room_state(room, p1.player_id)
        assert proj_p1["hand"]["roulette_info"]["votes_revealed"] is True
        assert proj_p1["hand"]["roulette_info"]["votes"] == {
            p1.player_id: "h",
            p2.player_id: "s",
            p3.player_id: "c",
        }

        # Complete Flop betting -> Turn deals only 1 card (4 total), NOT another 3 Flop cards
        while hand.phase == "flop" and hand.betting and hand.betting.active_player_id:
            await orch.handle_player_action(room, hand.betting.active_player_id, "check")
        assert hand.phase == "turn"
        assert len(hand.community_cards) == 4

    asyncio.run(_run())


def test_roulette_flop_stepwise_1_5s_reveal_order():
    async def _run():
        mgr, room, [p1, p2, p3] = _setup_three_player_room("roulette_flop", stack=1000)
        orch = GameOrchestrator(
            mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0, roulette_step_ms=1500
        )
        await orch.start_hand(room, skip_announce=True)
        await _complete_preflop_by_calling_and_checking(orch, room)

        await orch.handle_roulette_suit(room, p1.player_id, "h")
        await orch.handle_roulette_suit(room, p2.player_id, "d")
        await orch.handle_roulette_suit(room, p3.player_id, "c")

        hand = room.hand_state
        assert hand is not None
        assert hand.phase == "roulette_reveal"
        assert hand.roulette_votes_revealed is True
        assert len(hand.community_cards) == 0

        # Step 1, 2, 3 reveal one card at a time; Step 4 concludes reveal
        await orch._on_roulette_reveal_step(room.room_id)
        assert len(hand.community_cards) == 1
        await orch._on_roulette_reveal_step(room.room_id)
        assert len(hand.community_cards) == 2
        await orch._on_roulette_reveal_step(room.room_id)
        assert len(hand.community_cards) == 3
        await orch._on_roulette_reveal_step(room.room_id)
        assert hand.phase in ("flop", "showdown")
        room.timer_controller.cancel()

    asyncio.run(_run())


def test_roulette_flop_three_of_suit_wins_entire_pot_immediately(monkeypatch):
    async def _run():
        mgr, room, [p1, p2, p3] = _setup_three_player_room("roulette_flop", stack=1000)
        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0, roulette_step_ms=0)

        monkeypatch.setattr(
            "engine.roulette_flop.RouletteFlopMode.deal_community",
            lambda self, deck, street: _cards("As", "Ks", "Qs") if street == "flop" else [],
        )

        await orch.start_hand(room, skip_announce=True)
        await _complete_preflop_by_calling_and_checking(orch, room)

        await orch.handle_roulette_suit(room, p1.player_id, "s")
        await orch.handle_roulette_suit(room, p2.player_id, "h")
        await orch.handle_roulette_suit(room, p3.player_id, "d")

        hand = room.hand_state
        assert hand is not None
        assert hand.phase == "showdown"
        assert room.status == RoomStatus.BETWEEN_HANDS
        # Preflop pot (20*3=60) + 0-match 1BB penalties from p2 & p3 (20+20=40) = 100
        assert hand.showdown_result is not None
        assert hand.showdown_result["winners"] == [p1.player_id]
        assert hand.showdown_result["total_payouts"][p1.player_id] == 100
        assert p1.stack + p2.stack + p3.stack == 3000

    asyncio.run(_run())


def test_roulette_flop_all_autofold_splits_pot(monkeypatch):
    async def _run():
        mgr, room, [p1, p2, p3] = _setup_three_player_room("roulette_flop", stack=1000)
        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0, roulette_step_ms=0)

        monkeypatch.setattr(
            "engine.roulette_flop.RouletteFlopMode.deal_community",
            lambda self, deck, street: _cards("Ac", "Kc", "Qc") if street == "flop" else [],
        )

        await orch.start_hand(room, skip_announce=True)
        await _complete_preflop_by_calling_and_checking(orch, room)

        await orch.handle_roulette_suit(room, p1.player_id, "s")
        await orch.handle_roulette_suit(room, p2.player_id, "h")
        await orch.handle_roulette_suit(room, p3.player_id, "d")

        assert room.status == RoomStatus.BETWEEN_HANDS
        assert p1.stack + p2.stack + p3.stack == 3000
        assert p1.stack == 1000 and p2.stack == 1000 and p3.stack == 1000

    asyncio.run(_run())


def test_kill_card_dealer_picks_rank_and_showdown_winner_collects_bounty():
    async def _run():
        mgr, room, [p1, p2, p3] = _setup_three_player_room("kill_card", stack=1000)
        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0)

        ok, err = await orch.start_hand(room, skip_announce=True)
        assert ok, err
        assert room.status == RoomStatus.KILL_CARD_SELECT
        assert room.pending_kill_selection is not None
        dealer_id = room.pending_kill_selection["dealer_id"]
        dealer = room.players[dealer_id]
        other = next(p for p in (p1, p2, p3) if p.player_id != dealer_id)

        # Non-dealer cannot pick Kill Card
        ok, _ = await orch.handle_kill_card_selection(room, other.player_id, 13)
        assert not ok

        # Dealer picks King (13)
        ok, err = await orch.handle_kill_card_selection(room, dealer_id, 13)
        assert ok, err
        assert room.status == RoomStatus.PLAYING
        assert room.dealer_seat == dealer.seat_index
        assert room.hand_state is not None
        assert room.hand_state.kill_rank == 13

        # Deterministic showdown: give p1 a King + winning full house, p2/p3 no King
        hand = room.hand_state
        p1.hole_cards = _cards("Kh", "As")
        p2.hole_cards = _cards("9d", "9c")
        p3.hole_cards = _cards("4d", "5c")
        hand.community_cards = _cards("Ac", "Ad", "Ah", "2c", "7s")

        for p in (p1, p2, p3):
            p.status = PlayerStatus.SEATED
            p.total_hand_bet = 100
            p.stack = 900

        mode = get_game_mode("kill_card")
        await orch._resolve_showdown(room, mode)

        # Main pot = 300 -> p1 stack becomes 900 + 300 = 1200
        # Kill Card bounty (rank K held by p1): p2 and p3 each pay 20 (1 BB) -> p1 gets +40 = 1240
        assert p1.stack == 1240
        assert p2.stack == 880
        assert p3.stack == 880
        assert p1.stack + p2.stack + p3.stack == 3000

    asyncio.run(_run())


def test_kill_card_uncontested_fold_win_pays_bounty_and_reveals_cards():
    async def _run():
        mgr, room, [p1, p2, p3] = _setup_three_player_room("kill_card", stack=1000)
        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0)

        await orch.start_hand(room, skip_announce=True)
        dealer_id = room.pending_kill_selection["dealer_id"]
        await orch.handle_kill_card_selection(room, dealer_id, 14)  # Ace Kill Card

        hand = room.hand_state
        assert hand is not None and hand.kill_rank == 14
        p1.hole_cards = _cards("Ah", "7d")  # Holds Kill Rank A!

        p2.status = PlayerStatus.FOLDED
        p3.status = PlayerStatus.FOLDED
        p1.status = PlayerStatus.SEATED
        p1.total_hand_bet = 40
        p2.total_hand_bet = 20
        p3.total_hand_bet = 20
        p1.stack = 960
        p2.stack = 980
        p3.stack = 980

        await orch._resolve_uncontested_win(room, p1)

        # Pot = 80 -> p1 = 960 + 80 = 1040, plus 1BB (20) from p2 and p3 -> 1080
        assert p1.stack == 1080
        assert p2.stack == 960
        assert p3.stack == 960
        assert hand.showdown_result is not None
        assert p1.player_id in hand.showdown_result["revealed_hands"]

    asyncio.run(_run())
