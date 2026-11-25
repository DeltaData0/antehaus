from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from engine.orchestrator import GameOrchestrator
from engine.registry import list_game_modes
from rooms.manager import RoomManager
from ws.connection import ConnectionManager
from ws.handlers import MessageRouter

app = FastAPI(title="Antehaus Poker API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

room_manager = RoomManager()
conn_manager = ConnectionManager()
orchestrator = GameOrchestrator(room_manager, conn_manager.send_to_player)
router = MessageRouter(conn_manager, room_manager, orchestrator)


@app.get("/health")
async def health() -> dict:
    return {"status": "ok", "modes": list_game_modes()}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    await websocket.accept()
    try:
        while True:
            data = await websocket.receive_json()
            if isinstance(data, dict):
                await router.handle_message(websocket, data)
    except WebSocketDisconnect:
        await router.handle_disconnect(websocket)
    except Exception:
        await router.handle_disconnect(websocket)

