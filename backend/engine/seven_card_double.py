from engine.deck import Card
from engine.pokerpatti import PokerPattiMode
from evaluators.holdem_eval import evaluate_5card


class SevenCardDoubleMode(PokerPattiMode):
    """7 Card Double: 7 hole cards split after River into 2 Hold'em + 5 In-Hand Poker."""

    name = "seven_card_double"
    label = "7 Card Double"
    hole_card_count = 7
    max_players_limit = 6
    category = "holdem"
    tag = "7 Cards • 2+5 Split"
    description = "7 hole cards split after River into 2 Hold'em + 5 In-Hand 5-Card Poker. Splits pot 50/50 (Max 6 players)."
    _front_label = "5C"
    _front_count = 5
    _he_count = 2
    _front_title = "In-Hand 5-Card Pot"

    def _evaluate_front_3card(
        self, cards: list[Card]
    ) -> tuple[tuple[int, tuple[float | int, ...]], str]:
        score, desc = evaluate_5card(cards)
        return (score[0], tuple(score[1])), desc
