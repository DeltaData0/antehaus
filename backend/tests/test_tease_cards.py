import asyncio

from engine.deck import Card
from engine.orchestrator import GameOrchestrator
from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_tease_cards_mid_hand_privacy_and_sequential_reveal():
    async def _run():
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

        events = []

        async def capture(pid, msg_type, payload, _seq):
            events.append((pid, msg_type, payload))

        orch = GameOrchestrator(mgr, capture, runout_delay_s=0, announce_delay_ms=0)
        await orch.start_hand(room, skip_announce=True)

        p1.hole_cards = _cards("As", "Kd")
        p2.hole_cards = _cards("7h", "2c")

        # Tease 1 card (As)
        ok, err = await orch.handle_tease_cards(room, p1.player_id, ["As"])
        assert ok, err

        proj_for_p2 = orch.project_room_state(room, p2.player_id)
        p1_view = next(pl for pl in proj_for_p2["players"] if pl["player_id"] == p1.player_id)
        assert "hole_cards" not in p1_view
        assert [c["code"] for c in p1_view["teased_cards"]] == ["As"]
        assert p1_view["card_count"] == 2

        # Duplicate tease of same already-teased card fails; teasing 2nd card succeeds
        ok_dup, _ = await orch.handle_tease_cards(room, p1.player_id, ["As"])
        assert not ok_dup

        ok2, err2 = await orch.handle_tease_cards(room, p1.player_id, ["Kd"])
        assert ok2, err2
        proj_for_p2 = orch.project_room_state(room, p2.player_id)
        p1_view = next(pl for pl in proj_for_p2["players"] if pl["player_id"] == p1.player_id)
        assert [c["code"] for c in p1_view["teased_cards"]] == ["As", "Kd"]

        # Verify hand:cards_teased broadcast emitted
        assert any(ev[1] == "hand:cards_teased" for ev in events)

    asyncio.run(_run())


def test_tease_cards_guardrails_and_hand_reset():
    async def _run():
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)

        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0)
        await orch.start_hand(room, skip_announce=True)

        p1.hole_cards = _cards("Qh", "Js")
        p2.hole_cards = _cards("9c", "8d")

        # Cannot tease a card you don't hold
        ok_fake, _ = await orch.handle_tease_cards(room, p1.player_id, ["As"])
        assert not ok_fake

        # Cannot tease while paused
        room.status = RoomStatus.PAUSED
        ok_paused, _ = await orch.handle_tease_cards(room, p1.player_id, ["Qh"])
        assert not ok_paused
        room.status = RoomStatus.PLAYING

        # Folded player cannot tease
        p2.status = PlayerStatus.FOLDED
        ok_folded, _ = await orch.handle_tease_cards(room, p2.player_id, ["9c"])
        assert not ok_folded
        p2.status = PlayerStatus.SEATED

        # Tease Qh, then discard/swap it away -> no stale card exposed in teased_cards
        ok, err = await orch.handle_tease_cards(room, p1.player_id, ["Qh"])
        assert ok, err
        p1.hole_cards = _cards("Js", "4c")
        proj = orch.project_room_state(room, p2.player_id)
        p1_view = next(pl for pl in proj["players"] if pl["player_id"] == p1.player_id)
        assert "teased_cards" not in p1_view

        # Reset for new hand clears teased_card_codes
        p1.reset_for_new_hand()
        assert p1.teased_card_codes == []

    asyncio.run(_run())
