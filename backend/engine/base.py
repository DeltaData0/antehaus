from abc import ABC, abstractmethod
from enum import Enum
from typing import Any, Optional

from engine.deck import Card, Deck
from rooms.models import Player, Room, RoomSettings


class HandPhase(str, Enum):
    PREFLOP = "preflop"
    FLOP = "flop"
    DISCARD = "discard"
    TURN = "turn"
    RIVER = "river"
    PARTITION = "partition"
    PREDRAW = "predraw"
    DRAW = "draw"
    POSTDRAW = "postdraw"
    SHOWDOWN = "showdown"


class GameMode(ABC):
    """Abstract strategy interface for extensible poker variants."""

    name: str
    label: str
    hole_card_count: int
    community_card_count: int = 5
    board_count: int = 1
    max_players_limit: Optional[int] = None
    category: str = "holdem"
    tag: str = ""
    description: str = ""

    def build_deck(self, settings: RoomSettings) -> Deck:
        return Deck(
            duplicate_card=settings.duplicate_card_enabled,
            wild_ace=settings.wild_ace_enabled,
        )

    def validate_can_start(self, eligible_count: int) -> tuple[bool, str]:
        if self.max_players_limit is not None and eligible_count > self.max_players_limit:
            return False, (
                f"{self.label} supports at most {self.max_players_limit} players "
                f"(currently {eligible_count} active)"
            )
        return True, ""

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        return None

    def hero_hint_boards(self, player: Player, community_boards: list[list[Card]]) -> Optional[str]:
        return None

    @abstractmethod
    def deal_hole_cards(self, players: list[Player], deck: Deck) -> dict[str, list[Card]]:
        """Deal hole cards to each active player and return {player_id: cards}."""

    def get_betting_rounds(self) -> list[str]:
        return ["preflop", "flop", "turn", "river"]

    def deal_community(self, deck: Deck, round_name: str) -> list[Card]:
        if round_name == "flop":
            return deck.draw(3)
        if round_name in ("turn", "river"):
            return deck.draw(1)
        return []

    def get_intermediate_phase(self, after_round: str) -> Optional[str]:
        """Return custom intermediate phase name after `after_round`, or None."""
        return None

    def get_intermediate_timer_seconds(self, settings: RoomSettings) -> int:
        return settings.turn_timer_seconds

    @abstractmethod
    def handle_intermediate_action(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> tuple[bool, str, dict[str, Any]]:
        """Process a player's intermediate phase submission."""

    @abstractmethod
    def handle_intermediate_timeout(self, room: Room) -> list[dict[str, Any]]:
        """Apply deterministic auto-action for players who timed out."""

    @abstractmethod
    def evaluate_showdown(
        self,
        players: list[Player],
        community_cards: list[Card],
        contributions: dict[str, int],
        folded_ids: set[str],
        dealer_seat: int,
        max_seats: int = 8,
    ) -> dict[str, Any]:
        """Evaluate eligible hands across all pots and return structured showdown results."""

