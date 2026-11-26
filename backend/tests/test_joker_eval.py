from itertools import product

from engine.deck import Card, Deck
from engine.joker_holdem import JokerHoldemMode
from evaluators.holdem_eval import evaluate_5card
from evaluators.joker_eval import evaluate_5card_with_jokers
from rooms.models import Player, PlayerStatus, RoomSettings


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def _brute_force_1_joker(naturals: list[Card]) -> tuple[tuple[int, tuple[int, ...]], str]:
    all_std = [Card(rank=r, suit=s) for s in ("s", "h", "d", "c") for r in range(2, 15)]
    best_score = None
    best_label = ""
    counts_r = {}
    for c in naturals:
        counts_r[c.rank] = counts_r.get(c.rank, 0) + 1

    # Check 5 of a kind when 4 matching naturals
    if len(set(c.rank for c in naturals)) == 1:
        r = naturals[0].rank
        return (9, (r,)), "Five of a Kind"

    for sub in all_std:
        if sub in naturals:
            continue
        score, label = evaluate_5card([*naturals, sub])
        if best_score is None or score > best_score:
            best_score = score
            best_label = label
    assert best_score is not None
    return best_score, best_label


def test_five_of_a_kind_beats_royal_flush() -> None:
    five_twos, desc5 = evaluate_5card_with_jokers(_cards("2s", "2h", "2d", "2c", "JK1"))
    royal, desc_rf = evaluate_5card_with_jokers(_cards("As", "Ks", "Qs", "Js", "JK1"))
    assert five_twos[0] == 9
    assert royal[0] == 8
    assert desc_rf == "Royal Flush"
    assert five_twos > royal
    assert "Five of a Kind" in desc5


def test_joker_evaluator_matches_bruteforce_1_joker() -> None:
    samples = [
        _cards("As", "Ks", "Qs", "9s", "JK1"),   # Flush A K Q J 9 (wait: A K Q T 9? No, straight window fails -> Flush A K Q J 9!)
        _cards("9s", "8h", "6d", "5c", "JK1"),   # 9-high Straight
        _cards("Kh", "Kd", "Qh", "Qd", "JK1"),   # Full House Kings full of Queens
        _cards("Ac", "9d", "5h", "2s", "JK1"),   # Pair of Aces
        _cards("7s", "7h", "7d", "2c", "JK1"),   # Four of a Kind, Sevens
        _cards("6s", "5s", "4s", "3s", "JK1"),   # 7-high Straight Flush
    ]
    for nat_plus_joker in samples:
        naturals = nat_plus_joker[:-1]
        got_score, _ = evaluate_5card_with_jokers(nat_plus_joker)
        exp_score, _ = _brute_force_1_joker(naturals)
        assert got_score == exp_score


def test_multiple_jokers_up_to_four() -> None:
    # 3 Aces + 2 Jokers = Five Aces
    s5a, _ = evaluate_5card_with_jokers(_cards("As", "Ah", "Ad", "JK1", "JK2"))
    assert s5a == (9, (14,))

    # 1 Natural + 4 Jokers = Five of that natural
    s4j, _ = evaluate_5card_with_jokers(_cards("9h", "JK1", "JK2", "JK3", "JK4"))
    assert s4j == (9, (9,))

    # Two suited + 3 jokers -> Royal Flush beats Quads
    s_rf, desc = evaluate_5card_with_jokers(_cards("As", "10s", "JK1", "JK2", "JK3"))
    assert s_rf == (8, (14,))
    assert desc == "Royal Flush"


def test_joker_holdem_mode_deck_count_and_showdown() -> None:
    mode = JokerHoldemMode()
    deck4 = mode.build_deck(RoomSettings(joker_count=4))
    assert deck4.remaining_count == 56
    codes = {c.code for c in deck4._cards}
    assert {"JK1", "JK2", "JK3", "JK4"}.issubset(codes)
    assert len(codes) == 56

    p1 = Player(player_id="p1", session_token="t1", display_name="P1", seat_index=0, status=PlayerStatus.SEATED)
    p2 = Player(player_id="p2", session_token="t2", display_name="P2", seat_index=1, status=PlayerStatus.SEATED)
    p1.hole_cards = _cards("Ah", "JK1")
    p2.hole_cards = _cards("Kh", "Kd")
    board = _cards("As", "Ad", "Ac", "10s", "4c")

    res = mode.evaluate_showdown(
        [p1, p2],
        board,
        contributions={"p1": 150, "p2": 150},
        folded_ids=set(),
        dealer_seat=0,
    )
    assert res["winners"] == ["p1"]
    assert "Five of a Kind, Aces" in res["pot_results"][0]["winning_desc"]
