from typing import Any, Optional

from engine.base import GameMode
from engine.deck import Card, Deck, SUIT_ORDER
from engine.holdem import TexasHoldemMode
from rooms.models import Player, PlayerStatus, Room, RoomSettings


class CrazyPineappleMode(TexasHoldemMode):
    """Crazy Pineapple: 3 hole cards pre-flop, discard 1 face-down after Flop betting."""

    name = "pineapple"
    label = "Crazy Pineapple"
    hole_card_count = 3
    category = "holdem"
    tag = "3-Card Discard"
    description = "3-card deal with post-flop mandatory discard before the Turn card is revealed."

    def get_intermediate_phase(self, after_round: str) -> Optional[str]:
        if after_round == "flop":
            return "discard"
        return None

    def get_intermediate_timer_seconds(self, settings: RoomSettings) -> int:
        return settings.discard_timer_seconds

    def handle_intermediate_action(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> tuple[bool, str, dict[str, Any]]:
        player = room.players.get(player_id)
        if not player:
            return False, "Player not found", {}
        if player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False, "Folded or inactive players cannot discard", {}
        if player.has_acted_intermediate:
            return False, "You have already discarded a card", {}
        if len(player.hole_cards) != 3:
            return False, "Player does not hold 3 cards to discard", {}

        raw_idx = action_data.get("card_index")
        if raw_idx is None or not isinstance(raw_idx, int) or raw_idx < 0 or raw_idx >= 3:
            return False, "card_index must be 0, 1, or 2", {}

        discarded = player.hole_cards.pop(raw_idx)
        player.discarded_card = discarded
        player.has_acted_intermediate = True
        return True, "", {"discarded_index": raw_idx, "remaining_cards": [c.to_dict() for c in player.hole_cards]}

    def handle_intermediate_timeout(self, room: Room) -> list[dict[str, Any]]:
        """Auto-discard the hole card with the lowest face value (tie-break: suit order)."""
        auto_events: list[dict[str, Any]] = []
        for player in room.seated_players():
            if player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
                continue
            if player.has_acted_intermediate or len(player.hole_cards) != 3:
                continue

            lowest_idx = min(
                range(len(player.hole_cards)),
                key=lambda i: (player.hole_cards[i].rank, SUIT_ORDER[player.hole_cards[i].suit]),
            )
            discarded = player.hole_cards.pop(lowest_idx)
            player.discarded_card = discarded
            player.has_acted_intermediate = True
            auto_events.append(
                {
                    "player_id": player.player_id,
                    "discarded_card": discarded.to_dict(),
                    "remaining_cards": [c.to_dict() for c in player.hole_cards],
                }
            )
        return auto_events

