from engine.deck import Card, SUIT_ORDER
from engine.holdem import TexasHoldemMode


def find_lowest_board_index(cards: list[Card]) -> int:
    """Return index of the lowest card on the board.

    Aces are high (rank 14). Ties break by suit order:
    clubs (0) < diamonds (1) < hearts (2) < spades (3) < wild ace (4) < joker (5).
    """
    if not cards:
        raise ValueError("Cannot find lowest card of an empty board")
    return min(
        range(len(cards)),
        key=lambda i: (cards[i].rank, SUIT_ORDER.get(cards[i].suit, 9)),
    )


class ElevatorMode(TexasHoldemMode):
    """Elevator Hold'em: after Flop, Turn, and River deal, the lowest board card is replaced."""

    name = "elevator"
    label = "Elevator Poker"
    hole_card_count = 2
    category = "holdem"
    tag = "Lowest Replaced"
    description = (
        "2 hole cards. On Flop, Turn, and River, the lowest card on the board is replaced "
        "(Aces high; ties ♣ < ♦ < ♥ < ♠) before betting. Replacement cards stay even if lower."
    )
