from collections import Counter
from itertools import combinations

from engine.deck import Card, RANK_NAMES
from evaluators.constants import PLURAL_RANK_LABELS
from evaluators.holdem_eval import evaluate_5card


def evaluate_best_omaha(
    hole_cards: list[Card], community_cards: list[Card]
) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Return best 5-card Omaha hand using EXACTLY 2 hole cards + 3 community cards."""
    if len(hole_cards) < 2 or len(community_cards) < 3:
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
    for h2 in combinations(hole_cards, 2):
        for c3 in combinations(community_cards, 3):
            score, label = evaluate_5card([*h2, *c3])
            if best_score is None or score > best_score:
                best_score = score
                best_label = label

    assert best_score is not None
    return best_score, best_label

