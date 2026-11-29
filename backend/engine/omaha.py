from engine.deck import Card
from engine.holdem import TexasHoldemMode
from evaluators.omaha_eval import evaluate_exact_k_holdem_with_cards


class OmahaMode(TexasHoldemMode):
    """Pot/No-Limit Omaha: 4 hole cards; showdown must use exact 2 hole + 3 community."""

    name = "omaha"
    label = "Omaha"
    hole_card_count = 4
    category = "omaha"
    tag = "2+3 Exact"
    description = "4 hole cards dealt, 5 community board cards. Showdown must use exactly 2 hole + 3 board cards."

    def _evaluate_player_hand_with_cards(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
        return evaluate_exact_k_holdem_with_cards(hole_cards, community_cards, 2)

