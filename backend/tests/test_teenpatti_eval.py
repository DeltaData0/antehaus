from engine.deck import Card
from evaluators.teenpatti_eval import evaluate_teenpatti


def cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_teenpatti_categories_and_a23_second_highest():
    trail, _ = evaluate_teenpatti(cards("2s", "2h", "2d"))
    pure_akq, _ = evaluate_teenpatti(cards("As", "Ks", "Qs"))
    pure_a23, _ = evaluate_teenpatti(cards("As", "2s", "3s"))
    pure_kqj, _ = evaluate_teenpatti(cards("Kh", "Qh", "Jh"))
    pure_432, _ = evaluate_teenpatti(cards("4d", "3d", "2d"))
    seq_akq, _ = evaluate_teenpatti(cards("As", "Kd", "Qc"))
    seq_a23, _ = evaluate_teenpatti(cards("As", "2d", "3c"))
    seq_kqj, _ = evaluate_teenpatti(cards("Ks", "Qd", "Jc"))
    color, _ = evaluate_teenpatti(cards("As", "9s", "4s"))
    pair, _ = evaluate_teenpatti(cards("Ah", "Ad", "2c"))
    high_card, _ = evaluate_teenpatti(cards("As", "Kd", "9c"))

    assert trail[0] == 5
    assert pure_akq[0] == 4
    assert pure_a23[0] == 4
    assert seq_akq[0] == 3
    assert seq_a23[0] == 3
    assert color[0] == 2
    assert pair[0] == 1
    assert high_card[0] == 0

    ordered = [
        trail,
        pure_akq,
        pure_a23,
        pure_kqj,
        pure_432,
        seq_akq,
        seq_a23,
        seq_kqj,
        color,
        pair,
        high_card,
    ]
    for i in range(len(ordered) - 1):
        assert ordered[i] > ordered[i + 1], f"Expected {ordered[i]} > {ordered[i + 1]}"


def test_ka2_is_explicitly_rejected_as_sequence():
    # Unsuited K-A-2 must evaluate as High Card (category 0), NOT Sequence (3)
    ka2_offsuit, _ = evaluate_teenpatti(cards("Ks", "Ad", "2c"))
    assert ka2_offsuit[0] == 0

    # Suited K-A-2 must evaluate as Color (category 2), NOT Pure Sequence (4)
    ka2_suited, _ = evaluate_teenpatti(cards("Ks", "As", "2s"))
    assert ka2_suited[0] == 2

    # Even lowest valid sequence 4-3-2 beats suited K-A-2 (Color)
    lowest_seq, _ = evaluate_teenpatti(cards("4s", "3d", "2c"))
    assert lowest_seq > ka2_suited


def test_teenpatti_tiebreakers():
    pair_kings_ace, _ = evaluate_teenpatti(cards("Ks", "Kd", "Ac"))
    pair_kings_queen, _ = evaluate_teenpatti(cards("Kh", "Kc", "Qd"))
    assert pair_kings_ace > pair_kings_queen

    high_akj, _ = evaluate_teenpatti(cards("As", "Kd", "Jc"))
    high_akt, _ = evaluate_teenpatti(cards("Ah", "Kc", "Td"))
    assert high_akj > high_akt

