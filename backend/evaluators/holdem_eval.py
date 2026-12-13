from collections import Counter
from itertools import combinations

from engine.deck import Card, RANK_NAMES
from evaluators.constants import PLURAL_RANK_LABELS


def _straight_high(ranks: list[int]) -> int | None:
    """Return high card of 5-card straight (5 for A-2-3-4-5 wheel), else None."""
    unique = sorted(set(ranks), reverse=True)
    if len(unique) != 5:
        return None
    if unique[0] - unique[4] == 4:
        return unique[0]
    if unique == [14, 5, 4, 3, 2]:
        return 5
    return None


def evaluate_5card(cards: list[Card]) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Evaluate exactly 5 cards into ((category, tiebreakers), description)."""
    if len(cards) != 5:
        raise ValueError("evaluate_5card requires exactly 5 cards")

    wild_idx = next((i for i, c in enumerate(cards) if c.is_wild_ace), None)
    if wild_idx is not None:
        best_score: tuple[int, tuple[int, ...]] | None = None
        best_label = ""
        for suit in ("s", "h", "d", "c"):
            variant = list(cards)
            variant[wild_idx] = Card(rank=14, suit=suit)  # type: ignore[arg-type]
            score, label = evaluate_5card(variant)
            if best_score is None or score > best_score:
                best_score = score
                best_label = label
        assert best_score is not None
        return best_score, best_label

    ranks = sorted((c.rank for c in cards), reverse=True)
    is_flush = len({c.suit for c in cards}) == 1
    straight_top = _straight_high(ranks)
    counts = Counter(ranks)
    # Sort groups by (count desc, rank desc)
    groups = sorted(counts.items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
    pattern = tuple(cnt for _, cnt in groups)
    ordered_ranks = tuple(r for r, _ in groups)

    if pattern == (5,):
        return (9, (ordered_ranks[0],)), f"Five of a Kind, {PLURAL_RANK_LABELS[ordered_ranks[0]]}"

    if is_flush and straight_top is not None:
        label = "Royal Flush" if straight_top == 14 else f"Straight Flush, {RANK_NAMES[straight_top]} High"
        return (8, (straight_top,)), label

    if pattern == (4, 1):
        quad_r, kicker = ordered_ranks
        return (7, (quad_r, kicker)), f"Four of a Kind, {PLURAL_RANK_LABELS[quad_r]}"

    if pattern == (3, 2):
        trip_r, pair_r = ordered_ranks
        return (6, (trip_r, pair_r)), f"Full House, {PLURAL_RANK_LABELS[trip_r]} full of {PLURAL_RANK_LABELS[pair_r]}"

    if is_flush:
        return (5, tuple(ranks)), f"Flush, {RANK_NAMES[ranks[0]]} High"

    if straight_top is not None:
        return (4, (straight_top,)), f"Straight, {RANK_NAMES[straight_top]} High"

    if pattern == (3, 1, 1):
        trip_r, k1, k2 = ordered_ranks
        return (3, (trip_r, k1, k2)), f"Three of a Kind, {PLURAL_RANK_LABELS[trip_r]}"

    if pattern == (2, 2, 1):
        hi_p, lo_p, kicker = ordered_ranks
        return (2, (hi_p, lo_p, kicker)), f"Two Pair, {PLURAL_RANK_LABELS[hi_p]} & {PLURAL_RANK_LABELS[lo_p]}"

    if pattern == (2, 1, 1, 1):
        pair_r, k1, k2, k3 = ordered_ranks
        return (1, (pair_r, k1, k2, k3)), f"Pair of {PLURAL_RANK_LABELS[pair_r]}"

    return (0, tuple(ranks)), f"{RANK_NAMES[ranks[0]]} High"


def evaluate_best_holdem_with_cards(
    hole_cards: list[Card], community_cards: list[Card]
) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """Return (score, description, exact_5_cards) for the best Texas Hold'em hand."""
    all_cards = [*hole_cards, *community_cards]
    if len(all_cards) < 5:
        ranks = sorted((c.rank for c in all_cards), reverse=True)
        counts = Counter(ranks)
        groups = sorted(counts.items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
        if groups and groups[0][1] == 2:
            return (1, tuple(r for r, _ in groups)), f"Pocket {PLURAL_RANK_LABELS[groups[0][0]]}", list(all_cards)
        if groups and groups[0][1] == 3:
            return (3, tuple(r for r, _ in groups)), f"Trips {PLURAL_RANK_LABELS[groups[0][0]]}", list(all_cards)
        if ranks:
            return (0, tuple(ranks)), f"{RANK_NAMES[ranks[0]]} High", list(all_cards)
        return (0, ()), "No Cards", []

    best_score: tuple[int, tuple[int, ...]] | None = None
    best_label = ""
    best_cards: list[Card] = []
    for combo in combinations(all_cards, 5):
        combo_list = list(combo)
        score, label = evaluate_5card(combo_list)
        if best_score is None or score > best_score:
            best_score = score
            best_label = label
            best_cards = combo_list

    assert best_score is not None
    return best_score, best_label, best_cards


def evaluate_best_holdem(
    hole_cards: list[Card], community_cards: list[Card]
) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Return best 5-card Texas Hold'em score and label from hole + community cards."""
    score, label, _ = evaluate_best_holdem_with_cards(hole_cards, community_cards)
    return score, label

