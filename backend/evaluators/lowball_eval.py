from collections import Counter
from itertools import combinations

from engine.deck import Card, RANK_NAMES
from evaluators.constants import HOLDEM_CATEGORY_NAMES, PLURAL_RANK_LABELS


def evaluate_5card_low_27(cards: list[Card]) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Evaluate 5 cards for 2-7 No-Qualifier Worst Hand (Aces ALWAYS high = 14).

    Lower returned score tuple represents a better Low (worse poker hand):
    - `2-3-4-5-7` offsuit -> `(0, (7, 5, 4, 3, 2))` is the best Low.
    - `A-2-3-4-5` does NOT form a straight and counts as Ace-high `(0, (14, 5, 4, 3, 2))`.
    - Pairs, straights, and flushes rank higher (worse for Low).
    """
    if len(cards) != 5:
        raise ValueError("evaluate_5card_low_27 requires exactly 5 cards")

    wild_idx = next((i for i, c in enumerate(cards) if c.is_wild_ace), None)
    if wild_idx is not None:
        best_score: tuple[int, tuple[int, ...]] | None = None
        best_label = ""
        for suit in ("s", "h", "d", "c"):
            variant = list(cards)
            variant[wild_idx] = Card(rank=14, suit=suit)  # type: ignore[arg-type]
            score, label = evaluate_5card_low_27(variant)
            if best_score is None or score < best_score:
                best_score = score
                best_label = label
        assert best_score is not None
        return best_score, best_label

    ranks = sorted((c.rank for c in cards), reverse=True)
    is_flush = len({c.suit for c in cards}) == 1
    is_straight = len(set(ranks)) == 5 and (ranks[0] - ranks[4] == 4)

    if is_straight and is_flush:
        return (8, (ranks[0],)), f"Straight Flush ({RANK_NAMES[ranks[0]]} High)"

    counts = Counter(ranks)
    groups = sorted(counts.items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
    pattern = tuple(cnt for _, cnt in groups)

    if pattern == (4, 1):
        quad_r, kicker = groups[0][0], groups[1][0]
        return (7, (quad_r, kicker)), f"Four {PLURAL_RANK_LABELS[quad_r]}"

    if pattern == (3, 2):
        trip_r, pair_r = groups[0][0], groups[1][0]
        return (6, (trip_r, pair_r)), f"Full House ({PLURAL_RANK_LABELS[trip_r]})"

    if is_flush:
        return (5, tuple(ranks)), f"{RANK_NAMES[ranks[0]]}-High Flush"

    if is_straight:
        return (4, (ranks[0],)), f"{RANK_NAMES[ranks[0]]}-High Straight"

    if pattern == (3, 1, 1):
        trip_r = groups[0][0]
        kickers = sorted((groups[1][0], groups[2][0]), reverse=True)
        return (3, (trip_r, *kickers)), f"Three {PLURAL_RANK_LABELS[trip_r]}"

    if pattern == (2, 2, 1):
        p_hi = max(groups[0][0], groups[1][0])
        p_lo = min(groups[0][0], groups[1][0])
        kicker = groups[2][0]
        return (2, (p_hi, p_lo, kicker)), f"Two Pair ({PLURAL_RANK_LABELS[p_hi]} & {PLURAL_RANK_LABELS[p_lo]})"

    if pattern == (2, 1, 1, 1):
        pair_r = groups[0][0]
        kickers = sorted((g[0] for g in groups[1:]), reverse=True)
        return (1, (pair_r, *kickers)), f"Pair of {PLURAL_RANK_LABELS[pair_r]}"

    short = "-".join(str(r) if r <= 10 else RANK_NAMES[r][0] for r in ranks)
    return (0, tuple(ranks)), f"{short} Low ({HOLDEM_CATEGORY_NAMES[0]})"


def evaluate_best_omaha_low_27_with_cards(
    hole_cards: list[Card], community_cards: list[Card], exact_hole: int = 2
) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """Return lowest `(score, description, exact_5_cards)` across exact 2+3 Omaha combinations."""
    needed_board = 5 - exact_hole
    if len(hole_cards) < exact_hole or len(community_cards) < needed_board:
        ranks = sorted((c.rank for c in hole_cards), reverse=True)
        return (0, tuple(ranks)), "Low Pending", list(hole_cards)

    best_score: tuple[int, tuple[int, ...]] | None = None
    best_label = ""
    best_cards: list[Card] = []
    for h_sub in combinations(hole_cards, exact_hole):
        for c_sub in combinations(community_cards, needed_board):
            cards = [*h_sub, *c_sub]
            score, label = evaluate_5card_low_27(cards)
            if best_score is None or score < best_score:
                best_score = score
                best_label = label
                best_cards = cards

    assert best_score is not None
    return best_score, best_label, best_cards


def evaluate_best_holdem_low_27_with_cards(
    hole_cards: list[Card], community_cards: list[Card]
) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """Return lowest `(score, description, best_5_cards)` allowing 0, 1, or 2 hole cards (2-7 Worst Hand)."""
    all_cards = [*hole_cards, *community_cards]
    if len(all_cards) < 5:
        ranks = sorted((c.rank for c in all_cards), reverse=True)
        return (0, tuple(ranks)), "Low Pending", list(all_cards)

    best_score: tuple[int, tuple[int, ...]] | None = None
    best_label = ""
    best_cards: list[Card] = []
    for combo in combinations(all_cards, 5):
        combo_list = list(combo)
        score, label = evaluate_5card_low_27(combo_list)
        if best_score is None or score < best_score:
            best_score = score
            best_label = label
            best_cards = combo_list

    assert best_score is not None
    return best_score, best_label, best_cards
