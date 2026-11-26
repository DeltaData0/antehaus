from engine.deck import Card
from engine.holdem import TexasHoldemMode
from evaluators.omaha_eval import evaluate_best_omaha


class OmahaMode(TexasHoldemMode):
    """Pot/No-Limit Omaha: 4 hole cards; showdown must use exact 2 hole + 3 community."""

    name = "omaha"
    label = "Omaha"
    hole_card_count = 4

    def _evaluate_player_hand(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str]:
        return evaluate_best_omaha(hole_cards, community_cards)

