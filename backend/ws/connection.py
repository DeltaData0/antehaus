import time
from typing import Any, Optional
from fastapi import WebSocket


class ConnectionManager:
    """Manages active WebSockets decoupled from persistent player_id / session_token."""

    def __init__(self) -> None:
        self._player_sockets: dict[str, WebSocket] = {}
        self._socket_meta: dict[WebSocket, tuple[str, str]] = {}  # ws -> (room_id, player_id)

    async def bind_player(self, room_id: str, player_id: str, websocket: WebSocket) -> None:
        """Bind (or rebind on session:resume) a WebSocket to an existing player_id."""
        old_ws = self._player_sockets.get(player_id)
        if old_ws is not None and old_ws is not websocket:
            self._socket_meta.pop(old_ws, None)
            try:
                await old_ws.close(code=4001, reason="Session resumed elsewhere")
            except Exception:
                pass
        self._player_sockets[player_id] = websocket
        self._socket_meta[websocket] = (room_id, player_id)

    def detach_socket(self, websocket: WebSocket) -> Optional[tuple[str, str]]:
        """Guardrail #1: Detach socket only; never delete player or room on disconnect."""
        meta = self._socket_meta.pop(websocket, None)
        if meta is None:
            return None
        _, player_id = meta
        if self._player_sockets.get(player_id) is websocket:
            self._player_sockets.pop(player_id, None)
        return meta

    def get_meta(self, websocket: WebSocket) -> Optional[tuple[str, str]]:
        return self._socket_meta.get(websocket)

    async def send_to_player(
        self, player_id: str, msg_type: str, payload: dict[str, Any], seq: Optional[int] = None
    ) -> None:
        ws = self._player_sockets.get(player_id)
        if ws is None:
            return
        envelope: dict[str, Any] = {
            "type": msg_type,
            "payload": payload,
            "ts": int(time.time() * 1000),
        }
        if seq is not None:
            envelope["seq"] = seq
        try:
            await ws.send_json(envelope)
        except Exception:
            pass

    async def send_raw(
        self, websocket: WebSocket, msg_type: str, payload: dict[str, Any], seq: Optional[int] = None
    ) -> None:
        envelope: dict[str, Any] = {
            "type": msg_type,
            "payload": payload,
            "ts": int(time.time() * 1000),
        }
        if seq is not None:
            envelope["seq"] = seq
        try:
            await websocket.send_json(envelope)
        except Exception:
            pass

