from collections import Counter
from itertools import combinations

from engine.deck import Card, RANK_NAMES
from evaluators.constants import PLURAL_RANK_LABELS
from evaluators.holdem_eval import evaluate_5card


def evaluate_exact_k_holdem(
    hole_cards: list[Card], community_cards: list[Card], exact_hole: int
) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Return best 5-card hand using EXACTLY `exact_hole` hole cards + `(5 - exact_hole)` board cards."""
    needed_board = 5 - exact_hole
    if len(hole_cards) < exact_hole or len(community_cards) < needed_board:
        ranks = sorted((c.rank for c in hole_cards), reverse=True)
        counts = Counter(ranks)
        groups = sorted(counts.items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
        if groups and groups[0][1] >= 2:
            best_pair = max(r for r, cnt in groups if cnt >= 2)
            return (1, (best_pair,)), f"Pocket {PLURAL_RANK_LABELS[best_pair]}"
        if ranks:
            return (0, tuple(ranks)), f"{RANK_NAMES[ranks[0]]} High"
        return (0, ()), "No Cards"

    best_score: tuple[int, tuple[int, ...]] | None = None
    best_label = ""
    for h_sub in combinations(hole_cards, exact_hole):
        for c_sub in combinations(community_cards, needed_board):
            score, label = evaluate_5card([*h_sub, *c_sub])
            if best_score is None or score > best_score:
                best_score = score
                best_label = label

    assert best_score is not None
    return best_score, best_label


def evaluate_best_omaha(
    hole_cards: list[Card], community_cards: list[Card]
) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Return best 5-card Omaha hand using EXACTLY 2 hole cards + 3 community cards."""
    return evaluate_exact_k_holdem(hole_cards, community_cards, exact_hole=2)
