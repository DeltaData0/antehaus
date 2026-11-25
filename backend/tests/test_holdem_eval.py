from engine.deck import Card
from evaluators.holdem_eval import evaluate_best_holdem


def cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_all_holdem_hand_categories_strict_ordering():
    royal, _ = evaluate_best_holdem(cards("As", "Ks"), cards("Qs", "Js", "Ts", "2d", "3c"))
    str_flush, _ = evaluate_best_holdem(cards("9s", "8s"), cards("7s", "6s", "5s", "Kd", "2c"))
    quads, _ = evaluate_best_holdem(cards("Ah", "Ad"), cards("As", "Ac", "Kh", "2d", "3c"))
    full_house, _ = evaluate_best_holdem(cards("Kh", "Kd"), cards("Ks", "Qc", "Qh", "2d", "3c"))
    flush, _ = evaluate_best_holdem(cards("As", "9s"), cards("7s", "4s", "2s", "Kd", "Jc"))
    straight, _ = evaluate_best_holdem(cards("9h", "8d"), cards("7c", "6s", "5h", "2d", "Ac"))
    wheel, _ = evaluate_best_holdem(cards("As", "2d"), cards("3c", "4h", "5s", "Kd", "Jc"))
    trips, _ = evaluate_best_holdem(cards("Qh", "Qd"), cards("Qs", "9c", "4h", "2d", "Ac"))
    two_pair, _ = evaluate_best_holdem(cards("Jh", "Jd"), cards("8s", "8c", "Ah", "2d", "3c"))
    one_pair, _ = evaluate_best_holdem(cards("Th", "Td"), cards("As", "Kc", "4h", "2d", "3c"))
    high_card, _ = evaluate_best_holdem(cards("As", "Kd"), cards("9c", "7h", "5s", "3d", "2c"))

    ranked = [
        royal,
        str_flush,
        quads,
        full_house,
        flush,
        straight,
        wheel,
        trips,
        two_pair,
        one_pair,
        high_card,
    ]
    for i in range(len(ranked) - 1):
        assert ranked[i] > ranked[i + 1], f"Expected {ranked[i]} > {ranked[i + 1]}"


def test_kicker_tiebreakers_and_board_play():
    p1, _ = evaluate_best_holdem(cards("As", "Kd"), cards("Ah", "9c", "7s", "4d", "2c"))
    p2, _ = evaluate_best_holdem(cards("Ad", "Qc"), cards("Ah", "9c", "7s", "4d", "2c"))
    assert p1 > p2

    # Wheel straight loses to 6-high straight
    wheel, _ = evaluate_best_holdem(cards("As", "2d"), cards("3c", "4h", "5s", "Kd", "9c"))
    six_high, _ = evaluate_best_holdem(cards("6s", "2d"), cards("3c", "4h", "5s", "Kd", "9c"))
    assert six_high > wheel

    # Split pot exact tie when board plays
    t1, _ = evaluate_best_holdem(cards("2h", "3d"), cards("As", "Ks", "Qs", "Js", "Ts"))
    t2, _ = evaluate_best_holdem(cards("4c", "5h"), cards("As", "Ks", "Qs", "Js", "Ts"))
    assert t1 == t2

