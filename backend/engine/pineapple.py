from typing import Any, Optional

from engine.base import GameMode
from engine.deck import Card, Deck, SUIT_ORDER
from engine.holdem import TexasHoldemMode
from evaluators.omaha_eval import evaluate_exact_k_holdem_with_cards
from rooms.models import Player, PlayerStatus, Room, RoomSettings


class CrazyPineappleMode(TexasHoldemMode):
    """Crazy Pineapple: 3 hole cards pre-flop, discard 1 after Flop, exact 2 hole + 3 board at showdown."""

    name = "pineapple"
    label = "Crazy Pineapple"
    hole_card_count = 3
    category = "omaha"
    tag = "3-Card • Exact 2+3"
    description = "3 hole cards dealt, discard 1 after Flop. Showdown must use exact 2 remaining hole + 3 board cards."

    def _evaluate_player_hand_with_cards(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
        if len(hole_cards) < 2 or len(community_cards) < 3:
            return super()._evaluate_player_hand_with_cards(hole_cards, community_cards)
        return evaluate_exact_k_holdem_with_cards(hole_cards, community_cards, 2)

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

