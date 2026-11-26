import asyncio
from dataclasses import dataclass, field
from typing import Any, Awaitable, Callable, Optional

from engine.base import GameMode
from engine.betting import (
    BettingState,
    get_blind_seats,
    get_first_to_act,
    get_valid_actions,
    next_active_player,
    ordered_seats_from,
    validate_and_apply_action,
)
from engine.deck import Card, Deck
from engine.pot import calculate_pots
from engine.registry import get_game_mode
from engine.timer import TimerKind
from evaluators.holdem_eval import evaluate_best_holdem
from evaluators.teenpatti_eval import evaluate_teenpatti
from rooms.manager import RoomManager
from rooms.models import Player, PlayerStatus, Room, RoomStatus
from voting.rabbit import RabbitVoteState


@dataclass
class HandState:
    hand_number: int
    mode_name: str
    deck: Deck
    participant_ids: list[str]
    community_cards: list[Card] = field(default_factory=list)
    round_index: int = 0
    phase: str = "preflop"  # preflop, flop, discard, turn, river, partition, showdown
    betting: Optional[BettingState] = None
    showdown_result: Optional[dict[str, Any]] = None
    rabbit_vote: Optional[RabbitVoteState] = None
    rabbit_revealed_cards: list[Card] = field(default_factory=list)


EmitPlayerFn = Callable[[str, str, dict[str, Any], Optional[int]], Awaitable[None]]


class GameOrchestrator:
    """Coordinates hand progression, timers, mode phases, showdown, and rabbit voting."""

    def __init__(
        self,
        room_manager: RoomManager,
        emit_to_player: EmitPlayerFn,
        runout_delay_s: float = 0.45,
    ) -> None:
        self.room_manager = room_manager
        self.emit_to_player = emit_to_player
        self.runout_delay_s = runout_delay_s

    def _next_seq(self, room: Room) -> int:
        room.seq += 1
        return room.seq

    async def broadcast_event(
        self, room: Room, msg_type: str, payload: dict[str, Any]
    ) -> None:
        seq = self._next_seq(room)
        for pid in list(room.players.keys()):
            await self.emit_to_player(pid, msg_type, payload, seq)

    async def broadcast_room_state(self, room: Room) -> None:
        seq = self._next_seq(room)
        for pid in list(room.players.keys()):
            proj = self.project_room_state(room, pid)
            await self.emit_to_player(pid, "room:state", {"room_projection": proj}, seq)

    def _hero_hint(self, player: Player, hand: Optional[HandState]) -> Optional[str]:
        if not hand or not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        mode = get_game_mode(hand.mode_name)
        custom = mode.hero_hint(player, hand.community_cards)
        if custom is not None:
            return custom
        if hand.mode_name == "pokerpatti":
            if len(player.tp_hand) == 3 and len(player.he_hand) == 2:
                _, tp_desc = evaluate_teenpatti(player.tp_hand)
                _, he_desc = evaluate_best_holdem(player.he_hand, hand.community_cards)
                return f"TP: {tp_desc} • HE: {he_desc}"
            return "5 Cards • Partition after River"
        _, desc = evaluate_best_holdem(player.hole_cards, hand.community_cards)
        return desc

    def project_room_state(self, room: Room, viewer_id: str) -> dict[str, Any]:
        hand: Optional[HandState] = room.hand_state
        is_showdown = hand is not None and hand.phase == "showdown" and hand.showdown_result is not None
        revealed_pids = set(hand.showdown_result.get("revealed_hands", {}).keys()) if is_showdown else set()

        seated_list = [
            p.to_public_dict(
                reveal_cards=(p.player_id in revealed_pids),
                is_self=(p.player_id == viewer_id),
            )
            for p in room.seated_players()
        ]

        viewer = room.players.get(viewer_id)
        hero_hint = self._hero_hint(viewer, hand) if viewer else None

        hand_proj: Optional[dict[str, Any]] = None
        if hand is not None:
            participants = [room.players[pid] for pid in hand.participant_ids if pid in room.players]
            contribs = {p.player_id: p.total_hand_bet for p in participants}
            folded = {p.player_id for p in participants if p.status == PlayerStatus.FOLDED}
            pots = calculate_pots(contribs, folded)
            pot_total = sum(contribs.values())

            turn_info = None
            active_pid = hand.betting.active_player_id if hand.betting else None
            if active_pid and active_pid == viewer_id and viewer is not None and hand.betting is not None:
                turn_info = get_valid_actions(viewer, hand.betting)

            hand_proj = {
                "hand_number": hand.hand_number,
                "mode": hand.mode_name,
                "phase": hand.phase,
                "community_cards": [c.to_dict() for c in hand.community_cards],
                "pot_total": pot_total,
                "side_pots": [sp.to_dict() for sp in pots],
                "active_player_id": active_pid,
                "turn_info": turn_info,
                "hero_hint": hero_hint,
                "showdown_result": hand.showdown_result,
                "rabbit_vote": hand.rabbit_vote.summary() if hand.rabbit_vote else None,
                "rabbit_revealed_cards": [c.to_dict() for c in hand.rabbit_revealed_cards],
            }

        proj: dict[str, Any] = {
            "room_id": room.room_id,
            "host_id": room.host_id,
            "status": room.status.value,
            "is_locked": room.is_locked,
            "game_mode": room.game_mode,
            "next_game_mode": room.next_game_mode,
            "hand_number": room.hand_number,
            "dealer_seat": room.dealer_seat,
            "settings": room.settings.to_dict(),
            "pending_settings": room.pending_settings.to_dict() if room.pending_settings else None,
            "players": seated_list,
            "timer": room.timer_controller.current_state(),
            "hand": hand_proj,
            "dealer_log": room.dealer_log[-25:],
        }

        if viewer_id == room.host_id:
            proj["pending_applicants"] = [
                {"player_id": p.player_id, "display_name": p.display_name}
                for p in room.pending_applicants()
            ]
            proj["pending_rebuys"] = [
                {
                    "player_id": p.player_id,
                    "display_name": p.display_name,
                    "seat_index": p.seat_index,
                    "amount": p.pending_rebuy_request,
                    "current_stack": p.stack,
                }
                for p in room.pending_rebuys()
            ]

        return proj

    def _eligible_players_for_hand(self, room: Room) -> list[Player]:
        return [
            p
            for p in room.seated_players()
            if p.status == PlayerStatus.SEATED and p.stack > 0 and not p.wants_sit_out
        ]

    async def start_hand(self, room: Room) -> tuple[bool, str]:
        if room.status in (RoomStatus.PLAYING, RoomStatus.PAUSED):
            return False, "A hand is already in progress"

        room.timer_controller.cancel()
        self.room_manager.finalize_hand_and_promote_staged(room)

        eligible = self._eligible_players_for_hand(room)
        if len(eligible) < 2:
            room.status = RoomStatus.WAITING
            await self.broadcast_room_state(room)
            return False, "Need at least 2 funded seated players to start a hand"

        mode: GameMode = get_game_mode(room.game_mode)
        can_start, start_err = mode.validate_can_start(len(eligible))
        if not can_start:
            room.status = RoomStatus.WAITING
            await self.broadcast_room_state(room)
            return False, start_err

        room.hand_number += 1
        for p in room.seated_players():
            p.reset_for_new_hand()

        # Advance dealer button clockwise among eligible seated players
        if room.dealer_seat < 0:
            room.dealer_seat = eligible[0].seat_index or 0
        else:
            ordered = ordered_seats_from(eligible, room.dealer_seat, room.settings.max_players)
            room.dealer_seat = ordered[0].seat_index or 0

        deck = mode.build_deck(room.settings)
        mode.deal_hole_cards(eligible, deck)
        rounds = mode.get_betting_rounds()
        first_round = rounds[0]

        hand = HandState(
            hand_number=room.hand_number,
            mode_name=mode.name,
            deck=deck,
            participant_ids=[p.player_id for p in eligible],
            round_index=0,
            phase=first_round,
        )
        room.hand_state = hand
        room.status = RoomStatus.PLAYING

        # Post Antes
        if room.settings.ante > 0:
            for p in eligible:
                ante_paid = min(p.stack, room.settings.ante)
                p.stack -= ante_paid
                p.total_hand_bet += ante_paid
                if p.stack == 0:
                    p.status = PlayerStatus.ALL_IN

        # Post Small Blind & Big Blind (supports 2P Heads-Up & 3+P)
        sb_player, bb_player = get_blind_seats(eligible, room.dealer_seat, room.settings.max_players)
        sb_paid = min(sb_player.stack, room.settings.small_blind)
        sb_player.stack -= sb_paid
        sb_player.current_bet += sb_paid
        sb_player.total_hand_bet += sb_paid
        if sb_player.stack == 0:
            sb_player.status = PlayerStatus.ALL_IN

        bb_paid = min(bb_player.stack, room.settings.big_blind)
        bb_player.stack -= bb_paid
        bb_player.current_bet += bb_paid
        bb_player.total_hand_bet += bb_paid
        if bb_player.stack == 0:
            bb_player.status = PlayerStatus.ALL_IN

        betting = BettingState(
            round_name=first_round,
            big_blind=room.settings.big_blind,
            current_bet=max(sb_player.current_bet, bb_player.current_bet, room.settings.big_blind),
            last_full_raise_delta=room.settings.big_blind,
            last_full_raise_seq=0,
        )
        hand.betting = betting

        room.add_log(
            f"Hand #{room.hand_number} ({mode.label}) started. Blinds {room.settings.small_blind}/{room.settings.big_blind}."
        )

        # Send hand:start individually so hole cards stay private
        seq = self._next_seq(room)
        for pid in list(room.players.keys()):
            player = room.players[pid]
            your_cards = [c.to_dict() for c in player.hole_cards] if pid in hand.participant_ids else []
            await self.emit_to_player(
                pid,
                "hand:start",
                {
                    "hand_number": room.hand_number,
                    "mode": mode.name,
                    "dealer_seat": room.dealer_seat,
                    "blinds": {"sb": room.settings.small_blind, "bb": room.settings.big_blind},
                    "your_cards": your_cards,
                    "room_state": self.project_room_state(room, pid),
                },
                seq,
            )

        await self._advance_betting_or_street(room)
        return True, ""

    def _hand_participants(self, room: Room) -> list[Player]:
        if not room.hand_state:
            return []
        return [room.players[pid] for pid in room.hand_state.participant_ids if pid in room.players]

    async def _advance_betting_or_street(self, room: Room) -> None:
        hand = room.hand_state
        if not hand:
            return
        participants = self._hand_participants(room)
        non_folded = [p for p in participants if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)]

        # Early fold win!
        if len(non_folded) == 1:
            await self._resolve_uncontested_win(room, non_folded[0])
            return

        betting = hand.betting
        assert betting is not None

        # Determine next player who needs to act
        next_player: Optional[Player] = None
        able = [p for p in participants if p.status == PlayerStatus.SEATED and p.stack > 0]
        if betting.active_player_id is None:
            # Start of this street: check if betting is even possible
            if len(able) >= 2 or any(p.current_bet < betting.current_bet for p in able):
                next_player = get_first_to_act(
                    participants, room.dealer_seat, hand.phase, room.settings.max_players
                )
        else:
            prev = room.players.get(betting.active_player_id)
            if prev is not None:
                next_player = next_active_player(
                    participants, betting, prev, room.settings.max_players
                )

        if next_player is not None:
            betting.active_player_id = next_player.player_id
            duration_ms = room.settings.turn_timer_seconds * 1000
            room.timer_controller.start_timer(
                TimerKind.TURN,
                duration_ms,
                self._on_turn_timeout,
                room.room_id,
                next_player.player_id,
                target_player_id=next_player.player_id,
            )
            turn_info = get_valid_actions(next_player, betting)
            await self.broadcast_event(
                room,
                "hand:turn",
                {
                    "player_id": next_player.player_id,
                    "timer_ms": duration_ms,
                    **turn_info,
                },
            )
            await self.broadcast_room_state(room)
            return

        # Betting round closed -> clear street bets and check intermediate phase or next street
        betting.active_player_id = None
        room.timer_controller.cancel()
        await self._on_betting_round_complete(room)

    async def _on_betting_round_complete(self, room: Room) -> None:
        hand = room.hand_state
        if not hand:
            return
        mode = get_game_mode(hand.mode_name)
        current_round = hand.phase

        # Check intermediate phase after this round (Pineapple discard after flop, PokerPatti partition after river)
        inter = mode.get_intermediate_phase(current_round)
        if inter is not None:
            await self._start_intermediate_phase(room, mode, inter)
            return

        await self._advance_to_next_street_or_showdown(room, mode)

    async def _start_intermediate_phase(self, room: Room, mode: GameMode, phase_name: str) -> None:
        hand = room.hand_state
        assert hand is not None
        hand.betting = None
        participants = self._hand_participants(room)
        active = [p for p in participants if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)]
        for p in active:
            p.has_acted_intermediate = False

        hand.phase = phase_name
        duration_ms = mode.get_intermediate_timer_seconds(room.settings) * 1000
        kind = {
            "discard": TimerKind.DISCARD,
            "partition": TimerKind.PARTITION,
            "draw": TimerKind.DRAW,
        }.get(phase_name, TimerKind.PARTITION)
        room.timer_controller.start_timer(
            kind,
            duration_ms,
            self._on_intermediate_timeout,
            room.room_id,
        )
        await self.broadcast_event(
            room,
            "hand:phase",
            {"phase": phase_name, "timer_ms": duration_ms},
        )
        await self.broadcast_room_state(room)

    async def _advance_to_next_street_or_showdown(self, room: Room, mode: GameMode) -> None:
        hand = room.hand_state
        assert hand is not None
        rounds = mode.get_betting_rounds()

        # Reset per-street bets before advancing
        for p in self._hand_participants(room):
            p.current_bet = 0
            p.acted_at_raise_seq = -1

        hand.round_index += 1
        if hand.round_index >= len(rounds):
            await self._resolve_showdown(room, mode)
            return

        next_round = rounds[hand.round_index]
        hand.phase = next_round
        new_cards = mode.deal_community(hand.deck, next_round)
        hand.community_cards.extend(new_cards)

        hand.betting = BettingState(
            round_name=next_round,
            big_blind=room.settings.big_blind,
            current_bet=0,
            last_full_raise_delta=room.settings.big_blind,
            last_full_raise_seq=0,
        )

        pot_total = sum(p.total_hand_bet for p in self._hand_participants(room))
        if new_cards:
            room.add_log(
                f"{next_round.capitalize()}: {' '.join(c.label for c in new_cards)}."
            )
            await self.broadcast_event(
                room,
                "hand:deal_community",
                {
                    "round": next_round,
                    "cards": [c.to_dict() for c in new_cards],
                    "pot": pot_total,
                },
            )
        else:
            room.add_log(f"{next_round.capitalize()} betting round started.")

        # Check if further betting is possible on this street
        participants = self._hand_participants(room)
        able = [p for p in participants if p.status == PlayerStatus.SEATED and p.stack > 0]
        if len(able) < 2:
            # All-in runout! Guardrail #3: Still pause for Crazy Pineapple flop discard or PokerPatti river partition!
            await self.broadcast_room_state(room)
            if self.runout_delay_s > 0:
                await asyncio.sleep(self.runout_delay_s)
            while room.status == RoomStatus.PAUSED:
                await asyncio.sleep(0.1)
            await self._on_betting_round_complete(room)
            return

        await self._advance_betting_or_street(room)

    async def handle_player_action(
        self, room: Room, player_id: str, action: str, amount: Optional[int] = None
    ) -> tuple[bool, str]:
        if room.status == RoomStatus.PAUSED:
            return False, "Table is currently paused by the host"
        if room.status != RoomStatus.PLAYING:
            return False, "Hand is not currently accepting betting actions"
        hand = room.hand_state
        if not hand or not hand.betting:
            return False, "No active betting round"
        if hand.phase not in get_game_mode(hand.mode_name).get_betting_rounds():
            return False, "Not currently in a betting phase"
        if player_id not in hand.participant_ids:
            return False, "You are not participating in this hand"

        player = room.players.get(player_id)
        if not player:
            return False, "Player not found"

        ok, err, paid = validate_and_apply_action(
            room.status, player, hand.betting, action, amount
        )
        if not ok:
            return False, err

        room.timer_controller.cancel()
        pot_total = sum(p.total_hand_bet for p in self._hand_participants(room))
        act_label = action.upper() if action != "raise" else f"RAISE TO {player.current_bet}"
        if action == "all_in":
            act_label = f"ALL-IN {player.current_bet}"
        room.add_log(f"{player.display_name}: {act_label}")

        await self.broadcast_event(
            room,
            "hand:action",
            {
                "player_id": player_id,
                "action": action,
                "amount": paid,
                "player_bet": player.current_bet,
                "player_stack": player.stack,
                "pot": pot_total,
            },
        )
        await self._advance_betting_or_street(room)
        return True, ""

    async def handle_intermediate_submission(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> tuple[bool, str]:
        if room.status == RoomStatus.PAUSED:
            return False, "Table is currently paused by the host"
        if room.status != RoomStatus.PLAYING:
            return False, "Hand is not currently in progress"
        hand = room.hand_state
        if not hand or hand.phase not in ("discard", "partition", "draw"):
            return False, "Not currently in an intermediate card phase"
        if player_id not in hand.participant_ids:
            return False, "You are not participating in this hand"

        mode = get_game_mode(hand.mode_name)
        ok, err, result = mode.handle_intermediate_action(room, player_id, action_data)
        if not ok:
            return False, err

        if hand.phase == "discard":
            seq = self._next_seq(room)
            for pid in list(room.players.keys()):
                payload: dict[str, Any] = {"player_id": player_id}
                if pid == player_id:
                    payload["your_remaining_cards"] = result["remaining_cards"]
                await self.emit_to_player(pid, "hand:discard_done", payload, seq)
        elif hand.phase == "draw":
            seq = self._next_seq(room)
            for pid in list(room.players.keys()):
                payload = {
                    "player_id": player_id,
                    "swapped_count": result["swapped_count"],
                }
                if pid == player_id:
                    payload["your_cards"] = result["cards"]
                await self.emit_to_player(pid, "hand:draw_done", payload, seq)
        else:
            await self.broadcast_event(room, "hand:partition_done", {"player_id": player_id})

        # Check if all non-folded participants have submitted
        participants = self._hand_participants(room)
        waiting = [
            p
            for p in participants
            if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN) and not p.has_acted_intermediate
        ]
        if not waiting:
            room.timer_controller.cancel()
            await self._advance_to_next_street_or_showdown(room, mode)
        else:
            await self.broadcast_room_state(room)
        return True, ""

    async def _on_turn_timeout(self, room_id: str, player_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.PLAYING or not room.hand_state or not room.hand_state.betting:
            return
        if room.hand_state.phase not in get_game_mode(room.hand_state.mode_name).get_betting_rounds():
            return
        if room.hand_state.betting.active_player_id != player_id:
            return
        player = room.players.get(player_id)
        if not player:
            return
        to_call = max(0, room.hand_state.betting.current_bet - player.current_bet)
        auto_act = "check" if to_call == 0 else "fold"
        room.add_log(f"{player.display_name} timed out -> Auto-{auto_act}.")
        await self.handle_player_action(room, player_id, auto_act)

    async def _on_intermediate_timeout(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.PLAYING or not room.hand_state:
            return
        hand = room.hand_state
        if hand.phase not in ("discard", "partition", "draw"):
            return
        mode = get_game_mode(hand.mode_name)
        events = mode.handle_intermediate_timeout(room)
        for ev in events:
            pid = ev["player_id"]
            if hand.phase == "discard":
                await self.emit_to_player(
                    pid,
                    "hand:discard_done",
                    {"player_id": pid, "your_remaining_cards": ev["remaining_cards"]},
                    None,
                )
            elif hand.phase == "draw":
                await self.emit_to_player(
                    pid,
                    "hand:draw_done",
                    {
                        "player_id": pid,
                        "swapped_count": ev["swapped_count"],
                        "your_cards": ev["cards"],
                    },
                    None,
                )
            else:
                await self.broadcast_event(room, "hand:partition_done", {"player_id": pid})
        await self._advance_to_next_street_or_showdown(room, mode)

    async def _resolve_showdown(self, room: Room, mode: GameMode) -> None:
        hand = room.hand_state
        assert hand is not None
        room.timer_controller.cancel()
        hand.betting = None
        hand.phase = "showdown"

        participants = self._hand_participants(room)
        contribs = {p.player_id: p.total_hand_bet for p in participants}
        folded = {p.player_id for p in participants if p.status == PlayerStatus.FOLDED}

        result = mode.evaluate_showdown(
            participants,
            hand.community_cards,
            contribs,
            folded,
            room.dealer_seat,
            room.settings.max_players,
        )
        hand.showdown_result = result

        for pid, payout in result["total_payouts"].items():
            if pid in room.players:
                room.players[pid].stack += payout
                room.add_log(f"{room.players[pid].display_name} won ${payout:,} at showdown.")

        await self.broadcast_event(room, "hand:showdown", result)
        busted = self.room_manager.finalize_hand_and_promote_staged(room)
        room.status = RoomStatus.BETWEEN_HANDS
        await self.broadcast_event(
            room,
            "hand:end",
            {
                "hand_number": room.hand_number,
                "next_dealer": room.dealer_seat,
                "busted_players": busted,
            },
        )
        await self.broadcast_room_state(room)

    async def _resolve_uncontested_win(self, room: Room, winner: Player) -> None:
        hand = room.hand_state
        assert hand is not None
        room.timer_controller.cancel()
        hand.betting = None
        hand.phase = "showdown"

        participants = self._hand_participants(room)
        total_pot = sum(p.total_hand_bet for p in participants)
        winner.stack += total_pot
        room.add_log(f"{winner.display_name} won ${total_pot:,} uncontested.")

        result = {
            "mode": hand.mode_name,
            "uncontested": True,
            "pot_results": [
                {
                    "pot_index": 0,
                    "name": "Main Pot",
                    "amount": total_pot,
                    "winners": [winner.player_id],
                    "payouts": {winner.player_id: total_pot},
                    "winning_desc": "Opponents Folded",
                }
            ],
            "total_payouts": {winner.player_id: total_pot},
            "winners": [winner.player_id],
            "revealed_hands": {},
        }
        hand.showdown_result = result
        await self.broadcast_event(room, "hand:showdown", result)

        # Save remaining board count before finalize resets hand_state? Keep hand_state for rabbit display!
        mode = get_game_mode(hand.mode_name)
        remaining_needed = max(0, mode.community_card_count - len(hand.community_cards))
        eligible_voters = {p.player_id for p in participants}

        busted = self.room_manager.finalize_hand_and_promote_staged(room)
        await self.broadcast_event(
            room,
            "hand:end",
            {
                "hand_number": room.hand_number,
                "next_dealer": room.dealer_seat,
                "busted_players": busted,
            },
        )

        if room.settings.rabbit_hunting_enabled and remaining_needed > 0 and len(eligible_voters) >= 2:
            remaining_cards = hand.deck.peek_remaining(remaining_needed)
            hand.rabbit_vote = RabbitVoteState(
                eligible_voter_ids=eligible_voters,
                remaining_cards=remaining_cards,
                threshold=room.settings.rabbit_vote_threshold,
            )
            room.status = RoomStatus.RABBIT_VOTE
            timeout_ms = room.settings.rabbit_vote_seconds * 1000
            room.timer_controller.start_timer(
                TimerKind.RABBIT_VOTE,
                timeout_ms,
                self._on_rabbit_timeout,
                room.room_id,
            )
            await self.broadcast_event(
                room,
                "vote:rabbit_start",
                {
                    "timeout_ms": timeout_ms,
                    "remaining_cards_count": remaining_needed,
                },
            )
        else:
            room.status = RoomStatus.BETWEEN_HANDS

        await self.broadcast_room_state(room)

    async def handle_rabbit_vote(self, room: Room, player_id: str, vote: bool) -> tuple[bool, str]:
        if room.status == RoomStatus.PAUSED:
            return False, "Table is currently paused by the host"
        if room.status != RoomStatus.RABBIT_VOTE or not room.hand_state or not room.hand_state.rabbit_vote:
            return False, "No active rabbit hunting vote"

        rv = room.hand_state.rabbit_vote
        ok, err = rv.cast_vote(player_id, vote)
        if not ok:
            return False, err

        await self.broadcast_event(room, "vote:rabbit_update", rv.summary())
        if rv.resolved:
            room.timer_controller.cancel()
            await self._conclude_rabbit_vote(room)
        else:
            await self.broadcast_room_state(room)
        return True, ""

    async def _on_rabbit_timeout(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.RABBIT_VOTE or not room.hand_state or not room.hand_state.rabbit_vote:
            return
        room.hand_state.rabbit_vote.finalize_on_timeout()
        await self._conclude_rabbit_vote(room)

    async def _conclude_rabbit_vote(self, room: Room) -> None:
        hand = room.hand_state
        if not hand or not hand.rabbit_vote:
            return
        rv = hand.rabbit_vote
        passed = bool(rv.passed)
        revealed = [c.to_dict() for c in rv.remaining_cards] if passed else []
        if passed:
            hand.rabbit_revealed_cards = list(rv.remaining_cards)
            room.add_log(
                f"Rabbit Hunt passed: {' '.join(c.label for c in rv.remaining_cards)}"
            )
        else:
            room.add_log("Rabbit Hunt declined.")

        room.status = RoomStatus.BETWEEN_HANDS
        await self.broadcast_event(
            room,
            "vote:rabbit_result",
            {"passed": passed, "revealed_cards": revealed},
        )
        await self.broadcast_room_state(room)

    async def pause_game(self, room: Room, actor_id: str) -> tuple[bool, str]:
        if room.host_id != actor_id:
            return False, "Only the host can pause the table"
        if room.status == RoomStatus.PAUSED:
            return False, "Table is already paused"
        if room.status not in (RoomStatus.PLAYING, RoomStatus.RABBIT_VOTE):
            return False, "Can only pause during an active hand or vote"

        room.pre_pause_status = room.status
        room.status = RoomStatus.PAUSED
        kind, remaining_ms = room.timer_controller.pause()
        room.add_log(f"Table paused by host ({remaining_ms}ms remaining).")

        await self.broadcast_event(
            room,
            "game:paused",
            {
                "remaining_ms": remaining_ms,
                "timer_kind": kind.value if kind else None,
                "paused_by": actor_id,
            },
        )
        await self.broadcast_room_state(room)
        return True, ""

    async def resume_game(self, room: Room, actor_id: str) -> tuple[bool, str]:
        if room.host_id != actor_id:
            return False, "Only the host can resume the table"
        if room.status != RoomStatus.PAUSED:
            return False, "Table is not paused"

        room.status = room.pre_pause_status or RoomStatus.PLAYING
        room.pre_pause_status = None
        kind, remaining_ms = room.timer_controller.resume()
        room.add_log(f"Table resumed by host ({remaining_ms}ms remaining).")

        await self.broadcast_event(
            room,
            "game:resumed",
            {
                "remaining_ms": remaining_ms,
                "timer_kind": kind.value if kind else None,
            },
        )
        await self.broadcast_room_state(room)
        return True, ""

    async def show_player_cards(self, room: Room, player_id: str) -> tuple[bool, str]:
        """Allow a player to voluntarily reveal their hole cards post-round before the next hand."""
        if room.status not in (RoomStatus.BETWEEN_HANDS, RoomStatus.RABBIT_VOTE):
            return False, "Cards can only be shown between hands"
        hand = room.hand_state
        if not hand or not hand.showdown_result:
            return False, "No completed hand to show cards for"
        player = room.players.get(player_id)
        if not player or not player.hole_cards:
            return False, "You have no cards to show from this hand"

        revealed = hand.showdown_result.setdefault("revealed_hands", {})
        if player_id in revealed:
            return True, ""

        entry: dict[str, Any] = {
            "cards": [c.to_dict() for c in player.hole_cards],
        }
        if (
            hand.mode_name in ("pokerpatti", "seven77")
            and len(player.tp_hand) == 3
            and len(player.he_hand) == 2
        ):
            entry["tp_hand"] = [c.to_dict() for c in player.tp_hand]
            entry["he_hand"] = [c.to_dict() for c in player.he_hand]

        revealed[player_id] = entry
        room.add_log(
            f"{player.display_name} showed {' '.join(c.label for c in player.hole_cards)}."
        )
        await self.broadcast_event(
            room,
            "hand:cards_shown",
            {"player_id": player_id, "cards": entry["cards"]},
        )
        await self.broadcast_room_state(room)
        return True, ""

    async def kick_player_safely(self, room: Room, host_id: str, target_id: str) -> tuple[bool, str]:
        target = room.players.get(target_id)
        if not target:
            return False, "Player not found"
        if room.host_id != host_id:
            return False, "Only the host can kick players"
        if target_id == host_id:
            return False, "Host cannot kick themselves"

        was_active_turn = (
            room.hand_state is not None
            and room.hand_state.betting is not None
            and room.hand_state.betting.active_player_id == target_id
        )

        # If target is in an active hand, fold them first so pot/turn math remains invariant-safe
        if room.is_mid_hand() and room.hand_state and target_id in room.hand_state.participant_ids:
            if target.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
                target.status = PlayerStatus.FOLDED
                target.has_acted_intermediate = True
                if was_active_turn and room.hand_state.betting:
                    room.timer_controller.cancel()

        ok, err, kicked = self.room_manager.kick_player(room.room_id, host_id, target_id)
        if not ok:
            return False, err

        await self.emit_to_player(target_id, "player:kicked", {"player_id": target_id}, None)
        await self.broadcast_event(room, "player:kicked", {"player_id": target_id})

        if room.hand_state and target_id in room.hand_state.participant_ids:
            room.hand_state.participant_ids = [
                pid for pid in room.hand_state.participant_ids if pid != target_id
            ]
            if room.hand_state.phase in get_game_mode(room.hand_state.mode_name).get_betting_rounds():
                participants = self._hand_participants(room)
                non_folded = [
                    p for p in participants if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)
                ]
                if was_active_turn or len(non_folded) <= 1:
                    await self._advance_betting_or_street(room)
                    return True, ""
            elif room.hand_state.phase in ("discard", "partition", "draw"):
                participants = self._hand_participants(room)
                waiting = [
                    p
                    for p in participants
                    if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)
                    and not p.has_acted_intermediate
                ]
                if not waiting:
                    room.timer_controller.cancel()
                    await self._advance_to_next_street_or_showdown(
                        room, get_game_mode(room.hand_state.mode_name)
                    )
                    return True, ""

        await self.broadcast_room_state(room)
        return True, ""
