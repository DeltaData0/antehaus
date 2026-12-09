from typing import Optional

from engine.deck import Card, Deck
from engine.holdem import TexasHoldemMode
from evaluators.holdem_eval import evaluate_5card
from evaluators.omaha_eval import evaluate_exact_k_holdem_with_cards

# Deal index mapping inside the 3x3 Tic-Tac-Toe grid:
#   Grid layout:          Deal indices:
#   [0] [1] [2]           [0] [4] [1]
#   [3] [4] [5]    <=>    [5] [8] [6]
#   [6] [7] [8]           [2] [7] [3]
# Flop opens corners (0,1,2,3); Turn opens outer edges (4,5,6,7); River opens center (8).
TICTACTOE_DEAL_LINES: tuple[tuple[int, int, int], ...] = (
    (0, 4, 1),  # Top row
    (5, 8, 6),  # Middle row
    (2, 7, 3),  # Bottom row
    (0, 5, 2),  # Left column
    (4, 8, 7),  # Middle column
    (1, 6, 3),  # Right column
    (0, 8, 3),  # Main diagonal
    (1, 8, 2),  # Anti-diagonal
)


def evaluate_tictactoe_with_cards(
    hole_cards: list[Card], community_cards: list[Card]
) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """Return best 5-card hand using EXACTLY 2 hole cards + 3 cards from a valid Tic-Tac-Toe line."""
    complete_lines = [
        line for line in TICTACTOE_DEAL_LINES if max(line) < len(community_cards)
    ]
    if len(hole_cards) < 2 or not complete_lines:
        # Preflop & Flop (only 4 corners open): fall back cleanly to pocket pair / high card
        return evaluate_exact_k_holdem_with_cards(hole_cards, [], exact_hole=2)

    best_score: Optional[tuple[int, tuple[int, ...]]] = None
    best_label = ""
    best_cards: list[Card] = []

    h0, h1 = hole_cards[0], hole_cards[1]
    for i0, i1, i2 in complete_lines:
        cards = [h0, h1, community_cards[i0], community_cards[i1], community_cards[i2]]
        score, label = evaluate_5card(cards)
        if best_score is None or score > best_score:
            best_score = score
            best_label = label
            best_cards = cards

    assert best_score is not None
    return best_score, best_label, best_cards


class TicTacToeMode(TexasHoldemMode):
    """Tic-Tac-Toe Hold'em: 2 hole cards, 3x3 grid (Flop=4 corners, Turn=4 edges, River=center), exact 2+3 line."""

    name = "tictactoe"
    label = "Tic-Tac-Toe"
    hole_card_count = 2
    community_card_count = 9
    category = "holdem"
    tag = "3x3 Grid • Exact 2+3"
    description = (
        "2 hole cards & a 3x3 community grid. Flop opens the 4 corners, Turn opens the 4 middle edges "
        "making a square, and River opens the center card. Best exact 2 hole + 3-in-a-row line wins."
    )

    def deal_community(self, deck: Deck, round_name: str) -> list[Card]:
        if round_name == "flop":
            return deck.draw(4)
        if round_name == "turn":
            return deck.draw(4)
        if round_name == "river":
            return deck.draw(1)
        return []

    def _evaluate_player_hand_with_cards(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
        return evaluate_tictactoe_with_cards(hole_cards, community_cards)
