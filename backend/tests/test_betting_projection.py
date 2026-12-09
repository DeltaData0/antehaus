import asyncio

from engine.orchestrator import GameOrchestrator
from rooms.manager import RoomManager


def test_betting_info_projects_exact_to_call_for_off_turn_players():
    async def _run():
        mgr = RoomManager()
        room, p1 = mgr.create_room("Alice", {"small_blind": 10, "big_blind": 20}, initial_stack=1000)
        _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
        mgr.approve_player(room.room_id, p1.player_id, p2.player_id, 1000)
        _, p3, _ = mgr.knock_to_join(room.room_id, "Cara")
        mgr.approve_player(room.room_id, p1.player_id, p3.player_id, 1000)

        orch = GameOrchestrator(mgr, lambda *args: asyncio.sleep(0), runout_delay_s=0, announce_delay_ms=0)
        await orch.start_hand(room, skip_announce=True)

        hand = room.hand_state
        assert hand is not None and hand.betting is not None
        active_id = hand.betting.active_player_id
        assert active_id is not None

        # Active player raises to 60 -> off-turn players must see current_bet=60 and exact my_to_call
        ok, err = await orch.handle_player_action(room, active_id, "raise", 60)
        assert ok, err

        for p in (p1, p2, p3):
            proj = orch.project_room_state(room, p.player_id)
            b_info = proj["hand"]["betting_info"]
            assert b_info is not None
            assert b_info["current_bet"] == 60
            assert b_info["my_to_call"] == max(0, 60 - p.current_bet)

    asyncio.run(_run())
