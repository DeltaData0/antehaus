from collections import Counter
from itertools import combinations

from engine.deck import Card, RANK_NAMES
from evaluators.constants import PLURAL_RANK_LABELS
from evaluators.holdem_eval import evaluate_5card

_STRAIGHT_WINDOWS: list[tuple[int, set[int]]] = [
    (top, set(range(top - 4, top + 1))) for top in range(14, 5, -1)
] + [(5, {14, 2, 3, 4, 5})]


def _fill_high_ranks(existing: list[int], count: int, exclude: set[int]) -> list[int]:
    chosen: list[int] = list(existing)
    used = set(existing) | exclude
    for r in range(14, 1, -1):
        if len(chosen) >= len(existing) + count:
            break
        if r not in used:
            chosen.append(r)
            used.add(r)
    while len(chosen) < len(existing) + count:
        chosen.append(14)
    return sorted(chosen, reverse=True)


def _is_wild_card(card: Card, wild_ranks: set[int] | None = None) -> bool:
    return card.is_joker or (bool(wild_ranks) and card.rank in wild_ranks)


def evaluate_5card_with_jokers(
    cards: list[Card], wild_ranks: set[int] | None = None
) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Evaluate exactly 5 cards allowing Jokers and/or custom `wild_ranks`; Five of a Kind (9) is best."""
    if len(cards) != 5:
        raise ValueError("evaluate_5card_with_jokers requires exactly 5 cards")

    wild_idx = next(
        (i for i, c in enumerate(cards) if c.is_wild_ace and not (wild_ranks and c.rank in wild_ranks)),
        None,
    )
    if wild_idx is not None:
        best_score: tuple[int, tuple[int, ...]] | None = None
        best_label = ""
        for suit in ("s", "h", "d", "c"):
            variant = list(cards)
            variant[wild_idx] = Card(rank=14, suit=suit)  # type: ignore[arg-type]
            score, label = evaluate_5card_with_jokers(variant, wild_ranks=wild_ranks)
            if best_score is None or score > best_score:
                best_score = score
                best_label = label
        assert best_score is not None
        return best_score, best_label

    naturals = [c for c in cards if not _is_wild_card(c, wild_ranks)]
    jokers = 5 - len(naturals)
    if jokers == 0:
        return evaluate_5card(cards)

    ranks = sorted((c.rank for c in naturals), reverse=True)
    counts = Counter(ranks)
    same_suit = len({c.suit for c in naturals}) <= 1
    distinct_nat_ranks = len(counts) == len(naturals)
    nat_rank_set = set(ranks)

    # 9: Five of a Kind
    if len(counts) <= 1:
        five_r = ranks[0] if ranks else 14
        return (9, (five_r,)), f"Five of a Kind, {PLURAL_RANK_LABELS[five_r]}"

    # 8: Royal Flush / Straight Flush
    if same_suit and distinct_nat_ranks:
        for top, win in _STRAIGHT_WINDOWS:
            if nat_rank_set.issubset(win):
                label = "Royal Flush" if top == 14 else f"Straight Flush, {RANK_NAMES[top]} High"
                return (8, (top,)), label

    # 7: Four of a Kind
    for quad_r in range(14, 1, -1):
        need = max(0, 4 - counts.get(quad_r, 0))
        others = [r for r in ranks if r != quad_r]
        if need <= jokers and len(others) <= 1:
            kicker = others[0] if others else (14 if quad_r != 14 else 13)
            return (7, (quad_r, kicker)), f"Four of a Kind, {PLURAL_RANK_LABELS[quad_r]}"

    # 6: Full House
    for trip_r in range(14, 1, -1):
        for pair_r in range(14, 1, -1):
            if trip_r == pair_r:
                continue
            if not nat_rank_set.issubset({trip_r, pair_r}):
                continue
            need = max(0, 3 - counts.get(trip_r, 0)) + max(0, 2 - counts.get(pair_r, 0))
            if need <= jokers:
                return (
                    6,
                    (trip_r, pair_r),
                ), f"Full House, {PLURAL_RANK_LABELS[trip_r]} full of {PLURAL_RANK_LABELS[pair_r]}"

    # 5: Flush (allowed with duplicated suited cards too)
    if same_suit:
        flush_ranks = _fill_high_ranks(ranks, jokers, set())
        return (5, tuple(flush_ranks)), f"Flush, {RANK_NAMES[flush_ranks[0]]} High"

    # 4: Straight
    if distinct_nat_ranks:
        for top, win in _STRAIGHT_WINDOWS:
            if nat_rank_set.issubset(win):
                return (4, (top,)), f"Straight, {RANK_NAMES[top]} High"

    # 3: Three of a Kind
    for trip_r in range(14, 1, -1):
        need = max(0, 3 - counts.get(trip_r, 0))
        others = sorted((r for r in ranks if r != trip_r), reverse=True)
        if need <= jokers and len(others) <= 2:
            rem_j = jokers - need
            kickers = _fill_high_ranks(others, rem_j, {trip_r})
            return (3, (trip_r, kickers[0], kickers[1])), f"Three of a Kind, {PLURAL_RANK_LABELS[trip_r]}"

    # 1: One Pair (Two Pair is never optimal with >=1 joker since Trips beats Two Pair)
    for pair_r in range(14, 1, -1):
        need = max(0, 2 - counts.get(pair_r, 0))
        others = sorted((r for r in ranks if r != pair_r), reverse=True)
        if need <= jokers and len(others) <= 3:
            rem_j = jokers - need
            kickers = _fill_high_ranks(others, rem_j, {pair_r})
            return (
                1,
                (pair_r, kickers[0], kickers[1], kickers[2]),
            ), f"Pair of {PLURAL_RANK_LABELS[pair_r]}"

    return (0, tuple(ranks)), f"{RANK_NAMES[ranks[0]]} High"


def evaluate_best_joker_holdem_with_cards(
    hole_cards: list[Card],
    community_cards: list[Card],
    wild_ranks: set[int] | None = None,
) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """Return (score, label, best_5_cards) from hole + community cards supporting Jokers & wild ranks."""
    all_cards = [*hole_cards, *community_cards]
    if len(all_cards) < 5:
        naturals = [c for c in all_cards if not _is_wild_card(c, wild_ranks)]
        jokers = len(all_cards) - len(naturals)
        ranks = sorted((c.rank for c in naturals), reverse=True)
        counts = Counter(ranks)
        if jokers > 0 and not ranks:
            if jokers >= 4:
                return (7, (14,)), "Four of a Kind, Aces (Wild)", list(all_cards)
            if jokers == 3:
                return (3, (14,)), "Trips Aces (Wild)", list(all_cards)
            if jokers == 2:
                return (1, (14,)), "Pocket Aces (Wild)", list(all_cards)
            return (0, (14,)), "Ace High (Wild)", list(all_cards)
        if jokers > 0 and ranks:
            # Make highest group possible with remaining wilds
            best_r = max(counts.keys(), key=lambda r: (counts[r], r))
            total_cnt = counts[best_r] + jokers
            if total_cnt >= 4:
                others = sorted((r for r in ranks if r != best_r), reverse=True)
                return (7, (best_r, others[0] if others else 0)), f"Four of a Kind, {PLURAL_RANK_LABELS[best_r]}", list(all_cards)
            if total_cnt == 3:
                others = sorted((r for r in ranks if r != best_r), reverse=True)
                return (3, (best_r, *others[:1])), f"Trips {PLURAL_RANK_LABELS[best_r]}", list(all_cards)
            if total_cnt == 2:
                others = sorted((r for r in ranks if r != best_r), reverse=True)
                return (1, (best_r, *others[:2])), f"Pair of {PLURAL_RANK_LABELS[best_r]}", list(all_cards)
        groups = sorted(counts.items(), key=lambda kv: (kv[1], kv[0]), reverse=True)
        if groups and groups[0][1] >= 4:
            return (7, tuple(r for r, _ in groups)), f"Four of a Kind, {PLURAL_RANK_LABELS[groups[0][0]]}", list(all_cards)
        if groups and groups[0][1] == 3:
            return (3, tuple(r for r, _ in groups)), f"Trips {PLURAL_RANK_LABELS[groups[0][0]]}", list(all_cards)
        if len(groups) >= 2 and groups[0][1] == 2 and groups[1][1] == 2:
            return (2, tuple(r for r, _ in groups)), f"Two Pair, {PLURAL_RANK_LABELS[groups[0][0]]} & {PLURAL_RANK_LABELS[groups[1][0]]}", list(all_cards)
        if groups and groups[0][1] == 2:
            return (1, tuple(r for r, _ in groups)), f"Pocket {PLURAL_RANK_LABELS[groups[0][0]]}", list(all_cards)
        if ranks:
            return (0, tuple(ranks)), f"{RANK_NAMES[ranks[0]]} High", list(all_cards)
        return (0, ()), "No Cards", []

    best_score: tuple[int, tuple[int, ...]] | None = None
    best_label = ""
    best_combo: list[Card] = []
    for combo in combinations(all_cards, 5):
        combo_list = list(combo)
        score, label = evaluate_5card_with_jokers(combo_list, wild_ranks=wild_ranks)
        if best_score is None or score > best_score:
            best_score = score
            best_label = label
            best_combo = combo_list

    assert best_score is not None
    return best_score, best_label, best_combo


def evaluate_best_joker_holdem(
    hole_cards: list[Card],
    community_cards: list[Card],
    wild_ranks: set[int] | None = None,
) -> tuple[tuple[int, tuple[int, ...]], str]:
    """Return best 5-card hand from hole + community cards supporting Jokers & wild ranks."""
    score, label, _ = evaluate_best_joker_holdem_with_cards(
        hole_cards, community_cards, wild_ranks=wild_ranks
    )
    return score, label

