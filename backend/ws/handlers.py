import time
from typing import Any
from fastapi import WebSocket

from engine.orchestrator import GameOrchestrator
from engine.registry import get_game_mode
from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus
from ws.connection import ConnectionManager


class MessageRouter:
    """Dispatches incoming WebSocket JSON messages to RoomManager & GameOrchestrator."""

    def __init__(
        self,
        conn_manager: ConnectionManager,
        room_manager: RoomManager,
        orchestrator: GameOrchestrator,
    ) -> None:
        self.conn_manager = conn_manager
        self.room_manager = room_manager
        self.orchestrator = orchestrator

    async def handle_disconnect(self, websocket: WebSocket) -> None:
        """Guardrail #1: Mark player disconnected; never remove player or room on disconnect."""
        meta = self.conn_manager.detach_socket(websocket)
        if not meta:
            return
        room_id, player_id = meta
        room = self.room_manager.get_room(room_id)
        if not room:
            return
        player = room.players.get(player_id)
        if not player:
            return
        player.connected = False
        await self.orchestrator.broadcast_room_state(room)

    async def _send_error(self, websocket: WebSocket, code: str, message: str) -> None:
        await self.conn_manager.send_raw(
            websocket, "error", {"code": code, "message": message}
        )

    async def handle_message(self, websocket: WebSocket, raw: dict[str, Any]) -> None:
        msg_type = raw.get("type")
        payload = raw.get("payload") or {}
        if not isinstance(msg_type, str):
            await self._send_error(websocket, "INVALID_MESSAGE", "Missing message type")
            return

        # Pre-session / connection-binding messages
        if msg_type == "room:create":
            await self._on_room_create(websocket, payload)
            return
        if msg_type == "room:join":
            await self._on_room_join(websocket, payload)
            return
        if msg_type == "session:resume":
            await self._on_session_resume(websocket, payload)
            return

        # Authenticated session messages
        meta = self.conn_manager.get_meta(websocket)
        if not meta:
            await self._send_error(websocket, "NOT_IN_ROOM", "Join or resume a room session first")
            return
        room_id, player_id = meta
        room = self.room_manager.get_room(room_id)
        if not room:
            await self._send_error(websocket, "ROOM_NOT_FOUND", "Room no longer exists")
            return

        if msg_type == "player:action":
            ok, err = await self.orchestrator.handle_player_action(
                room, player_id, str(payload.get("action", "")), payload.get("amount")
            )
            if not ok:
                await self._send_error(websocket, "INVALID_ACTION", err)
            return

        if msg_type == "player:discard":
            ok, err = await self.orchestrator.handle_intermediate_submission(
                room, player_id, {"card_index": payload.get("card_index")}
            )
            if not ok:
                await self._send_error(websocket, "INVALID_DISCARD", err)
            return

        if msg_type == "player:partition":
            ok, err = await self.orchestrator.handle_intermediate_submission(
                room,
                player_id,
                {
                    "tp_indices": payload.get("tp_indices"),
                    "he_indices": payload.get("he_indices"),
                    "groups": payload.get("groups"),
                },
            )
            if not ok:
                await self._send_error(websocket, "INVALID_PARTITION", err)
            return

        if msg_type == "player:partition_draft":
            hand = room.hand_state
            if (
                room.status == RoomStatus.PLAYING
                and hand is not None
                and hand.phase == "partition"
                and player_id in hand.participant_ids
            ):
                mode_obj = get_game_mode(hand.mode_name)
                saver = getattr(mode_obj, "save_partition_draft", None)
                if saver is not None:
                    saver(
                        room,
                        player_id,
                        {
                            "tp_indices": payload.get("tp_indices"),
                            "he_indices": payload.get("he_indices"),
                            "groups": payload.get("groups"),
                        },
                    )
            return

        if msg_type == "player:draw":
            ok, err = await self.orchestrator.handle_intermediate_submission(
                room, player_id, {"discard_indices": payload.get("discard_indices", [])}
            )
            if not ok:
                await self._send_error(websocket, "INVALID_DRAW", err)
            return

        if msg_type == "player:blackjack_action":
            ok, err = await self.orchestrator.handle_blackjack_action(
                room, player_id, str(payload.get("action", ""))
            )
            if not ok:
                await self._send_error(websocket, "BLACKJACK_ERROR", err)
            return

        if msg_type == "player:roulette_suit":
            ok, err = await self.orchestrator.handle_roulette_suit(
                room, player_id, str(payload.get("suit", ""))
            )
            if not ok:
                await self._send_error(websocket, "ROULETTE_ERROR", err)
            return

        if msg_type == "player:select_kill_card":
            ok, err = await self.orchestrator.handle_kill_card_selection(
                room, player_id, payload.get("rank")
            )
            if not ok:
                await self._send_error(websocket, "KILL_CARD_ERROR", err)
            return

        if msg_type == "player:mega_bid":
            ok, err = await self.orchestrator.handle_mega_bid(
                room, player_id, payload.get("amount")
            )
            if not ok:
                await self._send_error(websocket, "MEGA_BID_ERROR", err)
            return

        if msg_type == "player:mega_pick":
            ok, err = await self.orchestrator.handle_mega_pick(
                room, player_id, payload.get("slot_index")
            )
            if not ok:
                await self._send_error(websocket, "MEGA_PICK_ERROR", err)
            return

        if msg_type == "player:sit_out":
            player = room.players.get(player_id)
            if not player or player.seat_index is None:
                await self._send_error(websocket, "NOT_SEATED", "You are not seated")
                return
            wants = bool(payload.get("sitting_out", True))
            player.wants_sit_out = wants
            if not wants:
                player.paid_first_sitout_blind = False
            if not room.is_mid_hand():
                if wants:
                    player.status = PlayerStatus.SITTING_OUT
                elif player.stack > 0:
                    player.status = PlayerStatus.SEATED
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "player:select_mode":
            ok, err = await self.orchestrator.handle_mode_selection(
                room, player_id, str(payload.get("mode", ""))
            )
            if not ok:
                await self._send_error(websocket, "MODE_SELECT_ERROR", err)
            return

        if msg_type == "player:poll_vote":
            ok, err = await self.orchestrator.handle_poll_vote(
                room, player_id, str(payload.get("mode", ""))
            )
            if not ok:
                await self._send_error(websocket, "POLL_ERROR", err)
            return

        if msg_type == "player:respond_balance":
            accept = bool(payload.get("accept", False))
            ok, err, player, target_bal, staged = self.room_manager.respond_balance_proposal(
                room_id, player_id, accept
            )
            if not ok or not player:
                await self._send_error(websocket, "BALANCE_ERROR", err)
                return
            await self.conn_manager.send_to_player(
                room.host_id,
                "player:balance_responded",
                {
                    "player_id": player.player_id,
                    "display_name": player.display_name,
                    "accepted": accept,
                    "target_balance": target_bal,
                    "staged": staged,
                },
            )
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "player:request_rebuy":
            amt = int(payload.get("amount", 1000))
            ok, err, player = self.room_manager.request_rebuy(room_id, player_id, amt)
            if not ok or not player:
                await self._send_error(websocket, "REBUY_ERROR", err)
                return
            await self.conn_manager.send_to_player(
                room.host_id,
                "player:rebuy_requested",
                {
                    "player_id": player.player_id,
                    "display_name": player.display_name,
                    "amount": player.pending_rebuy_request,
                },
            )
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "player:send_chips":
            target_id = str(payload.get("target_player_id", ""))
            amt = int(payload.get("amount", 0))
            ok, err, sender, recipient, staged = self.room_manager.transfer_chips(
                room_id, player_id, target_id, amt
            )
            if not ok or not sender or not recipient:
                await self._send_error(websocket, "TRANSFER_ERROR", err)
                return
            await self.orchestrator.broadcast_event(
                room,
                "player:chips_sent",
                {
                    "from_id": sender.player_id,
                    "from_name": sender.display_name,
                    "to_id": recipient.player_id,
                    "to_name": recipient.display_name,
                    "amount": amt,
                    "staged": staged,
                },
            )
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:approve":
            target_id = str(payload.get("player_id", ""))
            raw_buy_in = payload.get("buy_in_amount")
            buy_in = int(raw_buy_in) if raw_buy_in is not None else room.settings.entry_stack
            ok, err, player, staged = self.room_manager.approve_player(
                room_id, player_id, target_id, buy_in
            )
            if not ok or not player:
                await self._send_error(websocket, "APPROVE_ERROR", err)
                return
            await self.orchestrator.broadcast_event(
                room,
                "player:approved",
                {
                    "player_id": player.player_id,
                    "seat_index": player.seat_index,
                    "buy_in": player.stack,
                    "staged_for_next_hand": staged,
                },
            )
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:reject":
            target_id = str(payload.get("player_id", ""))
            ok, err, rejected = self.room_manager.reject_player(room_id, player_id, target_id)
            if not ok:
                await self._send_error(websocket, "REJECT_ERROR", err)
                return
            await self.conn_manager.send_to_player(
                target_id, "player:rejected", {"player_id": target_id}
            )
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:approve_rebuy":
            target_id = str(payload.get("player_id", ""))
            amt = int(payload.get("amount", 1000))
            ok, err, player, staged = self.room_manager.approve_rebuy(
                room_id, player_id, target_id, amt
            )
            if not ok or not player:
                await self._send_error(websocket, "REBUY_ERROR", err)
                return
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:reject_rebuy":
            target_id = str(payload.get("player_id", ""))
            ok, err, _ = self.room_manager.reject_rebuy(room_id, player_id, target_id)
            if not ok:
                await self._send_error(websocket, "REBUY_ERROR", err)
                return
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:kick":
            target_id = str(payload.get("player_id", ""))
            ok, err = await self.orchestrator.kick_player_safely(room, player_id, target_id)
            if not ok:
                await self._send_error(websocket, "KICK_ERROR", err)
            return

        if msg_type == "host:sit_out_player":
            if room.host_id != player_id:
                await self._send_error(websocket, "FORBIDDEN", "Only the host can modify seat status")
                return
            target = room.players.get(str(payload.get("player_id", "")))
            if not target or target.seat_index is None:
                await self._send_error(websocket, "NOT_FOUND", "Seated player not found")
                return
            wants = bool(payload.get("sitting_out", True))
            target.wants_sit_out = wants
            if not wants:
                target.paid_first_sitout_blind = False
            if not room.is_mid_hand():
                if wants:
                    target.status = PlayerStatus.SITTING_OUT
                elif target.stack > 0:
                    target.status = PlayerStatus.SEATED
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:pause":
            ok, err = await self.orchestrator.pause_game(room, player_id)
            if not ok:
                await self._send_error(websocket, "PAUSE_ERROR", err)
            return

        if msg_type == "host:resume":
            ok, err = await self.orchestrator.resume_game(room, player_id)
            if not ok:
                await self._send_error(websocket, "RESUME_ERROR", err)
            return

        if msg_type == "host:set_mode":
            if room.host_id != player_id:
                await self._send_error(websocket, "FORBIDDEN", "Only the host can switch game mode")
                return
            mode_name = str(payload.get("mode", "")).lower()
            try:
                mode_obj = get_game_mode(mode_name)
            except ValueError as exc:
                await self._send_error(websocket, "INVALID_MODE", str(exc))
                return
            if (
                mode_obj.max_players_limit is not None
                and len(room.seated_players()) > mode_obj.max_players_limit
            ):
                await self._send_error(
                    websocket,
                    "INVALID_MODE",
                    f"{mode_obj.label} is locked with more than {mode_obj.max_players_limit} seated players",
                )
                return
            if room.is_mid_hand():
                room.next_game_mode = mode_obj.name
                room.add_log(f"Next hand mode set to {mode_obj.label}.")
            else:
                room.game_mode = mode_obj.name
                room.next_game_mode = None
                room.add_log(f"Game mode switched to {mode_obj.label}.")
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:update_settings":
            updates = payload.get("settings") or {}
            ok, err, staged = self.room_manager.update_settings(room_id, player_id, updates)
            if not ok:
                await self._send_error(websocket, "SETTINGS_ERROR", err)
                return
            room.add_log(
                "Table settings staged for next hand." if staged else "Table settings updated."
            )
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:lock_room":
            locked = bool(payload.get("locked", False))
            ok, err = self.room_manager.lock_room(room_id, player_id, locked)
            if not ok:
                await self._send_error(websocket, "LOCK_ERROR", err)
                return
            await self.orchestrator.broadcast_event(room, "room:locked", {"is_locked": room.is_locked})
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:adjust_stack":
            target_id = str(payload.get("player_id", ""))
            delta = int(payload.get("delta", 0))
            ok, err, _, _ = self.room_manager.adjust_stack(room_id, player_id, target_id, delta)
            if not ok:
                await self._send_error(websocket, "STACK_ERROR", err)
                return
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:propose_balance":
            target_id = str(payload.get("player_id", ""))
            target_balance = int(payload.get("target_balance", 0))
            ok, err, target, needs_approval, staged = self.room_manager.propose_exact_balance(
                room_id, player_id, target_id, target_balance
            )
            if not ok or not target:
                await self._send_error(websocket, "STACK_ERROR", err)
                return
            if needs_approval:
                await self.conn_manager.send_to_player(
                    target.player_id,
                    "player:balance_proposed",
                    {
                        "current_stack": target.stack,
                        "target_balance": target.pending_balance_proposal,
                        "staged": staged,
                    },
                )
            await self.orchestrator.broadcast_room_state(room)
            return

        if msg_type == "host:start_hand":
            if room.host_id != player_id:
                await self._send_error(websocket, "FORBIDDEN", "Only the host can start the hand")
                return
            ok, err = await self.orchestrator.start_hand(room)
            if not ok:
                await self._send_error(websocket, "START_ERROR", err)
            return

        if msg_type == "host:set_auto_deal":
            ok, err = await self.orchestrator.set_auto_deal(
                room, player_id, bool(payload.get("enabled", False))
            )
            if not ok:
                await self._send_error(websocket, "AUTO_DEAL_ERROR", err)
            return

        if msg_type == "vote:rabbit":
            ok, err = await self.orchestrator.handle_rabbit_vote(
                room, player_id, bool(payload.get("vote", False))
            )
            if not ok:
                await self._send_error(websocket, "VOTE_ERROR", err)
            return

        if msg_type == "player:show_cards":
            ok, err = await self.orchestrator.show_player_cards(room, player_id)
            if not ok:
                await self._send_error(websocket, "SHOW_CARDS_ERROR", err)
            return

        if msg_type == "player:tease_cards":
            ok, err = await self.orchestrator.handle_tease_cards(
                room, player_id, payload.get("card_codes", [])
            )
            if not ok:
                await self._send_error(websocket, "TEASE_CARDS_ERROR", err)
            return

        if msg_type == "chat:send":
            player = room.players.get(player_id)
            text = str(payload.get("text", "")).strip()[:200]
            if player and text:
                await self.orchestrator.broadcast_event(
                    room,
                    "chat:message",
                    {
                        "player_id": player.player_id,
                        "display_name": player.display_name,
                        "text": text,
                        "ts": int(time.time() * 1000),
                    },
                )
            return

        await self._send_error(websocket, "UNKNOWN_EVENT", f"Unsupported event: {msg_type}")

    async def _on_room_create(self, websocket: WebSocket, payload: dict[str, Any]) -> None:
        display_name = str(payload.get("display_name", "Host"))
        settings = payload.get("settings")
        initial_stack = int(payload.get("initial_stack", 2000))

        room, host = self.room_manager.create_room(display_name, settings, initial_stack)
        await self.conn_manager.bind_player(room.room_id, host.player_id, websocket)

        proj = self.orchestrator.project_room_state(room, host.player_id)
        await self.conn_manager.send_raw(
            websocket,
            "room:created",
            {
                "room_code": room.room_id,
                "player_id": host.player_id,
                "session_token": host.session_token,
                "room_state": proj,
            },
        )

    async def _on_room_join(self, websocket: WebSocket, payload: dict[str, Any]) -> None:
        room_code = str(payload.get("room_code", ""))
        display_name = str(payload.get("display_name", "Guest"))

        room, player, err = self.room_manager.knock_to_join(room_code, display_name)
        if err or not room or not player:
            await self._send_error(websocket, "JOIN_DENIED", err or "Cannot join room")
            return

        await self.conn_manager.bind_player(room.room_id, player.player_id, websocket)
        await self.conn_manager.send_raw(
            websocket,
            "room:joined",
            {
                "status": "pending",
                "player_id": player.player_id,
                "session_token": player.session_token,
                "room_code": room.room_id,
            },
        )
        await self.conn_manager.send_to_player(
            room.host_id,
            "player:knocked",
            {"player_id": player.player_id, "display_name": player.display_name},
        )
        await self.orchestrator.broadcast_room_state(room)

    async def _on_session_resume(self, websocket: WebSocket, payload: dict[str, Any]) -> None:
        room_code = str(payload.get("room_code", ""))
        session_token = str(payload.get("session_token", ""))

        res = self.room_manager.get_by_session(room_code, session_token)
        if not res:
            await self._send_error(websocket, "SESSION_EXPIRED", "Invalid or expired session token")
            return

        room, player = res
        player.connected = True
        await self.conn_manager.bind_player(room.room_id, player.player_id, websocket)

        proj = self.orchestrator.project_room_state(room, player.player_id)
        await self.conn_manager.send_raw(
            websocket,
            "session:resumed",
            {
                "player_id": player.player_id,
                "status": player.status.value,
                "is_host": player.is_host,
                "room_code": room.room_id,
                "room_state": proj,
            },
        )
        await self.orchestrator.broadcast_room_state(room)

