from itertools import permutations

from engine.deck import Card


def card_digit(card: Card) -> int:
    """Map a card to a single digit for 777: Ace=1, 2-9=face value, 10/J/Q/K=0."""
    if card.rank == 14:
        return 1
    if card.rank >= 10:
        return 0
    return card.rank


def best_777_number(cards: list[Card]) -> tuple[int, int]:
    """Return (closest_number, abs_distance_from_777) over all digit permutations of 3 cards."""
    if len(cards) != 3:
        raise ValueError("777 evaluation requires exactly 3 cards")
    digits = [card_digit(c) for c in cards]
    best_val = 0
    best_dist: int | None = None
    for a, b, c in permutations(digits, 3):
        val = a * 100 + b * 10 + c
        dist = abs(val - 777)
        if best_dist is None or dist < best_dist:
            best_dist = dist
            best_val = val
    assert best_dist is not None
    return best_val, best_dist


def evaluate_seven77(cards: list[Card]) -> tuple[tuple[int, ...], str]:
    """Evaluate 3 cards for 777. Smaller distance wins; equal distances tie and split."""
    best_val, best_dist = best_777_number(cards)
    desc = "777 Exact!" if best_dist == 0 else f"{best_val:03d} (off by {best_dist})"
    return (-best_dist,), desc

