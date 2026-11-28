from engine.deck import Card
from engine.pokerpatti import PokerPattiMode
from evaluators.seven77_eval import evaluate_target_number


class Seven77Mode(PokerPattiMode):
    """Target-number (3+2 Split): 5 hole cards partitioned into 3 target cards + 2 Hold'em."""

    name = "seven77"
    label = "777 (3+2)"
    hole_card_count = 5
    category = "multimodes"
    tag = "Target 777"
    description = "5 hole cards split after River: 3 cards form closest number to 777 (A=1, 10/J/Q/K=0) + 2 Hold'em."
    target_number = 777
    _front_label = "777"

    def _evaluate_front_3card(
        self, cards: list[Card]
    ) -> tuple[tuple[int, tuple[float | int, ...]], str]:
        score, desc = evaluate_target_number(cards, self.target_number)
        return (score[0], ()), desc
