from typing import Optional

from engine.deck import Card
from engine.holdem import TexasHoldemMode
from evaluators.holdem_eval import evaluate_best_holdem
from rooms.models import Player, PlayerStatus


class HauntedHoldemMode(TexasHoldemMode):
    """Haunted Hold'em: folded players' hole cards join the shared board face-up immediately."""

    name = "haunted_holdem"
    label = "Haunted Hold'em"
    hole_card_count = 2
    category = "holdem"
    tag = "Folds Join Board"
    description = (
        "Every time a player folds (even preflop), their 2 cards go face-up into the middle "
        "and become usable board cards for all remaining players alongside Flop, Turn, and River."
    )

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        _, desc = evaluate_best_holdem(player.hole_cards, community_cards)
        return desc
