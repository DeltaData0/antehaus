from collections import Counter
import asyncio
from dataclasses import dataclass, field
import secrets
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
from engine.registry import eligible_modes_for, get_game_mode, list_categories, list_game_modes
from engine.timer import TimerKind
from evaluators.blackjack_eval import evaluate_blackjack_hand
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
    community_boards: list[list[Card]] = field(default_factory=list)
    round_index: int = 0
    phase: str = "preflop"  # preflop, flop, discard, turn, river, partition, showdown
    betting: Optional[BettingState] = None
    showdown_result: Optional[dict[str, Any]] = None
    rabbit_vote: Optional[RabbitVoteState] = None
    rabbit_revealed_cards: list[Card] = field(default_factory=list)
    rabbit_revealed_boards: list[list[Card]] = field(default_factory=list)
    dead_contributions: dict[str, int] = field(default_factory=dict)
    reveal_stage_index: int = 0
    blackjack_queue: list[str] = field(default_factory=list)
    blackjack_active_id: Optional[str] = None
    kill_rank: Optional[int] = None
    roulette_suits: dict[str, str] = field(default_factory=dict)
    roulette_votes_revealed: bool = False
    roulette_pending_flop: list[Card] = field(default_factory=list)
    roulette_revealed_count: int = 0
    roulette_results: Optional[dict[str, dict[str, Any]]] = None

_sys_rand = secrets.SystemRandom()
_SUIT_SYMBOLS = {"s": "♠", "h": "♥", "d": "♦", "c": "♣"}
_RANK_LABELS = {11: "J", 12: "Q", 13: "K", 14: "A"}


def _rank_label(rank: int) -> str:
    return _RANK_LABELS.get(rank, str(rank))


def _split_even_with_odd_chips(
    total: int, winners: list[Player], dealer_seat: int, max_players: int
) -> dict[str, int]:
    """Divide `total` across `winners`, awarding remainder chips clockwise left of dealer."""
    if not winners or total <= 0:
        return {w.player_id: 0 for w in winners}
    ordered = ordered_seats_from(winners, dealer_seat, max_players)
    base, rem = divmod(total, len(ordered))
    payouts = {w.player_id: base for w in ordered}
    for i in range(rem):
        payouts[ordered[i].player_id] += 1
    return payouts


EmitPlayerFn = Callable[[str, str, dict[str, Any], Optional[int]], Awaitable[None]]


class GameOrchestrator:
    """Coordinates hand progression, timers, mode phases, showdown, and rabbit voting."""

    def __init__(
        self,
        room_manager: RoomManager,
        emit_to_player: EmitPlayerFn,
        runout_delay_s: float = 0.45,
        announce_delay_ms: Optional[int] = None,
        reveal_delay_ms: Optional[int] = None,
        roulette_step_ms: Optional[int] = None,
        auto_deal_delay_ms: int = 7000,
    ) -> None:
        self.room_manager = room_manager
        self.emit_to_player = emit_to_player
        self.runout_delay_s = runout_delay_s
        self.announce_delay_ms = (
            (3000 if runout_delay_s > 0 else 0)
            if announce_delay_ms is None
            else max(0, int(announce_delay_ms))
        )
        self.reveal_delay_ms = (
            (5000 if runout_delay_s > 0 else 0)
            if reveal_delay_ms is None
            else max(0, int(reveal_delay_ms))
        )
        self.roulette_step_ms = (
            (1500 if runout_delay_s > 0 else 0)
            if roulette_step_ms is None
            else max(0, int(roulette_step_ms))
        )
        self.auto_deal_delay_ms = max(0, int(auto_deal_delay_ms))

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
        if mode.board_count > 1:
            board_hint = mode.hero_hint_boards(player, hand.community_boards)
            if board_hint is not None:
                return board_hint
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
        is_reveal_or_showdown = (
            hand is not None
            and hand.phase in ("reveal", "showdown")
            and hand.showdown_result is not None
        )
        is_staged_reveal = (
            hand is not None and hand.phase == "reveal" and hand.showdown_result is not None
        )
        revealed_pids = (
            set(hand.showdown_result.get("revealed_hands", {}).keys())
            if is_reveal_or_showdown
            else set()
        )
        stage_idx = hand.reveal_stage_index if is_staged_reveal and hand else 0

        seated_list = []
        for p in room.seated_players():
            p_dict = p.to_public_dict(
                reveal_cards=(p.player_id in revealed_pids),
                is_self=(p.player_id == viewer_id),
            )
            if hand is not None and p.chosen_suit is not None:
                if hand.roulette_votes_revealed or p.player_id == viewer_id:
                    p_dict["chosen_suit"] = p.chosen_suit
            if hand is not None and p.teased_card_codes:
                teased_counts = Counter(p.teased_card_codes)
                teased_objs = []
                for c in p.hole_cards:
                    if teased_counts[c.code] > 0:
                        teased_counts[c.code] -= 1
                        teased_objs.append(c.to_dict())
                if teased_objs:
                    p_dict["teased_cards"] = teased_objs
            if is_staged_reveal and hand and p.player_id != viewer_id and p.player_id in revealed_pids:
                if hand.mode_name in (
                    "pokerpatti",
                    "five55",
                    "seven77",
                    "nine99",
                    "poker21",
                    "seven_card_double",
                    "hilo_holdem",
                ):
                    p_dict.pop("hole_cards", None)
                    if stage_idx < 1:
                        p_dict.pop("tp_hand", None)
                elif hand.mode_name == "three_two_one":
                    p_dict.pop("hole_cards", None)
                    if "split_hands" in p_dict:
                        p_dict["split_hands"] = p_dict["split_hands"][: stage_idx + 1]
            seated_list.append(p_dict)

        viewer = room.players.get(viewer_id)
        hero_hint = self._hero_hint(viewer, hand) if viewer else None

        hand_proj: Optional[dict[str, Any]] = None
        if hand is not None:
            participants = [room.players[pid] for pid in hand.participant_ids if pid in room.players]
            contribs, folded = self._hand_contribs_and_folded(participants, hand)
            pots = calculate_pots(contribs, folded)
            pot_total = sum(contribs.values())

            turn_info = None
            active_pid = hand.betting.active_player_id if hand.betting else hand.blackjack_active_id
            if active_pid and active_pid == viewer_id and viewer is not None and hand.betting is not None:
                turn_info = get_valid_actions(viewer, hand.betting)
            blackjack_info = None
            if (
                hand.phase == "blackjack_hit"
                and viewer is not None
                and viewer.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)
            ):
                _, bj_total, bj_desc = evaluate_blackjack_hand(viewer.hole_cards)
                blackjack_info = {
                    "total": bj_total,
                    "desc": bj_desc,
                    "is_21": bj_total == 21,
                    "can_hit": (
                        active_pid == viewer_id
                        and bj_total <= 21
                        and hand.deck.remaining_count > 0
                    ),
                }

            projected_showdown = hand.showdown_result
            current_stage = None
            if is_staged_reveal and hand.showdown_result is not None:
                stages = hand.showdown_result.get("reveal_stages") or []
                if 0 <= stage_idx < len(stages):
                    current_stage = stages[stage_idx]
                filtered_rev = {}
                for pid, r_entry in hand.showdown_result.get("revealed_hands", {}).items():
                    if pid == viewer_id:
                        filtered_rev[pid] = r_entry
                    else:
                        masked: dict[str, Any] = {}
                        if "he_hand" in r_entry:
                            masked["he_hand"] = r_entry["he_hand"]
                            masked["he_desc"] = r_entry.get("he_desc")
                        if stage_idx >= 1 and "tp_hand" in r_entry:
                            masked["tp_hand"] = r_entry["tp_hand"]
                            masked["tp_desc"] = r_entry.get("tp_desc")
                        if "split_hands" in r_entry:
                            masked["split_hands"] = r_entry["split_hands"][: stage_idx + 1]
                        if (
                            "cards" in r_entry
                            and "he_hand" not in r_entry
                            and "split_hands" not in r_entry
                        ):
                            masked["cards"] = r_entry["cards"]
                            masked["holdem_desc"] = r_entry.get("holdem_desc")
                        filtered_rev[pid] = masked
                projected_showdown = {
                    "mode": hand.showdown_result.get("mode"),
                    "pot_results": [],
                    "total_payouts": {},
                    "winners": [],
                    "revealed_hands": filtered_rev,
                    "reveal_stages": stages[: stage_idx + 1],
                }
            elif hand.showdown_result is not None:
                stages = hand.showdown_result.get("reveal_stages") or []
                if stages:
                    current_stage = stages[-1]

            hand_proj = {
                "hand_number": hand.hand_number,
                "mode": hand.mode_name,
                "phase": hand.phase,
                "community_cards": [c.to_dict() for c in hand.community_cards],
                "community_boards": [[c.to_dict() for c in b] for b in hand.community_boards],
                "pot_total": pot_total,
                "side_pots": [sp.to_dict() for sp in pots],
                "active_player_id": active_pid,
                "turn_info": turn_info,
                "betting_info": (
                    {
                        "current_bet": hand.betting.current_bet,
                        "my_to_call": (
                            max(0, hand.betting.current_bet - viewer.current_bet)
                            if viewer is not None and viewer.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)
                            else 0
                        ),
                    }
                    if hand.betting is not None
                    else None
                ),
                "blackjack_info": blackjack_info,
                "kill_rank": hand.kill_rank,
                "roulette_info": (
                    {
                        "my_suit": hand.roulette_suits.get(viewer_id),
                        "votes_revealed": hand.roulette_votes_revealed,
                        "votes": dict(hand.roulette_suits) if hand.roulette_votes_revealed else {},
                        "revealed_count": hand.roulette_revealed_count,
                        "results": hand.roulette_results,
                    }
                    if hand.mode_name == "roulette_flop"
                    else None
                ),
                "hero_hint": hero_hint,
                "showdown_result": projected_showdown,
                "reveal_stage_index": stage_idx if is_staged_reveal else None,
                "current_reveal_stage": current_stage,
                "rabbit_vote": hand.rabbit_vote.summary() if hand.rabbit_vote else None,
                "rabbit_revealed_cards": [c.to_dict() for c in hand.rabbit_revealed_cards],
                "rabbit_revealed_boards": [[c.to_dict() for c in b] for b in hand.rabbit_revealed_boards],
            }

        ledger_entries = [
            {
                "player_id": p.player_id,
                "display_name": p.display_name,
                "seat_index": p.seat_index,
                "total_buy_in": p.total_buy_in,
                "current_stack": p.stack + p.pending_stack_delta,
                "left": False,
                "is_host": p.is_host,
            }
            for p in room.seated_players()
            if p.status != PlayerStatus.PENDING
        ] + [dict(entry) for entry in room.departed_ledger]

        proj: dict[str, Any] = {
            "room_id": room.room_id,
            "host_id": room.host_id,
            "status": room.status.value,
            "is_locked": room.is_locked,
            "auto_deal_enabled": room.auto_deal_enabled,
            "game_mode": room.game_mode,
            "next_game_mode": room.next_game_mode,
            "hand_number": room.hand_number,
            "dealer_seat": room.dealer_seat,
            "settings": room.settings.to_dict(),
            "pending_settings": room.pending_settings.to_dict() if room.pending_settings else None,
            "players": seated_list,
            "ledger": ledger_entries,
            "timer": room.timer_controller.current_state(),
            "hand": hand_proj,
            "dealer_log": room.dealer_log[-25:],
            "available_modes": list_game_modes(),
            "mode_categories": list_categories(),
            "mode_selection": room.pending_mode_selection,
            "kill_selection": room.pending_kill_selection,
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

    def _hand_contribs_and_folded(
        self, participants: list[Player], hand: HandState
    ) -> tuple[dict[str, int], set[str]]:
        contribs = {p.player_id: p.total_hand_bet for p in participants}
        folded = {p.player_id for p in participants if p.status == PlayerStatus.FOLDED}
        for pid, amt in hand.dead_contributions.items():
            if amt > 0:
                contribs[pid] = contribs.get(pid, 0) + amt
                folded.add(pid)
        return contribs, folded

    def _hand_pot_total(self, room: Room) -> int:
        if not room.hand_state:
            return 0
        participants = self._hand_participants(room)
        return sum(p.total_hand_bet for p in participants) + sum(
            room.hand_state.dead_contributions.values()
        )

    def _eligible_players_for_hand(self, room: Room) -> list[Player]:
        return [
            p
            for p in room.seated_players()
            if p.status == PlayerStatus.SEATED and p.stack > 0 and not p.wants_sit_out
        ]

    def _next_dealer_player(self, room: Room, eligible: list[Player]) -> Player:
        if room.dealer_seat < 0:
            return eligible[0]
        ordered = ordered_seats_from(eligible, room.dealer_seat, room.settings.max_players)
        return ordered[0]

    async def start_hand(self, room: Room, skip_announce: bool = False) -> tuple[bool, str]:
        if room.status in (
            RoomStatus.PLAYING,
            RoomStatus.PAUSED,
            RoomStatus.MODE_SELECT,
            RoomStatus.MODE_ANNOUNCE,
            RoomStatus.KILL_CARD_SELECT,
        ):
            return False, "A hand or mode selection is already in progress"

        room.timer_controller.cancel()
        self.room_manager.finalize_hand_and_promote_staged(room)
        room.pending_mode_selection = None
        room.pending_kill_selection = None
        room.selected_kill_rank = None

        eligible = self._eligible_players_for_hand(room)
        if len(eligible) < 2:
            room.status = RoomStatus.WAITING
            await self.broadcast_room_state(room)
            return False, "Need at least 2 funded seated players to start a hand"

        policy = room.settings.mode_selection_policy
        cat = room.settings.mode_category_filter
        pool = eligible_modes_for(cat, len(eligible))

        if policy == "random":
            chosen_cls = _sys_rand.choice(pool)
            room.game_mode = chosen_cls.name
            room.next_game_mode = None
            room.add_log(f"Randomly selected mode: {chosen_cls.label}.")
            return await self._maybe_announce_and_deal(room, skip_announce=skip_announce)

        if policy in ("dealer", "winner"):
            selector: Optional[Player] = None
            if policy == "winner" and room.last_winner_ids:
                selector = next(
                    (p for p in eligible if p.player_id in room.last_winner_ids),
                    None,
                )
            if selector is None:
                selector = self._next_dealer_player(room, eligible)

            all_valid = [cls.name for cls in eligible_modes_for("all", len(eligible))]
            room.pending_mode_selection = {
                "policy": policy,
                "selector_id": selector.player_id,
                "selector_name": selector.display_name,
                "options": all_valid,
                "votes": {},
                "voter_ids": [],
            }
            room.status = RoomStatus.MODE_SELECT
            duration_ms = room.settings.mode_select_seconds * 1000
            room.timer_controller.start_timer(
                TimerKind.MODE_SELECT,
                duration_ms,
                self._on_mode_select_timeout,
                room.room_id,
                target_player_id=selector.player_id,
            )
            await self.broadcast_event(
                room,
                "mode:select_start",
                {"policy": policy, "selector_id": selector.player_id, "timer_ms": duration_ms},
            )
            await self.broadcast_room_state(room)
            return True, ""

        if policy == "polling":
            sample_k = min(5, len(pool))
            sampled = _sys_rand.sample(pool, k=sample_k)
            room.pending_mode_selection = {
                "policy": "polling",
                "selector_id": None,
                "selector_name": None,
                "options": [cls.name for cls in sampled],
                "votes": {},
                "voter_ids": [p.player_id for p in eligible],
            }
            room.status = RoomStatus.MODE_SELECT
            duration_ms = room.settings.mode_select_seconds * 1000
            room.timer_controller.start_timer(
                TimerKind.MODE_SELECT,
                duration_ms,
                self._on_mode_select_timeout,
                room.room_id,
            )
            await self.broadcast_event(
                room,
                "mode:select_start",
                {"policy": "polling", "options": [cls.name for cls in sampled], "timer_ms": duration_ms},
            )
            await self.broadcast_room_state(room)
            return True, ""

        # Default: Host selection
        return await self._maybe_announce_and_deal(room, skip_announce=skip_announce)

    async def handle_mode_selection(
        self, room: Room, player_id: str, mode_name: str
    ) -> tuple[bool, str]:
        if room.status != RoomStatus.MODE_SELECT or not room.pending_mode_selection:
            return False, "Not currently selecting a game mode"
        sel = room.pending_mode_selection
        if sel.get("policy") not in ("dealer", "winner"):
            return False, "Current selection policy does not take a single picker"
        if sel.get("selector_id") != player_id:
            return False, "It is not your turn to choose the game mode"

        try:
            mode_obj = get_game_mode(mode_name)
        except ValueError as exc:
            return False, str(exc)

        eligible = self._eligible_players_for_hand(room)
        ok, err = mode_obj.validate_can_start(len(eligible))
        if not ok:
            return False, err

        room.timer_controller.cancel()
        room.game_mode = mode_obj.name
        room.next_game_mode = None
        room.pending_mode_selection = None
        room.add_log(f"{sel.get('selector_name', 'Picker')} selected {mode_obj.label}.")
        await self._maybe_announce_and_deal(room)
        return True, ""

    async def handle_poll_vote(
        self, room: Room, player_id: str, mode_name: str
    ) -> tuple[bool, str]:
        if room.status != RoomStatus.MODE_SELECT or not room.pending_mode_selection:
            return False, "No active game mode poll"
        sel = room.pending_mode_selection
        if sel.get("policy") != "polling":
            return False, "Room is not currently polling for mode"
        if player_id not in sel.get("voter_ids", []):
            return False, "Only eligible seated players can vote in the poll"
        clean_mode = mode_name.strip().lower()
        if clean_mode not in sel.get("options", []):
            return False, "Invalid mode option for this poll"

        sel["votes"][player_id] = clean_mode
        if len(sel["votes"]) >= len(sel["voter_ids"]):
            room.timer_controller.cancel()
            await self._conclude_mode_poll(room)
        else:
            await self.broadcast_room_state(room)
        return True, ""

    async def _conclude_mode_poll(self, room: Room) -> None:
        sel = room.pending_mode_selection
        if not sel:
            return
        options: list[str] = list(sel.get("options", []))
        votes: dict[str, str] = dict(sel.get("votes", {}))
        counts = {opt: sum(1 for v in votes.values() if v == opt) for opt in options}
        total_votes = sum(counts.values())
        if total_votes > 0:
            weights = [counts[opt] for opt in options]
            chosen = _sys_rand.choices(options, weights=weights, k=1)[0]
        else:
            chosen = _sys_rand.choice(options)

        mode_obj = get_game_mode(chosen)
        room.game_mode = mode_obj.name
        room.next_game_mode = None
        room.pending_mode_selection = None
        room.add_log(
            f"Poll selected {mode_obj.label} ({counts[chosen]}/{max(1, total_votes)} votes)."
        )
        await self._maybe_announce_and_deal(room)

    async def _on_mode_select_timeout(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.MODE_SELECT or not room.pending_mode_selection:
            return
        sel = room.pending_mode_selection
        if sel.get("policy") == "polling":
            await self._conclude_mode_poll(room)
            return

        eligible = self._eligible_players_for_hand(room)
        pool = eligible_modes_for(room.settings.mode_category_filter, len(eligible))
        chosen = _sys_rand.choice(pool)
        room.game_mode = chosen.name
        room.next_game_mode = None
        room.pending_mode_selection = None
        room.add_log(f"Mode selection timed out -> {chosen.label} selected.")
        await self._maybe_announce_and_deal(room)

    async def _maybe_announce_and_deal(
        self, room: Room, skip_announce: bool = False
    ) -> tuple[bool, str]:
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

        if room.pending_settings is not None:
            room.settings = room.pending_settings
            room.pending_settings = None

        special_sig = room.settings.special_settings_signature()
        needs_announce = (
            room.game_mode != room.last_announced_mode
            or special_sig != room.last_announced_special_sig
        )
        if not skip_announce and self.announce_delay_ms > 0 and needs_announce:
            room.status = RoomStatus.MODE_ANNOUNCE
            room.pending_mode_selection = {
                "announced_mode": mode.name,
                "label": mode.label,
                "category": mode.category,
                "tag": mode.tag,
            }
            duration_ms = self.announce_delay_ms
            room.timer_controller.start_timer(
                TimerKind.MODE_ANNOUNCE,
                duration_ms,
                self._on_announce_complete,
                room.room_id,
            )
            await self.broadcast_event(
                room,
                "hand:mode_announced",
                {"mode": mode.name, "label": mode.label, "duration_ms": duration_ms},
            )
            await self.broadcast_room_state(room)
            return True, ""

        return await self._maybe_prompt_kill_card(room)

    async def _on_announce_complete(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.MODE_ANNOUNCE:
            return
        await self._maybe_prompt_kill_card(room)

    async def _maybe_prompt_kill_card(self, room: Room) -> tuple[bool, str]:
        room.timer_controller.cancel()
        room.pending_mode_selection = None
        eligible = self._eligible_players_for_hand(room)
        if len(eligible) < 2:
            room.status = RoomStatus.WAITING
            await self.broadcast_room_state(room)
            return False, "Need at least 2 funded seated players to start a hand"

        mode: GameMode = get_game_mode(room.game_mode)
        if mode.name == "kill_card" and room.selected_kill_rank is None:
            dealer = self._next_dealer_player(room, eligible)
            room.dealer_seat = dealer.seat_index or 0
            room.status = RoomStatus.KILL_CARD_SELECT
            room.pending_kill_selection = {
                "dealer_id": dealer.player_id,
                "dealer_name": dealer.display_name,
                "ranks": list(range(2, 15)),
            }
            duration_ms = room.settings.mode_select_seconds * 1000
            room.timer_controller.start_timer(
                TimerKind.KILL_CARD_SELECT,
                duration_ms,
                self._on_kill_card_timeout,
                room.room_id,
                target_player_id=dealer.player_id,
            )
            await self.broadcast_event(
                room,
                "hand:kill_card_select",
                {"dealer_id": dealer.player_id, "dealer_name": dealer.display_name, "timer_ms": duration_ms},
            )
            await self.broadcast_room_state(room)
            return True, ""

        return await self._deal_hand_after_announce(room)

    async def handle_kill_card_selection(
        self, room: Room, player_id: str, rank: Any
    ) -> tuple[bool, str]:
        if room.status != RoomStatus.KILL_CARD_SELECT or not room.pending_kill_selection:
            return False, "Not currently selecting a Kill Card"
        if room.pending_kill_selection.get("dealer_id") != player_id:
            return False, "Only the Dealer can choose the Kill Card"
        try:
            clean_rank = int(rank)
        except (TypeError, ValueError):
            return False, "Invalid card rank"
        if clean_rank < 2 or clean_rank > 14:
            return False, "Kill Card rank must be between 2 and Ace"

        room.timer_controller.cancel()
        room.selected_kill_rank = clean_rank
        dealer_name = room.pending_kill_selection.get("dealer_name", "Dealer")
        room.pending_kill_selection = None
        room.add_log(f"Dealer {dealer_name} picked {_rank_label(clean_rank)} as the Kill Card!")
        return await self._deal_hand_after_announce(room)

    async def _on_kill_card_timeout(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.KILL_CARD_SELECT or not room.pending_kill_selection:
            return
        clean_rank = _sys_rand.randint(2, 14)
        room.selected_kill_rank = clean_rank
        room.pending_kill_selection = None
        room.add_log(f"Kill Card timed out -> {_rank_label(clean_rank)} selected.")
        await self._deal_hand_after_announce(room)

    async def _deal_hand_after_announce(self, room: Room) -> tuple[bool, str]:
        room.timer_controller.cancel()
        room.pending_mode_selection = None
        room.pending_kill_selection = None

        eligible = self._eligible_players_for_hand(room)
        if len(eligible) < 2:
            room.selected_kill_rank = None
            room.status = RoomStatus.WAITING
            await self.broadcast_room_state(room)
            return False, "Need at least 2 funded seated players to start a hand"

        mode: GameMode = get_game_mode(room.game_mode)
        can_start, start_err = mode.validate_can_start(len(eligible))
        if not can_start:
            room.selected_kill_rank = None
            room.status = RoomStatus.WAITING
            await self.broadcast_room_state(room)
            return False, start_err

        if room.pending_settings is not None:
            room.settings = room.pending_settings
            room.pending_settings = None

        room.hand_number += 1
        room.last_announced_mode = mode.name
        room.last_announced_special_sig = room.settings.special_settings_signature()
        for p in room.seated_players():
            p.reset_for_new_hand()

        # Preserve dealer button if Kill Card pre-selection already assigned this hand's dealer
        if room.selected_kill_rank is None:
            room.dealer_seat = self._next_dealer_player(room, eligible).seat_index or 0
        kill_rank = room.selected_kill_rank
        room.selected_kill_rank = None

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
            kill_rank=kill_rank,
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

        # Sit-Out Anti-Blind-Dodging: first blind arriving at a SITTING_OUT seat pays BB once as dead money
        new_bb_seat = bb_player.seat_index
        if room.last_bb_seat is not None and new_bb_seat is not None:
            max_s = room.settings.max_players
            span = (new_bb_seat - room.last_bb_seat) % max_s
            for p in room.seated_players():
                if (
                    p.seat_index is not None
                    and p.wants_sit_out
                    and p.status == PlayerStatus.SITTING_OUT
                    and p.stack > 0
                    and not p.paid_first_sitout_blind
                ):
                    dist = (p.seat_index - room.last_bb_seat) % max_s
                    if 0 < dist <= span:
                        dead_amt = min(p.stack, room.settings.big_blind)
                        p.stack -= dead_amt
                        p.paid_first_sitout_blind = True
                        hand.dead_contributions[p.player_id] = dead_amt
                        room.add_log(
                            f"{p.display_name} paid first missed BB (${dead_amt:,}) while sitting out."
                        )
        room.last_bb_seat = new_bb_seat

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

    def _refund_uncalled_excess(self, room: Room) -> None:
        """Immediately return any uncalled bet excess to a single over-contributing player."""
        hand = room.hand_state
        if not hand:
            return
        participants = self._hand_participants(room)
        if len(participants) < 2:
            return
        contrib_pairs: list[tuple[int, Optional[Player]]] = [
            (p.total_hand_bet, p) for p in participants if p.total_hand_bet > 0
        ]
        for amt in hand.dead_contributions.values():
            if amt > 0:
                contrib_pairs.append((amt, None))
        if len(contrib_pairs) < 2:
            return
        contrib_pairs.sort(key=lambda item: item[0], reverse=True)
        top_amt, top_player = contrib_pairs[0]
        second_amt = contrib_pairs[1][0]
        if (
            top_player is not None
            and top_player.status != PlayerStatus.FOLDED
            and top_amt > second_amt
        ):
            refund = top_amt - second_amt
            top_player.stack += refund
            top_player.total_hand_bet -= refund
            top_player.current_bet = max(0, top_player.current_bet - refund)
            if top_player.status == PlayerStatus.ALL_IN and top_player.stack > 0:
                top_player.status = PlayerStatus.SEATED
            room.add_log(
                f"Returned ${refund:,} uncalled bet to {top_player.display_name}."
            )

    async def _on_betting_round_complete(self, room: Room) -> None:
        hand = room.hand_state
        if not hand:
            return
        self._refund_uncalled_excess(room)
        mode = get_game_mode(hand.mode_name)
        current_round = hand.phase

        # Check intermediate phase after this round (Pineapple discard after flop, PokerPatti partition after river)
        inter = mode.get_intermediate_phase(current_round)
        if inter is not None:
            await self._start_intermediate_phase(room, mode, inter)
            return

        await self._advance_to_next_street_or_showdown(room, mode)

    async def _start_intermediate_phase(self, room: Room, mode: GameMode, phase_name: str) -> None:
        if phase_name == "blackjack_hit":
            await self._start_blackjack_hit_phase(room, mode)
            return
        if phase_name == "roulette_suit":
            await self._start_roulette_suit_phase(room, mode)
            return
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

    async def _start_blackjack_hit_phase(self, room: Room, mode: GameMode) -> None:
        hand = room.hand_state
        assert hand is not None
        hand.betting = None
        participants = self._hand_participants(room)
        active = [p for p in participants if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)]
        ordered = ordered_seats_from(active, room.dealer_seat, room.settings.max_players)
        if not ordered:
            await self._advance_to_next_street_or_showdown(room, mode)
            return

        hand.phase = "blackjack_hit"
        hand.blackjack_queue = [p.player_id for p in ordered]
        await self._advance_blackjack_turn(room, mode)

    async def _advance_blackjack_turn(self, room: Room, mode: GameMode) -> None:
        hand = room.hand_state
        assert hand is not None
        while hand.blackjack_queue:
            next_id = hand.blackjack_queue[0]
            player = room.players.get(next_id)
            if player and player.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
                hand.blackjack_active_id = next_id
                duration_ms = mode.get_intermediate_timer_seconds(room.settings) * 1000
                room.timer_controller.start_timer(
                    TimerKind.BLACKJACK,
                    duration_ms,
                    self._on_blackjack_timeout,
                    room.room_id,
                    next_id,
                    target_player_id=next_id,
                )
                await self.broadcast_event(
                    room,
                    "hand:phase",
                    {"phase": "blackjack_hit", "timer_ms": duration_ms, "player_id": next_id},
                )
                await self.broadcast_room_state(room)
                return
            hand.blackjack_queue.pop(0)

        hand.blackjack_active_id = None
        room.timer_controller.cancel()
        await self._advance_to_next_street_or_showdown(room, mode)

    async def _start_roulette_suit_phase(self, room: Room, mode: GameMode) -> None:
        hand = room.hand_state
        assert hand is not None
        hand.betting = None
        participants = self._hand_participants(room)
        active = [p for p in participants if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)]
        for p in active:
            p.has_acted_intermediate = False
            p.chosen_suit = None
        hand.roulette_suits = {}
        hand.roulette_votes_revealed = False
        hand.roulette_pending_flop = []
        hand.roulette_revealed_count = 0
        hand.roulette_results = None
        hand.phase = "roulette_suit"

        duration_ms = mode.get_intermediate_timer_seconds(room.settings) * 1000
        room.timer_controller.start_timer(
            TimerKind.ROULETTE_SUIT,
            duration_ms,
            self._on_roulette_suit_timeout,
            room.room_id,
        )
        await self.broadcast_event(
            room,
            "hand:phase",
            {"phase": "roulette_suit", "timer_ms": duration_ms},
        )
        await self.broadcast_room_state(room)

    async def handle_roulette_suit(
        self, room: Room, player_id: str, suit: str
    ) -> tuple[bool, str]:
        if room.status != RoomStatus.PLAYING or not room.hand_state:
            return False, "No active hand"
        hand = room.hand_state
        if hand.phase != "roulette_suit":
            return False, "Not in Roulette Suit selection phase"
        if player_id not in hand.participant_ids:
            return False, "Not in this hand"
        player = room.players.get(player_id)
        if not player or player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False, "Cannot pick a suit right now"
        if player.has_acted_intermediate:
            return False, "You already locked in a suit"

        clean_suit = suit.strip().lower()
        if clean_suit not in _SUIT_SYMBOLS:
            return False, "Invalid suit choice"

        hand.roulette_suits[player_id] = clean_suit
        player.chosen_suit = clean_suit
        player.has_acted_intermediate = True

        participants = self._hand_participants(room)
        waiting = [
            p
            for p in participants
            if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN) and not p.has_acted_intermediate
        ]
        if not waiting:
            room.timer_controller.cancel()
            await self._begin_roulette_flop_reveal(room, get_game_mode(hand.mode_name))
        else:
            await self.broadcast_room_state(room)
        return True, ""

    async def _on_roulette_suit_timeout(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.PLAYING or not room.hand_state:
            return
        hand = room.hand_state
        if hand.phase != "roulette_suit":
            return
        for p in self._hand_participants(room):
            if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN) and not p.has_acted_intermediate:
                pick = _sys_rand.choice(["s", "h", "d", "c"])
                hand.roulette_suits[p.player_id] = pick
                p.chosen_suit = pick
                p.has_acted_intermediate = True
                room.add_log(f"{p.display_name} timed out -> Auto-picked {_SUIT_SYMBOLS[pick]}.")
        await self._begin_roulette_flop_reveal(room, get_game_mode(hand.mode_name))

    async def _begin_roulette_flop_reveal(self, room: Room, mode: GameMode) -> None:
        hand = room.hand_state
        assert hand is not None
        flop_cards = mode.deal_community(hand.deck, "flop")
        hand.roulette_pending_flop = flop_cards
        hand.roulette_revealed_count = 0
        hand.roulette_votes_revealed = True
        hand.phase = "roulette_reveal"

        summary = ", ".join(
            f"{room.players[pid].display_name}: {_SUIT_SYMBOLS.get(s, s)}"
            for pid, s in hand.roulette_suits.items()
            if pid in room.players
        )
        if summary:
            room.add_log(f"Roulette suits locked: {summary}.")

        await self.broadcast_event(
            room,
            "hand:roulette_votes",
            {"votes": dict(hand.roulette_suits), "step_ms": self.roulette_step_ms},
        )

        if self.roulette_step_ms <= 0:
            hand.community_cards.extend(flop_cards)
            hand.community_boards = [list(hand.community_cards)]
            hand.roulette_revealed_count = len(flop_cards)
            await self._resolve_roulette_flop(room, mode)
            return

        room.timer_controller.start_timer(
            TimerKind.ROULETTE_REVEAL,
            self.roulette_step_ms,
            self._on_roulette_reveal_step,
            room.room_id,
        )
        await self.broadcast_room_state(room)

    async def _on_roulette_reveal_step(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.PLAYING or not room.hand_state:
            return
        hand = room.hand_state
        if hand.phase != "roulette_reveal":
            return

        if hand.roulette_revealed_count < len(hand.roulette_pending_flop):
            card = hand.roulette_pending_flop[hand.roulette_revealed_count]
            hand.community_cards.append(card)
            hand.community_boards = [list(hand.community_cards)]
            hand.roulette_revealed_count += 1
            room.add_log(f"Flop card {hand.roulette_revealed_count}/3: {card.label}.")
            room.timer_controller.start_timer(
                TimerKind.ROULETTE_REVEAL,
                self.roulette_step_ms,
                self._on_roulette_reveal_step,
                room.room_id,
            )
            await self.broadcast_event(
                room,
                "hand:roulette_card",
                {
                    "card": card.to_dict(),
                    "card_index": hand.roulette_revealed_count - 1,
                    "step_ms": self.roulette_step_ms,
                },
            )
            await self.broadcast_room_state(room)
            return

        await self._resolve_roulette_flop(room, get_game_mode(hand.mode_name))

    async def _conclude_roulette_special_pot(
        self,
        room: Room,
        winners: list[Player],
        pot_name: str,
        winning_desc: str,
        reveal_winners: bool = True,
    ) -> None:
        hand = room.hand_state
        assert hand is not None
        room.timer_controller.cancel()
        hand.betting = None
        hand.phase = "showdown"

        participants = self._hand_participants(room)
        total_pot = sum(p.total_hand_bet for p in participants) + sum(hand.dead_contributions.values())
        payouts = _split_even_with_odd_chips(
            total_pot, winners, room.dealer_seat, room.settings.max_players
        )
        for pid, amt in payouts.items():
            if pid in room.players:
                room.players[pid].stack += amt

        revealed_hands: dict[str, Any] = {}
        if reveal_winners:
            for w in winners:
                revealed_hands[w.player_id] = {
                    "cards": [c.to_dict() for c in w.hole_cards],
                    "holdem_desc": winning_desc,
                }

        winner_ids = [w.player_id for w in winners]
        room.last_winner_ids = winner_ids
        result = {
            "mode": hand.mode_name,
            "pot_results": [
                {
                    "pot_index": 0,
                    "name": pot_name,
                    "amount": total_pot,
                    "winners": winner_ids,
                    "payouts": payouts,
                    "winning_desc": winning_desc,
                }
            ],
            "total_payouts": payouts,
            "winners": winner_ids,
            "revealed_hands": revealed_hands,
        }
        hand.showdown_result = result
        await self._apply_72o_bounties(room, hand, winner_ids, reveal_on_win=True)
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
        await self._maybe_schedule_auto_deal(room)
        await self.broadcast_room_state(room)

    async def _resolve_roulette_flop(self, room: Room, mode: GameMode) -> None:
        hand = room.hand_state
        assert hand is not None
        room.timer_controller.cancel()

        flop_cards = list(hand.community_cards[:3])
        suit_players = [room.players[pid] for pid in hand.roulette_suits if pid in room.players]
        bb = room.settings.big_blind
        matches_by_pid = {
            p.player_id: sum(
                1 for c in flop_cards
                if c.suit == hand.roulette_suits[p.player_id] or c.is_wild_ace
            )
            for p in suit_players
        }

        summary: dict[str, dict[str, Any]] = {}
        for p in suit_players:
            pid = p.player_id
            m = matches_by_pid[pid]
            suit_picked = hand.roulette_suits[pid]
            if m == 0:
                pen = min(p.stack, bb)
                p.stack -= pen
                p.total_hand_bet += pen
                summary[pid] = {
                    "suit": suit_picked,
                    "matches": 0,
                    "outcome": "fold_penalty",
                    "pot_paid": pen,
                    "bounty_delta": 0,
                }
            else:
                summary[pid] = {
                    "suit": suit_picked,
                    "matches": m,
                    "outcome": "safe" if m == 1 else ("bounty_win" if m == 2 else "flush_win"),
                    "pot_paid": 0,
                    "bounty_delta": 0,
                }

        flush_winners = [p for p in suit_players if matches_by_pid[p.player_id] == 3]
        if flush_winners:
            hand.roulette_results = summary
            suit_sym = _SUIT_SYMBOLS.get(hand.roulette_suits[flush_winners[0].player_id], "")
            names = ", ".join(w.display_name for w in flush_winners)
            room.add_log(f"Roulette Flop 3-Suit Flush ({suit_sym})! {names} won the pot!")
            await self.broadcast_event(
                room,
                "hand:roulette_resolved",
                {"results": summary, "flop": [c.to_dict() for c in flop_cards]},
            )
            await self._conclude_roulette_special_pot(
                room,
                flush_winners,
                f"3-Suit Flush ({suit_sym})",
                f"Roulette Flop 3-Suit {suit_sym}",
                reveal_winners=True,
            )
            return

        # 0 matches -> autofold; 1 match -> safe (free); 2 matches -> 1BB bounty from other suit pickers
        for p in suit_players:
            if matches_by_pid[p.player_id] == 0:
                p.status = PlayerStatus.FOLDED
                room.add_log(
                    f"{p.display_name} missed ({_SUIT_SYMBOLS[hand.roulette_suits[p.player_id]]}) -> Paid ${summary[p.player_id]['pot_paid']:,} and folded."
                )

        two_winners = [p for p in suit_players if matches_by_pid[p.player_id] == 2]
        if two_winners:
            two_ids = {w.player_id for w in two_winners}
            payers = [p for p in suit_players if p.player_id not in two_ids]
            bounty_pool = 0
            for payer in payers:
                paid = min(payer.stack, bb)
                payer.stack -= paid
                bounty_pool += paid
                summary[payer.player_id]["bounty_delta"] -= paid
            shares = _split_even_with_odd_chips(
                bounty_pool, two_winners, room.dealer_seat, room.settings.max_players
            )
            for w in two_winners:
                share = shares.get(w.player_id, 0)
                w.stack += share
                summary[w.player_id]["bounty_delta"] += share
                room.add_log(
                    f"{w.display_name} hit 2x {_SUIT_SYMBOLS[hand.roulette_suits[w.player_id]]} on Flop! Collected ${share:,} bounty."
                )

        hand.roulette_results = summary
        await self.broadcast_event(
            room,
            "hand:roulette_resolved",
            {"results": summary, "flop": [c.to_dict() for c in flop_cards]},
        )

        participants = self._hand_participants(room)
        non_folded = [
            p for p in participants if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)
        ]
        if len(non_folded) == 1:
            await self._resolve_uncontested_win(room, non_folded[0])
            return
        if len(non_folded) == 0:
            room.add_log("All players missed Roulette Flop -> Splitting pot among suit pickers.")
            await self._conclude_roulette_special_pot(
                room,
                suit_players,
                "All Missed Split Pot",
                "Everyone missed Roulette Flop",
                reveal_winners=False,
            )
            return

        # Advance straight to Flop betting (flop cards already dealt onto community_cards)
        for p in participants:
            p.current_bet = 0
            p.acted_at_raise_seq = -1
        hand.round_index = 1
        hand.phase = "flop"
        hand.betting = BettingState(
            round_name="flop",
            big_blind=room.settings.big_blind,
            current_bet=0,
            last_full_raise_delta=room.settings.big_blind,
            last_full_raise_seq=0,
        )
        await self.broadcast_event(
            room,
            "hand:street",
            {
                "street": "flop",
                "new_cards": [c.to_dict() for c in flop_cards],
                "pot_total": self._hand_pot_total(room),
            },
        )
        await self._advance_betting_or_street(room)

    def _collect_blackjack_21_bounty(self, room: Room, winner: Player) -> int:
        """Every hand participant (even folded or busted) pays BB directly to a player scoring 21."""
        hand = room.hand_state
        if not hand:
            return 0
        bb = room.settings.big_blind
        total_bounty = 0
        for pid in hand.participant_ids:
            if pid == winner.player_id:
                continue
            other = room.players.get(pid)
            if not other or other.stack <= 0:
                continue
            paid = min(other.stack, bb)
            other.stack -= paid
            total_bounty += paid
        winner.stack += total_bounty
        return total_bounty

    async def handle_blackjack_action(
        self, room: Room, player_id: str, action: str
    ) -> tuple[bool, str]:
        if room.status == RoomStatus.PAUSED:
            return False, "Table is currently paused by the host"
        if room.status != RoomStatus.PLAYING:
            return False, "Hand is not currently accepting Blackjack actions"
        hand = room.hand_state
        if not hand or hand.phase != "blackjack_hit":
            return False, "Not currently in Blackjack Hit phase"
        if hand.blackjack_active_id != player_id:
            return False, "It is not your Blackjack Hit turn"

        player = room.players.get(player_id)
        if not player or player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False, "You are not active in this phase"

        act = action.strip().lower()
        if act not in ("hit", "stand"):
            return False, "Blackjack action must be 'hit' or 'stand'"

        room.timer_controller.cancel()
        mode = get_game_mode(hand.mode_name)

        if act == "stand":
            _, total, _ = evaluate_blackjack_hand(player.hole_cards)
            if total == 21:
                bounty = self._collect_blackjack_21_bounty(room, player)
                room.add_log(
                    f"{player.display_name} stood on Natural 21! Collected ${bounty:,} BB bounty."
                )
                await self.broadcast_event(
                    room,
                    "hand:blackjack_21",
                    {
                        "player_id": player.player_id,
                        "display_name": player.display_name,
                        "bounty_total": bounty,
                        "natural": True,
                    },
                )
            else:
                room.add_log(f"{player.display_name} stood ({len(player.hole_cards)} cards).")
                await self.broadcast_event(
                    room,
                    "hand:blackjack_status",
                    {"player_id": player.player_id, "action": "stand"},
                )
            if hand.blackjack_queue and hand.blackjack_queue[0] == player_id:
                hand.blackjack_queue.pop(0)
            await self._advance_blackjack_turn(room, mode)
            return True, ""

        # act == "hit"
        if hand.deck.remaining_count == 0:
            return False, "No cards remaining in deck to hit"

        new_card = hand.deck.draw(1)[0]
        player.hole_cards.append(new_card)
        _, total, _ = evaluate_blackjack_hand(player.hole_cards)

        seq = self._next_seq(room)
        await self.emit_to_player(
            player.player_id,
            "hand:blackjack_hit",
            {
                "player_id": player.player_id,
                "card": new_card.to_dict(),
                "your_cards": [c.to_dict() for c in player.hole_cards],
                "total": total,
            },
            seq,
        )

        if total > 21:
            player.status = PlayerStatus.FOLDED
            room.add_log(
                f"{player.display_name} hit and busted ({total}) -> Folded."
            )
            await self.broadcast_event(
                room,
                "hand:blackjack_busted",
                {
                    "player_id": player.player_id,
                    "display_name": player.display_name,
                    "total": total,
                },
            )
            if hand.blackjack_queue and hand.blackjack_queue[0] == player_id:
                hand.blackjack_queue.pop(0)
            non_folded = [
                p
                for p in self._hand_participants(room)
                if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)
            ]
            if len(non_folded) == 1:
                hand.blackjack_queue = []
                hand.blackjack_active_id = None
                await self._resolve_uncontested_win(room, non_folded[0])
                return True, ""
            await self._advance_blackjack_turn(room, mode)
            return True, ""

        if total == 21:
            bounty = self._collect_blackjack_21_bounty(room, player)
            room.add_log(
                f"{player.display_name} hit 21! Collected ${bounty:,} BB bounty and turn ends."
            )
            await self.broadcast_event(
                room,
                "hand:blackjack_21",
                {
                    "player_id": player.player_id,
                    "display_name": player.display_name,
                    "bounty_total": bounty,
                    "natural": False,
                },
            )
            if hand.blackjack_queue and hand.blackjack_queue[0] == player_id:
                hand.blackjack_queue.pop(0)
            await self._advance_blackjack_turn(room, mode)
            return True, ""

        room.add_log(f"{player.display_name} hit ({len(player.hole_cards)} cards).")
        await self.broadcast_event(
            room,
            "hand:blackjack_status",
            {"player_id": player.player_id, "action": "hit"},
        )
        await self._advance_blackjack_turn(room, mode)
        return True, ""

    async def _on_blackjack_timeout(self, room_id: str, player_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.PLAYING or not room.hand_state:
            return
        hand = room.hand_state
        if hand.phase != "blackjack_hit" or hand.blackjack_active_id != player_id:
            return
        await self.handle_blackjack_action(room, player_id, "stand")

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
        if mode.board_count > 1:
            if not hand.community_boards:
                hand.community_boards = [[] for _ in range(mode.board_count)]
            boards_delta = [mode.deal_community(hand.deck, next_round) for _ in range(mode.board_count)]
            for bi, cards_b in enumerate(boards_delta):
                hand.community_boards[bi].extend(cards_b)
            hand.community_cards = list(hand.community_boards[0])
            new_cards = boards_delta[0] if boards_delta else []
        else:
            boards_delta = []
            new_cards = mode.deal_community(hand.deck, next_round)
            hand.community_cards.extend(new_cards)
            hand.community_boards = [list(hand.community_cards)] if hand.community_cards else []

        hand.betting = BettingState(
            round_name=next_round,
            big_blind=room.settings.big_blind,
            current_bet=0,
            last_full_raise_delta=room.settings.big_blind,
            last_full_raise_seq=0,
        )

        pot_total = self._hand_pot_total(room)
        if boards_delta and any(boards_delta):
            summary = " | ".join(
                f"B{i + 1}: {' '.join(c.label for c in b)}" for i, b in enumerate(boards_delta)
            )
            room.add_log(f"{next_round.capitalize()}: {summary}.")
            await self.broadcast_event(
                room,
                "hand:deal_community",
                {
                    "round": next_round,
                    "cards": [c.to_dict() for c in new_cards],
                    "boards": [[c.to_dict() for c in b] for b in boards_delta],
                    "pot": pot_total,
                },
            )
        elif new_cards:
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
        self._refund_uncalled_excess(room)

        participants = self._hand_participants(room)
        contribs, folded = self._hand_contribs_and_folded(participants, hand)

        multi_eval = getattr(mode, "evaluate_multi_board_showdown", None)
        if mode.board_count > 1 and multi_eval is not None:
            result = multi_eval(
                participants,
                hand.community_boards,
                contribs,
                folded,
                room.dealer_seat,
                room.settings.max_players,
            )
        else:
            result = mode.evaluate_showdown(
                participants,
                hand.community_cards,
                contribs,
                folded,
                room.dealer_seat,
                room.settings.max_players,
            )
        hand.showdown_result = result
        stages = result.get("reveal_stages") or []

        if self.reveal_delay_ms > 0 and len(stages) > 1:
            hand.phase = "reveal"
            hand.reveal_stage_index = 0
            await self._start_reveal_stage(room, stages[0])
            return

        await self._conclude_showdown(room)

    async def _start_reveal_stage(self, room: Room, stage: dict[str, Any]) -> None:
        duration_ms = self.reveal_delay_ms
        winners = [
            room.players[pid].display_name
            for pid in stage.get("winners", [])
            if pid in room.players
        ]
        room.add_log(
            f"{stage.get('title', 'Pot')}: {', '.join(winners)} ({stage.get('winning_desc', '')})."
        )
        room.timer_controller.start_timer(
            TimerKind.REVEAL,
            duration_ms,
            self._on_reveal_stage_timeout,
            room.room_id,
        )
        await self.broadcast_event(
            room,
            "hand:reveal_stage",
            {
                "stage_index": stage.get("stage_index", 0),
                "title": stage.get("title"),
                "timer_ms": duration_ms,
            },
        )
        await self.broadcast_room_state(room)

    async def _on_reveal_stage_timeout(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if not room or room.status != RoomStatus.PLAYING or not room.hand_state:
            return
        hand = room.hand_state
        if hand.phase != "reveal" or not hand.showdown_result:
            return
        stages = hand.showdown_result.get("reveal_stages") or []
        hand.reveal_stage_index += 1
        if hand.reveal_stage_index < len(stages):
            await self._start_reveal_stage(room, stages[hand.reveal_stage_index])
            return
        await self._conclude_showdown(room)

    async def _collect_bounty_for_winner(
        self,
        room: Room,
        hand: HandState,
        winner: Player,
        per_player_amount: int,
        reveal_on_win: bool,
        reveal_label: str,
    ) -> int:
        participants = self._hand_participants(room)
        total_bounty = 0
        for other in participants:
            if other.player_id == winner.player_id:
                continue
            paid = min(other.stack, per_player_amount)
            other.stack -= paid
            total_bounty += paid
        winner.stack += total_bounty

        if reveal_on_win and hand.showdown_result is not None:
            revealed = hand.showdown_result.setdefault("revealed_hands", {})
            if winner.player_id not in revealed:
                revealed[winner.player_id] = {
                    "cards": [c.to_dict() for c in winner.hole_cards],
                    "holdem_desc": reveal_label,
                }
        return total_bounty

    async def _apply_kill_card_bounties(
        self,
        room: Room,
        hand: HandState,
        winner_ids: list[str],
        reveal_on_win: bool = False,
    ) -> None:
        """Pay 1 BB per hand participant to any pot winner holding `hand.kill_rank`."""
        if hand.kill_rank is None:
            return
        bb = room.settings.big_blind
        r_label = _rank_label(hand.kill_rank)

        for pid in winner_ids:
            winner = room.players.get(pid)
            if not winner or not any(c.rank == hand.kill_rank for c in winner.hole_cards):
                continue

            total_bounty = await self._collect_bounty_for_winner(
                room, hand, winner, bb, reveal_on_win, f"Kill Card {r_label}!"
            )
            room.add_log(
                f"Kill Card Bounty! {winner.display_name} held {r_label} and collected ${total_bounty:,} (${bb}/player)."
            )
            await self.broadcast_event(
                room,
                "hand:kill_card_bounty",
                {
                    "player_id": pid,
                    "display_name": winner.display_name,
                    "rank": hand.kill_rank,
                    "rank_label": r_label,
                    "bounty_total": total_bounty,
                },
            )

    async def _apply_72o_bounties(
        self,
        room: Room,
        hand: HandState,
        winner_ids: list[str],
        reveal_on_win: bool = False,
    ) -> None:
        """Pay configured BB bounty per participant to winners holding strictly 7 and 2 offsuit."""
        if not room.settings.bounty_72o_enabled or room.settings.bounty_72o_bb <= 0:
            return
        per_player_amt = room.settings.bounty_72o_bb * room.settings.big_blind

        for pid in winner_ids:
            winner = room.players.get(pid)
            if not winner or len(winner.hole_cards) != 2:
                continue
            c0, c1 = winner.hole_cards[0], winner.hole_cards[1]
            if c0.is_joker or c1.is_joker or c0.is_wild_ace or c1.is_wild_ace:
                continue
            if sorted((c0.rank, c1.rank)) != [2, 7] or c0.suit == c1.suit:
                continue

            total_bounty = await self._collect_bounty_for_winner(
                room, hand, winner, per_player_amt, reveal_on_win, "7-2 Offsuit Bounty!"
            )
            room.add_log(
                f"72o Bounty! {winner.display_name} won with 7-2o and collected ${total_bounty:,} ({room.settings.bounty_72o_bb} BB/player)."
            )
            await self.broadcast_event(
                room,
                "hand:bounty_72o",
                {
                    "player_id": pid,
                    "display_name": winner.display_name,
                    "bounty_bb": room.settings.bounty_72o_bb,
                    "bounty_total": total_bounty,
                },
            )

    async def _conclude_showdown(self, room: Room) -> None:
        hand = room.hand_state
        assert hand is not None and hand.showdown_result is not None
        room.timer_controller.cancel()
        hand.phase = "showdown"
        result = hand.showdown_result
        room.last_winner_ids = list(result.get("winners", []))

        for pid, payout in result["total_payouts"].items():
            if pid in room.players:
                room.players[pid].stack += payout
                room.add_log(f"{room.players[pid].display_name} won ${payout:,} at showdown.")

        winners_list = list(result.get("winners", []))
        await self._apply_kill_card_bounties(room, hand, winners_list, reveal_on_win=False)
        await self._apply_72o_bounties(room, hand, winners_list, reveal_on_win=False)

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
        await self._maybe_schedule_auto_deal(room)
        await self.broadcast_room_state(room)

    async def _resolve_uncontested_win(self, room: Room, winner: Player) -> None:
        hand = room.hand_state
        assert hand is not None
        room.timer_controller.cancel()
        hand.betting = None
        hand.phase = "showdown"

        participants = self._hand_participants(room)
        total_pot = sum(p.total_hand_bet for p in participants) + sum(hand.dead_contributions.values())
        winner.stack += total_pot
        room.last_winner_ids = [winner.player_id]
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
        await self._apply_kill_card_bounties(
            room, hand, [winner.player_id], reveal_on_win=True
        )
        await self._apply_72o_bounties(
            room, hand, [winner.player_id], reveal_on_win=True
        )
        await self.broadcast_event(room, "hand:showdown", result)

        # Save remaining board count before finalize resets hand_state? Keep hand_state for rabbit display!
        mode = get_game_mode(hand.mode_name)
        per_board_needed = max(0, mode.community_card_count - len(hand.community_cards))
        remaining_needed = per_board_needed * max(1, mode.board_count)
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
            await self._maybe_schedule_auto_deal(room)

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
            mode = get_game_mode(hand.mode_name)
            if mode.board_count > 1 and len(rv.remaining_cards) >= mode.board_count:
                per_b = len(rv.remaining_cards) // mode.board_count
                hand.rabbit_revealed_boards = [
                    list(rv.remaining_cards[bi * per_b : (bi + 1) * per_b])
                    for bi in range(mode.board_count)
                ]
                hand.rabbit_revealed_cards = list(hand.rabbit_revealed_boards[0])
            else:
                hand.rabbit_revealed_cards = list(rv.remaining_cards)
            room.add_log(
                f"Rabbit Hunt passed: {' '.join(c.label for c in rv.remaining_cards)}"
            )
        else:
            room.add_log("Rabbit Hunt declined.")

        self.room_manager.finalize_hand_and_promote_staged(room)
        room.status = RoomStatus.BETWEEN_HANDS
        await self.broadcast_event(
            room,
            "vote:rabbit_result",
            {"passed": passed, "revealed_cards": revealed},
        )
        await self._maybe_schedule_auto_deal(room)
        await self.broadcast_room_state(room)

    async def _maybe_schedule_auto_deal(self, room: Room) -> None:
        if not room.auto_deal_enabled or room.status not in (
            RoomStatus.WAITING,
            RoomStatus.BETWEEN_HANDS,
        ):
            return
        eligible = self._eligible_players_for_hand(room)
        if len(eligible) < 2:
            room.auto_deal_enabled = False
            if room.timer_controller.kind == TimerKind.AUTO_DEAL:
                room.timer_controller.cancel()
            room.add_log("Auto-Deal stopped: fewer than 2 funded players ready.")
            await self.broadcast_event(
                room,
                "host:auto_deal_changed",
                {"enabled": False, "reason": "insufficient_players"},
            )
            return
        room.timer_controller.start_timer(
            TimerKind.AUTO_DEAL,
            self.auto_deal_delay_ms,
            self._on_auto_deal_timeout,
            room.room_id,
        )

    async def _on_auto_deal_timeout(self, room_id: str) -> None:
        room = self.room_manager.get_room(room_id)
        if (
            not room
            or not room.auto_deal_enabled
            or room.status not in (RoomStatus.WAITING, RoomStatus.BETWEEN_HANDS)
        ):
            return
        ok, _ = await self.start_hand(room)
        if not ok:
            room.auto_deal_enabled = False
            room.add_log("Auto-Deal stopped: fewer than 2 funded players ready.")
            await self.broadcast_event(
                room,
                "host:auto_deal_changed",
                {"enabled": False, "reason": "insufficient_players"},
            )
            await self.broadcast_room_state(room)

    async def set_auto_deal(
        self, room: Room, host_id: str, enabled: bool
    ) -> tuple[bool, str]:
        if room.host_id != host_id:
            return False, "Only the host can toggle Auto-Deal"
        if enabled:
            if (
                room.status in (RoomStatus.WAITING, RoomStatus.BETWEEN_HANDS)
                and len(self._eligible_players_for_hand(room)) < 2
            ):
                return False, "Need at least 2 funded seated players for Auto-Deal"
            room.auto_deal_enabled = True
            room.add_log("Auto-Deal enabled (7s between hands).")
            if room.status in (RoomStatus.WAITING, RoomStatus.BETWEEN_HANDS):
                await self._maybe_schedule_auto_deal(room)
        else:
            room.auto_deal_enabled = False
            if room.timer_controller.kind == TimerKind.AUTO_DEAL:
                room.timer_controller.cancel()
            room.add_log("Auto-Deal disabled.")
        await self.broadcast_event(
            room,
            "host:auto_deal_changed",
            {"enabled": room.auto_deal_enabled, "reason": "host_toggle"},
        )
        await self.broadcast_room_state(room)
        return True, ""

    async def pause_game(self, room: Room, actor_id: str) -> tuple[bool, str]:
        if room.host_id != actor_id:
            return False, "Only the host can pause the table"
        if room.status == RoomStatus.PAUSED:
            return False, "Table is already paused"
        if room.status not in (
            RoomStatus.PLAYING,
            RoomStatus.RABBIT_VOTE,
            RoomStatus.MODE_SELECT,
            RoomStatus.MODE_ANNOUNCE,
            RoomStatus.KILL_CARD_SELECT,
        ):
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

    async def handle_tease_cards(
        self, room: Room, player_id: str, card_codes: Any
    ) -> tuple[bool, str]:
        """Allow an active in-hand player to publicly tease 1+ hole cards mid-hand."""
        if room.status == RoomStatus.PAUSED:
            return False, "Table is currently paused by the host"
        if room.status != RoomStatus.PLAYING or not room.hand_state:
            return False, "Cards can only be teased during an active hand"
        hand = room.hand_state
        if hand.phase in ("reveal", "showdown"):
            return False, "Cannot tease cards during showdown"
        if player_id not in hand.participant_ids:
            return False, "You are not participating in this hand"
        player = room.players.get(player_id)
        if not player or player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False, "Only active players in the hand can tease cards"
        if not isinstance(card_codes, list):
            return False, "Invalid card selection"

        requested = Counter(str(code) for code in card_codes)
        already = Counter(player.teased_card_codes)
        newly_teased = []
        for c in player.hole_cards:
            if requested[c.code] > 0:
                requested[c.code] -= 1
                if already[c.code] > 0:
                    already[c.code] -= 1
                else:
                    newly_teased.append(c)
        if not newly_teased:
            return False, "Select at least one hidden card to tease"

        for card in newly_teased:
            player.teased_card_codes.append(card.code)

        room.add_log(
            f"{player.display_name} teased {' '.join(c.label for c in newly_teased)}."
        )
        await self.broadcast_event(
            room,
            "hand:cards_teased",
            {
                "player_id": player_id,
                "display_name": player.display_name,
                "cards": [c.to_dict() for c in newly_teased],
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
            hand.mode_name in ("pokerpatti", "five55", "seven77", "nine99")
            and len(player.tp_hand) == 3
            and len(player.he_hand) == 2
        ):
            entry["tp_hand"] = [c.to_dict() for c in player.tp_hand]
            entry["he_hand"] = [c.to_dict() for c in player.he_hand]
        elif hand.mode_name == "three_two_one" and len(player.split_hands) == 3:
            entry["split_hands"] = [[c.to_dict() for c in grp] for grp in player.split_hands]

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
            elif room.hand_state.phase in ("discard", "partition", "draw", "roulette_suit"):
                participants = self._hand_participants(room)
                waiting = [
                    p
                    for p in participants
                    if p.status in (PlayerStatus.SEATED, PlayerStatus.ALL_IN)
                    and not p.has_acted_intermediate
                ]
                if not waiting:
                    room.timer_controller.cancel()
                    mode_obj = get_game_mode(room.hand_state.mode_name)
                    if room.hand_state.phase == "roulette_suit":
                        await self._begin_roulette_flop_reveal(room, mode_obj)
                    else:
                        await self._advance_to_next_street_or_showdown(room, mode_obj)
                    return True, ""

        await self.broadcast_room_state(room)
        return True, ""
