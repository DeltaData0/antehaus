from engine.deck import Card
from evaluators.joker_eval import evaluate_best_joker_holdem_with_cards


def evaluate_gbu_hand_with_cards(
    hole_cards: list[Card],
    community_cards: list[Card],
    good_rank: int | None = None,
    bad_rank: int | None = None,
) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """Evaluate a Good/Bad/Ugly Hold'em hand.

    - Any non-Joker card matching `bad_rank` is dead and removed from play.
    - If `good_rank` is active and not overridden by `bad_rank`, all remaining cards
      of `good_rank` act as wild cards.
    """
    live_hole = [
        c for c in hole_cards
        if bad_rank is None or c.is_joker or c.rank != bad_rank
    ]
    live_board = [
        c for c in community_cards
        if bad_rank is None or c.is_joker or c.rank != bad_rank
    ]
    wild_ranks: set[int] | None = (
        {good_rank}
        if good_rank is not None and good_rank != bad_rank
        else None
    )
    return evaluate_best_joker_holdem_with_cards(
        live_hole, live_board, wild_ranks=wild_ranks
    )
