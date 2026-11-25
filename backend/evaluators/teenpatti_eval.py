from engine.deck import Card, RANK_NAMES
from evaluators.constants import PLURAL_RANK_LABELS


def _sequence_score(ranks: list[int]) -> float | None:
    """Return sequence ordering score, or None if not a valid Teen Patti sequence.

    Rule:
    - A-K-Q is highest (14.0)
    - A-2-3 is second highest (13.5)
    - K-Q-J (13.0) down to 4-3-2 (4.0)
    - K-A-2 is explicitly REJECTED (returns None)
    """
    rank_set = set(ranks)
    if len(rank_set) != 3:
        return None
    if rank_set == {14, 13, 12}:
        return 14.0
    if rank_set == {14, 2, 3}:
        return 13.5
    high = max(ranks)
    low = min(ranks)
    if high - low == 2:
        return float(high)
    return None


def evaluate_teenpatti(
    cards: list[Card],
) -> tuple[tuple[int, tuple[float | int, ...]], str]:
    """Evaluate a 3-card Teen Patti hand.

    Rank order (high -> low):
      5: Trail (Three of a Kind)
      4: Pure Sequence (Straight Flush)
      3: Sequence (Straight)
      2: Color (Flush)
      1: Pair
      0: High Card
    """
    if len(cards) != 3:
        raise ValueError("evaluate_teenpatti requires exactly 3 cards")

    ranks = sorted((c.rank for c in cards), reverse=True)
    r1, r2, r3 = ranks
    is_flush = len({c.suit for c in cards}) == 1
    seq_score = _sequence_score(ranks)

    # 5: Trail
    if r1 == r2 == r3:
        return (5, (r1,)), f"Trail of {PLURAL_RANK_LABELS[r1]}"

    # 4: Pure Sequence
    if is_flush and seq_score is not None:
        desc = "Pure Sequence (A-K-Q)" if seq_score == 14.0 else (
            "Pure Sequence (A-2-3)" if seq_score == 13.5 else f"Pure Sequence ({RANK_NAMES[r1]} High)"
        )
        return (4, (seq_score,)), desc

    # 3: Sequence
    if seq_score is not None:
        desc = "Sequence (A-K-Q)" if seq_score == 14.0 else (
            "Sequence (A-2-3)" if seq_score == 13.5 else f"Sequence ({RANK_NAMES[r1]} High)"
        )
        return (3, (seq_score,)), desc

    # 2: Color
    if is_flush:
        return (2, (r1, r2, r3)), f"Color ({RANK_NAMES[r1]} High)"

    # 1: Pair
    if r1 == r2:
        return (1, (r1, r3)), f"Pair of {PLURAL_RANK_LABELS[r1]}"
    if r2 == r3:
        return (1, (r2, r1)), f"Pair of {PLURAL_RANK_LABELS[r2]}"

    # 0: High Card
    return (0, (r1, r2, r3)), f"{RANK_NAMES[r1]} High"

