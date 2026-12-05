from engine.deck import Card
from engine.pokerpatti import PokerPattiMode
from evaluators.blackjack_eval import evaluate_blackjack_hand


class Poker21Mode(PokerPattiMode):
    """Poker 21 (2+2): 4 hole cards split after River into 2 Blackjack (<=21) + 2 Hold'em."""

    name = "poker21"
    label = "Poker 21 (2+2)"
    hole_card_count = 4
    category = "multimodes"
    tag = "2+2 • Blackjack Split"
    description = "4 hole cards split after River into 2 Hold'em + 2 Blackjack (closest to 21 wins; A+A = 12). Splits pot 50/50."
    _front_label = "21"
    _front_count = 2
    _he_count = 2
    _front_title = "Blackjack 21 Pot"

    def _evaluate_front_3card(
        self, cards: list[Card]
    ) -> tuple[tuple[int, tuple[float | int, ...]], str]:
        cmp_score, _, desc = evaluate_blackjack_hand(cards)
        return (cmp_score, ()), desc
