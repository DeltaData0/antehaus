from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Optional

from engine.deck import Card
from engine.timer import HandTimerController


class PlayerStatus(str, Enum):
    PENDING = "pending"
    WAITING_NEXT_HAND = "waiting_next_hand"
    SEATED = "seated"
    SITTING_OUT = "sitting_out"
    FOLDED = "folded"
    ALL_IN = "all_in"


class RoomStatus(str, Enum):
    WAITING = "waiting"
    PLAYING = "playing"
    PAUSED = "paused"
    RABBIT_VOTE = "rabbit_vote"
    BETWEEN_HANDS = "between_hands"
    MODE_SELECT = "mode_select"
    MODE_ANNOUNCE = "mode_announce"
    KILL_CARD_SELECT = "kill_card_select"


VALID_SELECTION_POLICIES = {"host", "random", "dealer", "winner", "polling"}


@dataclass
class RoomSettings:
    small_blind: int = 10
    big_blind: int = 20
    ante: int = 0
    entry_stack: int = 2000
    turn_timer_seconds: int = 25
    discard_timer_seconds: int = 15
    partition_timer_seconds: int = 30
    draw_timer_seconds: int = 25
    joker_count: int = 2
    rabbit_vote_seconds: int = 10
    mode_select_seconds: int = 15
    mode_selection_policy: str = "host"
    mode_category_filter: str = "all"
    max_players: int = 8
    rabbit_hunting_enabled: bool = True
    rabbit_vote_threshold: float = 0.5
    bounty_72o_enabled: bool = False
    bounty_72o_bb: int = 2
    duplicate_card_enabled: bool = False
    wild_ace_enabled: bool = False

    def special_settings_signature(self) -> tuple[bool, int, bool, bool]:
        return (
            bool(self.bounty_72o_enabled),
            int(self.bounty_72o_bb) if self.bounty_72o_enabled else 0,
            bool(self.duplicate_card_enabled),
            bool(self.wild_ace_enabled),
        )

    def to_dict(self) -> dict:
        return {
            "small_blind": self.small_blind,
            "big_blind": self.big_blind,
            "ante": self.ante,
            "entry_stack": self.entry_stack,
            "turn_timer_seconds": self.turn_timer_seconds,
            "discard_timer_seconds": self.discard_timer_seconds,
            "partition_timer_seconds": self.partition_timer_seconds,
            "draw_timer_seconds": self.draw_timer_seconds,
            "joker_count": self.joker_count,
            "rabbit_vote_seconds": self.rabbit_vote_seconds,
            "mode_select_seconds": self.mode_select_seconds,
            "mode_selection_policy": self.mode_selection_policy,
            "mode_category_filter": self.mode_category_filter,
            "max_players": self.max_players,
            "rabbit_hunting_enabled": self.rabbit_hunting_enabled,
            "rabbit_vote_threshold": self.rabbit_vote_threshold,
            "bounty_72o_enabled": self.bounty_72o_enabled,
            "bounty_72o_bb": self.bounty_72o_bb,
            "duplicate_card_enabled": self.duplicate_card_enabled,
            "wild_ace_enabled": self.wild_ace_enabled,
        }

    def copy_with(self, updates: dict[str, Any]) -> "RoomSettings":
        data = self.to_dict()
        for key, value in updates.items():
            if key in data and value is not None:
                if key in (
                    "small_blind",
                    "big_blind",
                    "ante",
                    "entry_stack",
                    "turn_timer_seconds",
                    "discard_timer_seconds",
                    "partition_timer_seconds",
                    "draw_timer_seconds",
                    "rabbit_vote_seconds",
                    "mode_select_seconds",
                ):
                    min_val = 0 if key == "ante" else 1
                    data[key] = max(min_val, int(value))
                elif key == "joker_count":
                    data[key] = min(4, max(1, int(value)))
                elif key == "mode_selection_policy":
                    val = str(value).strip().lower()
                    if val in VALID_SELECTION_POLICIES:
                        data[key] = val
                elif key == "mode_category_filter":
                    data[key] = str(value).strip().lower() or "all"
                elif key == "max_players":
                    data[key] = 8  # Locked to 8-seat table design
                elif key == "rabbit_hunting_enabled":
                    data[key] = bool(value)
                elif key == "rabbit_vote_threshold":
                    data[key] = min(1.0, max(0.1, float(value)))
                elif key in ("bounty_72o_enabled", "duplicate_card_enabled", "wild_ace_enabled"):
                    data[key] = bool(value)
                elif key == "bounty_72o_bb":
                    data[key] = min(100, max(1, int(value)))
        if data["big_blind"] < data["small_blind"]:
            data["big_blind"] = data["small_blind"] * 2
        return RoomSettings(**data)


@dataclass
class Player:
    player_id: str
    session_token: str
    display_name: str
    seat_index: Optional[int] = None
    stack: int = 0
    total_buy_in: int = 0
    pending_stack_delta: int = 0
    status: PlayerStatus = PlayerStatus.PENDING
    hole_cards: list[Card] = field(default_factory=list)
    current_bet: int = 0
    total_hand_bet: int = 0
    is_host: bool = False
    connected: bool = True
    wants_sit_out: bool = False
    paid_first_sitout_blind: bool = False
    pending_rebuy_request: Optional[int] = None
    pending_balance_proposal: Optional[int] = None
    pending_target_stack: Optional[int] = None
    # Mode-specific state
    discarded_card: Optional[Card] = None
    tp_hand: list[Card] = field(default_factory=list)
    he_hand: list[Card] = field(default_factory=list)
    split_hands: list[list[Card]] = field(default_factory=list)
    has_acted_intermediate: bool = False
    acted_at_raise_seq: int = -1
    chosen_suit: Optional[str] = None
    teased_card_codes: list[str] = field(default_factory=list)

    def reset_for_new_hand(self) -> None:
        self.hole_cards = []
        self.current_bet = 0
        self.total_hand_bet = 0
        self.discarded_card = None
        self.tp_hand = []
        self.he_hand = []
        self.split_hands = []
        self.has_acted_intermediate = False
        self.acted_at_raise_seq = -1
        self.chosen_suit = None
        self.teased_card_codes = []

    def to_public_dict(self, reveal_cards: bool = False, is_self: bool = False) -> dict:
        data: dict[str, Any] = {
            "player_id": self.player_id,
            "display_name": self.display_name,
            "seat_index": self.seat_index,
            "stack": self.stack,
            "total_buy_in": self.total_buy_in,
            "pending_stack_delta": self.pending_stack_delta,
            "status": self.status.value,
            "card_count": len(self.hole_cards),
            "current_bet": self.current_bet,
            "total_hand_bet": self.total_hand_bet,
            "is_host": self.is_host,
            "connected": self.connected,
            "wants_sit_out": self.wants_sit_out,
            "paid_first_sitout_blind": self.paid_first_sitout_blind,
            "pending_rebuy_request": self.pending_rebuy_request,
            "pending_balance_proposal": self.pending_balance_proposal,
            "has_acted_intermediate": self.has_acted_intermediate,
        }
        if is_self or reveal_cards:
            data["hole_cards"] = [c.to_dict() for c in self.hole_cards]
            if self.tp_hand:
                data["tp_hand"] = [c.to_dict() for c in self.tp_hand]
            if self.he_hand:
                data["he_hand"] = [c.to_dict() for c in self.he_hand]
            if self.split_hands:
                data["split_hands"] = [[c.to_dict() for c in grp] for grp in self.split_hands]
        return data


@dataclass
class Room:
    room_id: str
    host_id: str
    players: dict[str, Player] = field(default_factory=dict)
    settings: RoomSettings = field(default_factory=RoomSettings)
    pending_settings: Optional[RoomSettings] = None
    is_locked: bool = False
    auto_deal_enabled: bool = False
    status: RoomStatus = RoomStatus.WAITING
    pre_pause_status: Optional[RoomStatus] = None
    game_mode: str = "holdem"
    next_game_mode: Optional[str] = None
    last_announced_mode: Optional[str] = None
    last_announced_special_sig: Optional[tuple[bool, int, bool, bool]] = None
    last_bb_seat: Optional[int] = None
    last_winner_ids: list[str] = field(default_factory=list)
    pending_mode_selection: Optional[dict[str, Any]] = None
    pending_kill_selection: Optional[dict[str, Any]] = None
    selected_kill_rank: Optional[int] = None
    hand_number: int = 0
    dealer_seat: int = -1
    hand_state: Optional[Any] = None
    timer_controller: HandTimerController = field(default_factory=HandTimerController)
    dealer_log: list[str] = field(default_factory=list)
    departed_ledger: list[dict[str, Any]] = field(default_factory=list)
    seq: int = 0

    def is_mid_hand(self) -> bool:
        return self.status in (
            RoomStatus.PLAYING,
            RoomStatus.PAUSED,
            RoomStatus.RABBIT_VOTE,
            RoomStatus.MODE_SELECT,
            RoomStatus.MODE_ANNOUNCE,
            RoomStatus.KILL_CARD_SELECT,
        )

    def seated_players(self) -> list[Player]:
        return sorted(
            [p for p in self.players.values() if p.seat_index is not None],
            key=lambda p: p.seat_index,  # type: ignore[arg-type]
        )

    def pending_applicants(self) -> list[Player]:
        return [p for p in self.players.values() if p.status == PlayerStatus.PENDING]

    def pending_rebuys(self) -> list[Player]:
        return [
            p
            for p in self.players.values()
            if p.seat_index is not None and p.pending_rebuy_request is not None
        ]

    def first_open_seat(self) -> Optional[int]:
        taken = {p.seat_index for p in self.players.values() if p.seat_index is not None}
        for idx in range(self.settings.max_players):
            if idx not in taken:
                return idx
        return None

    def add_log(self, entry: str) -> None:
        self.dealer_log.append(entry)
        if len(self.dealer_log) > 100:
            self.dealer_log = self.dealer_log[-100:]

