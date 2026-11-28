from itertools import permutations

from engine.deck import Card


def card_digit(card: Card) -> int:
    """Map a card to a single digit: Ace=1, 2-9=face value, 10/J/Q/K=0."""
    if card.rank == 14:
        return 1
    if card.rank >= 10:
        return 0
    return card.rank


def best_target_number(cards: list[Card], target: int = 777) -> tuple[int, int]:
    """Return (closest_number, abs_distance_from_target) over all digit permutations of 3 cards."""
    if len(cards) != 3:
        raise ValueError(f"{target} evaluation requires exactly 3 cards")
    digits = [card_digit(c) for c in cards]
    best_val = 0
    best_dist: int | None = None
    for a, b, c in permutations(digits, 3):
        val = a * 100 + b * 10 + c
        dist = abs(val - target)
        if best_dist is None or dist < best_dist:
            best_dist = dist
            best_val = val
    assert best_dist is not None
    return best_val, best_dist


def evaluate_target_number(cards: list[Card], target: int = 777) -> tuple[tuple[int, ...], str]:
    """Evaluate 3 cards against a 3-digit target (555/777/999). Smaller distance wins."""
    best_val, best_dist = best_target_number(cards, target)
    desc = f"{target:03d} Exact!" if best_dist == 0 else f"{best_val:03d} (off by {best_dist})"
    return (-best_dist,), desc


def best_777_number(cards: list[Card]) -> tuple[int, int]:
    return best_target_number(cards, 777)


def evaluate_seven77(cards: list[Card]) -> tuple[tuple[int, ...], str]:
    return evaluate_target_number(cards, 777)
