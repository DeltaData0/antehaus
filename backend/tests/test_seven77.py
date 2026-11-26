from engine.deck import Card
from engine.seven77 import Seven77Mode
from evaluators.seven77_eval import best_777_number, card_digit, evaluate_seven77
from rooms.models import Player, PlayerStatus


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_card_digit_mapping() -> None:
    assert card_digit(Card.from_code("As")) == 1
    assert card_digit(Card.from_code("2h")) == 2
    assert card_digit(Card.from_code("9d")) == 9
    assert card_digit(Card.from_code("10c")) == 0
    assert card_digit(Card.from_code("Jh")) == 0
    assert card_digit(Card.from_code("Qd")) == 0
    assert card_digit(Card.from_code("Ks")) == 0


def test_evaluate_seven77_auto_permutation_and_equal_distance_tie() -> None:
    val_exact, dist_exact = best_777_number(_cards("7s", "7h", "7d"))
    assert (val_exact, dist_exact) == (777, 0)
    s_exact, desc_exact = evaluate_seven77(_cards("7s", "7h", "7d"))
    assert s_exact == (0,)
    assert desc_exact == "777 Exact!"

    # A, 7, 9 -> best permutation toward 777 is 791 (off by 14)
    val, dist = best_777_number(_cards("As", "7h", "9d"))
    assert (val, dist) == (791, 14)

    # 776 (off by 1) vs 778 (off by 1) must compare equal
    s_under, _ = evaluate_seven77(_cards("7s", "7h", "6d"))
    s_over, _ = evaluate_seven77(_cards("7c", "7d", "8h"))
    assert s_under == s_over == (-1,)


def test_seven77_mode_split_pot_showdown() -> None:
    mode = Seven77Mode()
    p1 = Player(player_id="p1", session_token="t1", display_name="P1", seat_index=0, status=PlayerStatus.SEATED)
    p2 = Player(player_id="p2", session_token="t2", display_name="P2", seat_index=1, status=PlayerStatus.SEATED)

    # P1 wins 777 (777 Exact!), P2 wins Hold'em (Pair of Aces) -> 50/50 split of $200 pot
    p1.tp_hand = _cards("7s", "7h", "7d")
    p1.he_hand = _cards("2c", "3d")
    p1.hole_cards = [*p1.tp_hand, *p1.he_hand]

    p2.tp_hand = _cards("Ks", "Qd", "Jc")  # 000 (off by 777)
    p2.he_hand = _cards("As", "Ah")
    p2.hole_cards = [*p2.tp_hand, *p2.he_hand]

    board = _cards("4s", "8c", "10d", "Jh", "2s")
    result = mode.evaluate_showdown(
        [p1, p2],
        board,
        contributions={"p1": 100, "p2": 100},
        folded_ids=set(),
        dealer_seat=0,
    )
    assert result["total_payouts"] == {"p1": 100, "p2": 100}
    assert result["pot_results"][0]["tp_desc"] == "777 Exact!"

