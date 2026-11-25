from fastapi.testclient import TestClient

from main import app, room_manager


def test_session_resume_preserves_host_and_player_across_refresh():
    client = TestClient(app)

    # 1) Host creates room
    with client.websocket_connect("/ws") as ws_host:
        ws_host.send_json({"type": "room:create", "payload": {"display_name": "Alexander"}})
        created = ws_host.receive_json()
        assert created["type"] == "room:created"
        room_code = created["payload"]["room_code"]
        host_token = created["payload"]["session_token"]
        host_id = created["payload"]["player_id"]

        # 2) Player knocks
        with client.websocket_connect("/ws") as ws_guest:
            ws_guest.send_json(
                {"type": "room:join", "payload": {"room_code": room_code, "display_name": "Elena"}}
            )
            joined = ws_guest.receive_json()
            assert joined["type"] == "room:joined"
            guest_token = joined["payload"]["session_token"]
            guest_id = joined["payload"]["player_id"]

            # Host receives knock and approves
            knock_msg = ws_host.receive_json()
            assert knock_msg["type"] == "player:knocked"
            ws_host.receive_json()  # room:state

            ws_host.send_json(
                {
                    "type": "host:approve",
                    "payload": {"player_id": guest_id, "buy_in_amount": 3500},
                }
            )

        # ws_guest closed (simulating F5 refresh / brief disconnect)!
        # Guardrail #1: Player must still exist in room with connected == False
        room = room_manager.get_room(room_code)
        assert room is not None
        assert guest_id in room.players
        assert room.players[guest_id].connected is False
        assert room.players[guest_id].stack == 3500

    # Even ws_host closed! Room and Host privileges must remain intact!
    room = room_manager.get_room(room_code)
    assert room is not None
    assert room.players[host_id].connected is False

    # 3) Both Host and Guest reconnect via session:resume
    with client.websocket_connect("/ws") as ws_host_new:
        ws_host_new.send_json(
            {
                "type": "session:resume",
                "payload": {"room_code": room_code, "session_token": host_token},
            }
        )
        resumed = ws_host_new.receive_json()
        assert resumed["type"] == "session:resumed"
        assert resumed["payload"]["player_id"] == host_id
        assert resumed["payload"]["is_host"] is True
        assert resumed["payload"]["room_state"]["host_id"] == host_id

        with client.websocket_connect("/ws") as ws_guest_new:
            ws_guest_new.send_json(
                {
                    "type": "session:resume",
                    "payload": {"room_code": room_code, "session_token": guest_token},
                }
            )
            g_resumed = ws_guest_new.receive_json()
            assert g_resumed["type"] == "session:resumed"
            assert g_resumed["payload"]["player_id"] == guest_id
            seats = {p["player_id"]: p for p in g_resumed["payload"]["room_state"]["players"]}
            assert seats[guest_id]["stack"] == 3500
            assert seats[guest_id]["connected"] is True

