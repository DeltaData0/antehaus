from typing import Any

from engine.deck import Card
from engine.pokerpatti import PokerPattiMode
from evaluators.lowball_eval import evaluate_best_holdem_low_27_with_cards


class HiLoHoldemMode(PokerPattiMode):
    """Hi-Lo Hold'em: 4 hole cards split 2+2 after River into High & 2-7 Low (0, 1, or 2 hole cards)."""

    name = "hilo_holdem"
    label = "Hi-Lo Hold'em"
    hole_card_count = 4
    category = "holdem"
    tag = "4 Cards • 2+2 Hi-Lo"
    description = (
        "4 hole cards split after River into 2 High + 2 Low Hold'em (may use 0, 1, or 2 hole cards each). "
        "Best high & worst 2-7 hand split 50/50."
    )
    _front_label = "LO"
    _front_count = 2
    _he_count = 2
    _front_title = "Low (2-7) Hold'em Pot"
    _he_stage_title = "High Hold'em Pot"
    _front_uses_board = True

    def _evaluate_front_with_cards(
        self, cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[Any, ...], str, list[Card]]:
        score, desc, best_5 = evaluate_best_holdem_low_27_with_cards(cards, community_cards)
        inv_score = (-score[0], tuple(-r for r in score[1]))
        return inv_score, desc, best_5
