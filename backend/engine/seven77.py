from engine.deck import Card
from engine.pokerpatti import PokerPattiMode
from evaluators.seven77_eval import evaluate_seven77


class Seven77Mode(PokerPattiMode):
    """777 (3+2 Split): 5 hole cards partitioned into 3-card 777 target + 2-card Hold'em."""

    name = "seven77"
    label = "777 (3+2)"
    hole_card_count = 5
    _front_label = "777"

    def _evaluate_front_3card(
        self, cards: list[Card]
    ) -> tuple[tuple[int, tuple[float | int, ...]], str]:
        score, desc = evaluate_seven77(cards)
        return (score[0], ()), desc

