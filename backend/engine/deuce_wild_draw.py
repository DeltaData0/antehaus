from typing import Optional

from engine.deck import Card
from engine.five_card_draw import FiveCardDrawMode
from evaluators.joker_eval import evaluate_best_joker_holdem_with_cards
from rooms.models import Player, PlayerStatus


class DeuceWildDrawMode(FiveCardDrawMode):
    """Deuce Wild Draw: 5-Card Draw where all 2s (Deuces) act as wild cards."""

    name = "deuce_wild_draw"
    label = "Deuce Wild Draw"
    hole_card_count = 5
    community_card_count = 0
    max_players_limit = 5
    category = "draw"
    tag = "2s Wild • Max 5"
    description = (
        "5-Card Draw where every 2 (Deuce) is wild. Bet Pre-Draw, swap 0–5 cards, then final bet. "
        "Five of a Kind is the highest hand."
    )

    def _evaluate_player_hand_with_cards(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
        return evaluate_best_joker_holdem_with_cards(hole_cards, [], wild_ranks={2})

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        if len(player.hole_cards) != 5 or player.status == PlayerStatus.FOLDED:
            return None
        _, desc, _ = evaluate_best_joker_holdem_with_cards(player.hole_cards, [], wild_ranks={2})
        return desc
