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


def _best_straight_5(cards: list[Card]) -> tuple[int, list[Card]] | None:
    """Return (straight_top, 5_cards) for the highest straight among `cards`, else None."""
    by_rank: dict[int, Card] = {}
    for c in cards:
        by_rank.setdefault(c.rank, c)
    for top in range(14, 5, -1):
        req = range(top - 4, top + 1)
        if all(r in by_rank for r in req):
            return top, [by_rank[r] for r in reversed(list(req))]
    wheel = (5, 4, 3, 2, 14)
    if all(r in by_rank for r in wheel):
        return 5, [by_rank[r] for r in wheel]
    return None


def _evaluate_best_n_fast(all_cards: list[Card]) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """O(N) exact best-5 evaluator for large pools (e.g. Haunted Hold'em), preserving Wild Ace."""
    wild_idx = next((i for i, c in enumerate(all_cards) if c.is_wild_ace), None)
    if wild_idx is not None:
        best_score: tuple[int, tuple[int, ...]] | None = None
        best_label = ""
        best_cards: list[Card] = []
        for suit in ("s", "h", "d", "c"):
            variant = list(all_cards)
            variant[wild_idx] = Card(rank=14, suit=suit)  # type: ignore[arg-type]
            sc, lbl, chosen = _evaluate_best_n_fast(variant)
            if best_score is None or sc > best_score:
                best_score = sc
                best_label = lbl
                sub = Card(rank=14, suit=suit)  # type: ignore[arg-type]
                if chosen.count(sub) > all_cards.count(sub):
                    remapped: list[Card] = []
                    replaced = False
                    for c in chosen:
                        if not replaced and c == sub:
                            remapped.append(all_cards[wild_idx])
                            replaced = True
                        else:
                            remapped.append(c)
                    best_cards = remapped
                else:
                    best_cards = chosen
        assert best_score is not None
        return best_score, best_label, best_cards

    ordered = sorted(all_cards, key=lambda c: c.rank, reverse=True)
    by_rank: dict[int, list[Card]] = {}
    by_suit: dict[str, list[Card]] = {}
    for c in ordered:
        by_rank.setdefault(c.rank, []).append(c)
        by_suit.setdefault(c.suit, []).append(c)

    # 9: Five of a Kind (possible with Duplicate Card)
    five_ranks = [r for r, cs in by_rank.items() if len(cs) >= 5]
    if five_ranks:
        r = max(five_ranks)
        return (9, (r,)), f"Five of a Kind, {PLURAL_RANK_LABELS[r]}", by_rank[r][:5]

    # 8: Royal / Straight Flush
    best_sf: tuple[int, list[Card]] | None = None
    for cs in by_suit.values():
        if len(cs) >= 5:
            sf = _best_straight_5(cs)
            if sf and (best_sf is None or sf[0] > best_sf[0]):
                best_sf = sf
    if best_sf is not None:
        top, sf_cards = best_sf
        label = "Royal Flush" if top == 14 else f"Straight Flush, {RANK_NAMES[top]} High"
        return (8, (top,)), label, sf_cards

    # 7: Four of a Kind
    quad_ranks = sorted((r for r, cs in by_rank.items() if len(cs) >= 4), reverse=True)
    if quad_ranks:
        qr = quad_ranks[0]
        quad_cs = by_rank[qr][:4]
        kicker = next(c for c in ordered if c not in quad_cs)
        return (7, (qr, kicker.rank)), f"Four of a Kind, {PLURAL_RANK_LABELS[qr]}", [*quad_cs, kicker]

    # 6: Full House
    trip_ranks = sorted((r for r, cs in by_rank.items() if len(cs) >= 3), reverse=True)
    if trip_ranks:
        tr = trip_ranks[0]
        pair_ranks = sorted((r for r, cs in by_rank.items() if r != tr and len(cs) >= 2), reverse=True)
        if pair_ranks:
            pr = pair_ranks[0]
            return (
                (6, (tr, pr)),
                f"Full House, {PLURAL_RANK_LABELS[tr]} full of {PLURAL_RANK_LABELS[pr]}",
                [*by_rank[tr][:3], *by_rank[pr][:2]],
            )

    # 5: Flush
    best_fl: tuple[tuple[int, ...], list[Card]] | None = None
    for cs in by_suit.values():
        if len(cs) >= 5:
            top5 = cs[:5]
            key = tuple(c.rank for c in top5)
            if best_fl is None or key > best_fl[0]:
                best_fl = (key, top5)
    if best_fl is not None:
        key, fl_cards = best_fl
        return (5, key), f"Flush, {RANK_NAMES[key[0]]} High", fl_cards

    # 4: Straight
    st = _best_straight_5(ordered)
    if st is not None:
        top, st_cards = st
        return (4, (top,)), f"Straight, {RANK_NAMES[top]} High", st_cards

    # 3: Three of a Kind
    if trip_ranks:
        tr = trip_ranks[0]
        kickers = [c for c in ordered if c.rank != tr][:2]
        return (
            (3, (tr, kickers[0].rank, kickers[1].rank)),
            f"Three of a Kind, {PLURAL_RANK_LABELS[tr]}",
            [*by_rank[tr][:3], *kickers],
        )

    # 2: Two Pair
    pair_ranks = sorted((r for r, cs in by_rank.items() if len(cs) >= 2), reverse=True)
    if len(pair_ranks) >= 2:
        hi_p, lo_p = pair_ranks[0], pair_ranks[1]
        kicker = next(c for c in ordered if c.rank not in (hi_p, lo_p))
        return (
            (2, (hi_p, lo_p, kicker.rank)),
            f"Two Pair, {PLURAL_RANK_LABELS[hi_p]} & {PLURAL_RANK_LABELS[lo_p]}",
            [*by_rank[hi_p][:2], *by_rank[lo_p][:2], kicker],
        )

    # 1: One Pair
    if len(pair_ranks) == 1:
        pr = pair_ranks[0]
        kickers = [c for c in ordered if c.rank != pr][:3]
        return (
            (1, (pr, kickers[0].rank, kickers[1].rank, kickers[2].rank)),
            f"Pair of {PLURAL_RANK_LABELS[pr]}",
            [*by_rank[pr][:2], *kickers],
        )

    # 0: High Card
    top5 = ordered[:5]
    return (0, tuple(c.rank for c in top5)), f"{RANK_NAMES[top5[0].rank]} High", top5


def evaluate_best_holdem_with_cards(
    hole_cards: list[Card], community_cards: list[Card]
) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
    """Return (score, description, exact_5_cards) for the best Texas Hold'em hand."""
    all_cards = [*hole_cards, *community_cards]
    if len(all_cards) < 5:
        ranks = sorted((c.rank for c in all_cards), reverse=True)
        counts = Counter(ranks)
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

    if len(all_cards) > 9:
        return _evaluate_best_n_fast(all_cards)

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

