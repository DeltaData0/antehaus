from engine.deck import Card


def blackjack_card_value(card: Card) -> int:
    """Return numeric Blackjack value of a card (11 for Ace before softening, 10 for J/Q/K)."""
    if card.rank == 14:
        return 11
    if card.rank >= 10:
        return 10
    return card.rank


def evaluate_blackjack_hand(cards: list[Card]) -> tuple[int, int, str]:
    """Evaluate a Blackjack hand with Aces valued at 11 or 1 to stay <= 21.

    - 2 Aces count as 12 (one 11, one 1).
    - Returns `(cmp_score, total, description)` where higher `cmp_score` wins
      (busted hands >21 receive negative cmp_score).
    """
    if not cards:
        return 0, 0, "No Cards"

    total = 0
    aces = 0
    for c in cards:
        if c.rank == 14:
            total += 11
            aces += 1
        elif c.rank >= 10:
            total += 10
        else:
            total += c.rank

    while total > 21 and aces > 0:
        total -= 10
        aces -= 1

    if total > 21:
        return -total, total, f"Bust ({total})"
    if total == 21:
        return 21, 21, "Blackjack 21"
    suffix = " (Soft)" if aces > 0 else ""
    return total, total, f"{total}{suffix}"
