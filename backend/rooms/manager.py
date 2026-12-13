from typing import Any, Optional

from rooms.codes import generate_player_id, generate_room_code, generate_session_token
from rooms.models import Player, PlayerStatus, Room, RoomSettings, RoomStatus


class RoomManager:
    """In-memory Room repository designed for clean Redis/DB substitution later."""

    def __init__(self) -> None:
        self._rooms: dict[str, Room] = {}
        self._sessions: dict[str, tuple[str, str]] = {}  # session_token -> (room_id, player_id)

    def create_room(
        self,
        host_display_name: str,
        settings_dict: Optional[dict[str, Any]] = None,
        initial_stack: int = 2000,
    ) -> tuple[Room, Player]:
        room_code = generate_room_code()
        while room_code in self._rooms:
            room_code = generate_room_code()

        clean_stack = max(1, int(initial_stack))
        merged_settings = dict(settings_dict or {})
        merged_settings.setdefault("entry_stack", clean_stack)
        settings = RoomSettings().copy_with(merged_settings)
        host_id = generate_player_id()
        session_token = generate_session_token()

        host = Player(
            player_id=host_id,
            session_token=session_token,
            display_name=host_display_name.strip()[:24] or "Host",
            seat_index=0,
            stack=clean_stack,
            total_buy_in=clean_stack,
            status=PlayerStatus.SEATED,
            is_host=True,
            connected=True,
        )

        room = Room(room_id=room_code, host_id=host_id, settings=settings)
        room.players[host_id] = host
        room.add_log(f"{host.display_name} opened private table {room_code}.")

        self._rooms[room_code] = room
        self._sessions[session_token] = (room_code, host_id)
        return room, host

    def get_room(self, room_id: str) -> Optional[Room]:
        return self._rooms.get(room_id.strip().upper())

    def save_room(self, room: Room) -> None:
        self._rooms[room.room_id] = room

    def delete_room(self, room_id: str) -> None:
        room = self._rooms.pop(room_id, None)
        if room:
            room.timer_controller.cancel()
            for p in room.players.values():
                self._sessions.pop(p.session_token, None)

    def get_by_session(self, room_id: str, session_token: str) -> Optional[tuple[Room, Player]]:
        target = self._sessions.get(session_token)
        if not target:
            return None
        mapped_room_id, player_id = target
        if mapped_room_id != room_id.strip().upper():
            return None
        room = self._rooms.get(mapped_room_id)
        if not room:
            return None
        player = room.players.get(player_id)
        if not player:
            return None
        return room, player

    def knock_to_join(
        self, room_id: str, display_name: str
    ) -> tuple[Optional[Room], Optional[Player], Optional[str]]:
        room = self.get_room(room_id)
        if not room:
            return None, None, "Room not found"
        if room.is_locked:
            return None, None, "Room is locked by the host"
        if room.first_open_seat() is None:
            return None, None, "Table is full (8/8 seats occupied)"

        player_id = generate_player_id()
        session_token = generate_session_token()
        clean_name = display_name.strip()[:24] or "Guest"

        player = Player(
            player_id=player_id,
            session_token=session_token,
            display_name=clean_name,
            status=PlayerStatus.PENDING,
            is_host=False,
            connected=True,
        )
        room.players[player_id] = player
        self._sessions[session_token] = (room.room_id, player_id)
        return room, player, None

    def approve_player(
        self, room_id: str, host_id: str, player_id: str, buy_in_amount: int
    ) -> tuple[bool, str, Optional[Player], bool]:
        """Approve a PENDING applicant. Never used for already-seated rebuys."""
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None, False
        if room.host_id != host_id:
            return False, "Only the host can approve players", None, False

        player = room.players.get(player_id)
        if not player:
            return False, "Applicant not found", None, False
        if player.status != PlayerStatus.PENDING:
            return False, "Player is not awaiting admission", None, False

        seat = room.first_open_seat()
        if seat is None:
            return False, "No open seats remaining", None, False

        buy_in = max(1, int(buy_in_amount))
        player.seat_index = seat
        player.stack = buy_in
        player.total_buy_in = buy_in
        player.pending_stack_delta = 0

        staged = room.is_mid_hand()
        player.status = PlayerStatus.WAITING_NEXT_HAND if staged else PlayerStatus.SEATED
        room.add_log(
            f"{player.display_name} seated at #{seat + 1} with ${buy_in:,}"
            + (" (joins next hand)." if staged else ".")
        )
        return True, "", player, staged

    def reject_player(self, room_id: str, host_id: str, player_id: str) -> tuple[bool, str, Optional[Player]]:
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None
        if room.host_id != host_id:
            return False, "Only the host can reject players", None
        player = room.players.get(player_id)
        if not player or player.status != PlayerStatus.PENDING:
            return False, "Applicant not found", None
        room.players.pop(player_id, None)
        self._sessions.pop(player.session_token, None)
        return True, "", player

    def request_rebuy(self, room_id: str, player_id: str, amount: int) -> tuple[bool, str, Optional[Player]]:
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None
        player = room.players.get(player_id)
        if not player or player.seat_index is None:
            return False, "Seated player not found", None
        clean_amt = max(1, int(amount))
        player.pending_rebuy_request = clean_amt
        return True, "", player

    def approve_rebuy(
        self, room_id: str, host_id: str, player_id: str, amount: int
    ) -> tuple[bool, str, Optional[Player], bool]:
        """Guardrail #4: Dedicated rebuy approval for already-seated players; never reassigns seat."""
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None, False
        if room.host_id != host_id:
            return False, "Only the host can approve rebuys", None, False
        player = room.players.get(player_id)
        if not player or player.seat_index is None:
            return False, "Seated player not found", None, False

        topup = max(1, int(amount))
        player.pending_rebuy_request = None
        player.wants_sit_out = False
        player.paid_first_sitout_blind = False
        player.total_buy_in += topup
        staged = room.is_mid_hand()
        if staged:
            player.pending_stack_delta += topup
            room.add_log(f"Staged +${topup:,} rebuy for {player.display_name} (next hand).")
        else:
            player.stack += topup
            if player.status == PlayerStatus.SITTING_OUT and not player.wants_sit_out:
                player.status = PlayerStatus.SEATED
            room.add_log(f"{player.display_name} rebought +${topup:,} (stack: ${player.stack:,}).")
        return True, "", player, staged

    def reject_rebuy(self, room_id: str, host_id: str, player_id: str) -> tuple[bool, str, Optional[Player]]:
        """Guardrail #4: Dedicated rebuy rejection; never removes player or reassigns seat."""
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None
        if room.host_id != host_id:
            return False, "Only the host can reject rebuys", None
        player = room.players.get(player_id)
        if not player or player.seat_index is None:
            return False, "Seated player not found", None
        player.pending_rebuy_request = None
        return True, "", player

    def adjust_stack(
        self, room_id: str, host_id: str, player_id: str, delta: int
    ) -> tuple[bool, str, Optional[Player], bool]:
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None, False
        if room.host_id != host_id:
            return False, "Only the host can adjust stacks", None, False
        player = room.players.get(player_id)
        if not player or player.seat_index is None:
            return False, "Seated player not found", None, False

        delta_int = int(delta)
        player.total_buy_in = max(0, player.total_buy_in + delta_int)
        staged = room.is_mid_hand()
        if staged:
            player.pending_stack_delta += delta_int
            sign = "+" if delta_int >= 0 else ""
            room.add_log(f"Staged {sign}${delta_int:,} for {player.display_name} (applies next hand).")
        else:
            player.stack = max(0, player.stack + delta_int)
            if player.stack <= 0:
                player.status = PlayerStatus.SITTING_OUT
            elif player.status == PlayerStatus.SITTING_OUT and not player.wants_sit_out:
                player.status = PlayerStatus.SEATED
        return True, "", player, staged

    def propose_exact_balance(
        self, room_id: str, host_id: str, player_id: str, target_balance: int
    ) -> tuple[bool, str, Optional[Player], bool, bool]:
        """Set host's own exact stack directly or propose exact stack change to another player."""
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None, False, False
        if room.host_id != host_id:
            return False, "Only the host can modify balances", None, False, False
        player = room.players.get(player_id)
        if not player or player.seat_index is None:
            return False, "Seated player not found", None, False, False

        clean_target = max(0, int(target_balance))
        staged = room.is_mid_hand()
        if player_id == host_id:
            player.pending_balance_proposal = None
            if staged:
                player.pending_target_stack = clean_target
                room.add_log(
                    f"Host scheduled self balance update to ${clean_target:,} (applies next hand)."
                )
            else:
                old_stack = player.stack
                player.stack = clean_target
                player.total_buy_in = max(0, player.total_buy_in + (clean_target - old_stack))
                if player.stack <= 0:
                    player.status = PlayerStatus.SITTING_OUT
                elif player.status == PlayerStatus.SITTING_OUT and not player.wants_sit_out:
                    player.status = PlayerStatus.SEATED
                room.add_log(
                    f"Host updated self balance: ${old_stack:,} -> ${clean_target:,}."
                )
            return True, "", player, False, staged

        player.pending_balance_proposal = clean_target
        room.add_log(
            f"Host proposed setting {player.display_name}'s balance to ${clean_target:,} (awaiting approval)."
        )
        return True, "", player, True, staged

    def respond_balance_proposal(
        self, room_id: str, player_id: str, accept: bool
    ) -> tuple[bool, str, Optional[Player], Optional[int], bool]:
        """Player accepts or declines a host exact-balance modification proposal."""
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None, None, False
        player = room.players.get(player_id)
        if not player or player.seat_index is None:
            return False, "Seated player not found", None, None, False
        if player.pending_balance_proposal is None:
            return False, "No pending balance change proposal", None, None, False

        proposed = player.pending_balance_proposal
        player.pending_balance_proposal = None
        staged = room.is_mid_hand()

        if not accept:
            room.add_log(
                f"{player.display_name} declined host balance change to ${proposed:,}."
            )
            return True, "", player, None, staged

        if staged:
            player.pending_target_stack = proposed
            room.add_log(
                f"{player.display_name} accepted balance update to ${proposed:,} (applies next hand)."
            )
        else:
            old_stack = player.stack
            player.stack = proposed
            player.total_buy_in = max(0, player.total_buy_in + (proposed - old_stack))
            if player.stack <= 0:
                player.status = PlayerStatus.SITTING_OUT
            elif player.status == PlayerStatus.SITTING_OUT and not player.wants_sit_out:
                player.status = PlayerStatus.SEATED
            room.add_log(
                f"{player.display_name} accepted balance update: ${old_stack:,} -> ${proposed:,}."
            )
        return True, "", player, proposed, staged

    def update_settings(
        self, room_id: str, host_id: str, updates: dict[str, Any]
    ) -> tuple[bool, str, bool]:
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", False
        if room.host_id != host_id:
            return False, "Only the host can update settings", False

        base = room.pending_settings or room.settings
        new_settings = base.copy_with(updates)
        staged = room.is_mid_hand()
        if staged:
            room.pending_settings = new_settings
        else:
            room.settings = new_settings
            room.pending_settings = None
        return True, "", staged

    def lock_room(self, room_id: str, host_id: str, locked: bool) -> tuple[bool, str]:
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found"
        if room.host_id != host_id:
            return False, "Only the host can lock or unlock the room"
        room.is_locked = bool(locked)
        room.add_log("Room locked by host." if room.is_locked else "Room unlocked by host.")
        return True, ""

    def kick_player(self, room_id: str, host_id: str, player_id: str) -> tuple[bool, str, Optional[Player]]:
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None
        if room.host_id != host_id:
            return False, "Only the host can kick players", None
        if player_id == host_id:
            return False, "Host cannot kick themselves", None
        player = room.players.get(player_id)
        if not player:
            return False, "Player not found", None

        room.players.pop(player_id, None)
        self._sessions.pop(player.session_token, None)
        if player.seat_index is not None:
            cashed_out = max(0, player.stack + player.pending_stack_delta)
            room.departed_ledger.append(
                {
                    "player_id": player.player_id,
                    "display_name": player.display_name,
                    "seat_index": player.seat_index,
                    "total_buy_in": player.total_buy_in,
                    "current_stack": cashed_out,
                    "left": True,
                    "left_at_hand": room.hand_number,
                }
            )
        room.add_log(f"{player.display_name} was removed from the table.")
        return True, "", player

    def transfer_chips(
        self, room_id: str, from_id: str, to_id: str, amount: int
    ) -> tuple[bool, str, Optional[Player], Optional[Player], bool]:
        """Transfer chips directly from one seated player's stack to another without altering Buy-In."""
        room = self.get_room(room_id)
        if not room:
            return False, "Room not found", None, None, False
        if from_id == to_id:
            return False, "Cannot send chips to yourself", None, None, False
        sender = room.players.get(from_id)
        recipient = room.players.get(to_id)
        if not sender or sender.seat_index is None:
            return False, "Sender is not seated at the table", None, None, False
        if not recipient or recipient.seat_index is None:
            return False, "Recipient is not seated at the table", None, None, False

        try:
            clean_amt = int(amount)
        except (TypeError, ValueError):
            return False, "Invalid transfer amount", None, None, False
        if clean_amt <= 0:
            return False, "Transfer amount must be positive", None, None, False

        in_live_hand = (
            room.status in (RoomStatus.PLAYING, RoomStatus.PAUSED)
            and room.hand_state is not None
            and getattr(room.hand_state, "phase", None) != "showdown"
        )
        hand_participants = set(room.hand_state.participant_ids) if (in_live_hand and room.hand_state) else set()
        if in_live_hand and from_id in hand_participants and sender.status in (
            PlayerStatus.SEATED,
            PlayerStatus.ALL_IN,
        ):
            return False, "Finish or fold the active hand before sending chips", None, None, False

        if sender.stack < clean_amt:
            return False, "Insufficient stack for this transfer", None, None, False

        sender.stack -= clean_amt
        if sender.stack <= 0:
            sender.stack = 0
            sender.status = PlayerStatus.SITTING_OUT

        recipient_staged = in_live_hand and to_id in hand_participants
        if recipient_staged:
            recipient.pending_stack_delta += clean_amt
            room.add_log(
                f"{sender.display_name} sent ${clean_amt:,} to {recipient.display_name} (applies next hand)."
            )
        else:
            recipient.stack += clean_amt
            if recipient.status == PlayerStatus.SITTING_OUT and not recipient.wants_sit_out:
                recipient.status = PlayerStatus.SEATED
            room.add_log(
                f"{sender.display_name} sent ${clean_amt:,} to {recipient.display_name}."
            )
        return True, "", sender, recipient, recipient_staged

    def finalize_hand_and_promote_staged(self, room: Room) -> list[str]:
        """Apply staged mutations and transition 0-chip players to SITTING_OUT after hand ends."""
        busted_ids: list[str] = []

        if room.pending_settings is not None:
            room.settings = room.pending_settings
            room.pending_settings = None

        if room.next_game_mode is not None:
            room.game_mode = room.next_game_mode
            room.next_game_mode = None

        for player in room.seated_players():
            if player.pending_target_stack is not None:
                old_stack = player.stack
                player.stack = max(0, player.pending_target_stack)
                player.total_buy_in = max(0, player.total_buy_in + (player.stack - old_stack))
                player.pending_target_stack = None

            if player.pending_stack_delta != 0:
                player.stack = max(0, player.stack + player.pending_stack_delta)
                player.pending_stack_delta = 0

            if not player.wants_sit_out:
                player.paid_first_sitout_blind = False

            # Keep hole_cards/tp_hand/he_hand until the next hand starts so players
            # can still view their own hand and optionally show cards post-round.
            player.current_bet = 0
            player.total_hand_bet = 0
            player.has_acted_intermediate = False
            player.acted_at_raise_seq = -1

            if player.stack <= 0:
                player.status = PlayerStatus.SITTING_OUT
                busted_ids.append(player.player_id)
            elif player.wants_sit_out:
                player.status = PlayerStatus.SITTING_OUT
            elif player.status in (
                PlayerStatus.FOLDED,
                PlayerStatus.ALL_IN,
                PlayerStatus.WAITING_NEXT_HAND,
                PlayerStatus.SITTING_OUT,
                PlayerStatus.SEATED,
            ):
                player.status = PlayerStatus.SEATED

        return busted_ids

