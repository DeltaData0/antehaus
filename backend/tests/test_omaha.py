from engine.deck import Card
from engine.omaha import OmahaMode
from evaluators.omaha_eval import evaluate_best_omaha
from rooms.models import Player, PlayerStatus


def _cards(*codes: str) -> list[Card]:
    return [Card.from_code(c) for c in codes]


def test_omaha_requires_exact_two_hole_three_board() -> None:
    # 4 spades in hole, only 2 spades on board -> NOT a flush in Omaha
    hole = _cards("As", "Ks", "Qs", "Js")
    board = _cards("2s", "3s", "4d", "7c", "9h")
    score, desc = evaluate_best_omaha(hole, board)
    assert score[0] == 0  # Ace High, no pair, no flush!
    assert "Flush" not in desc

    # With 3 spades on board -> Ace-high Flush using As, Ks + 2s, 3s, 5s
    board_flush = _cards("2s", "3s", "5s", "7c", "9h")
    score2, desc2 = evaluate_best_omaha(hole, board_flush)
    assert score2[0] == 5
    assert "Flush" in desc2


def test_omaha_four_of_a_kind_board_does_not_play_board_only() -> None:
    # Board has Quad Aces, player holds Ah-free cards -> cannot play 4 board Aces; plays AAA + pair in hand
    board = _cards("As", "Ah", "Ad", "Ac", "2c")
    hole = _cards("Ks", "Kh", "9d", "4c")
    # Best 2 hole (Ks, Kh) + 3 board (As, Ah, Ad) = Full House Aces full of Kings
    score, desc = evaluate_best_omaha(hole, board)
    assert score[0] == 6
    assert "Full House" in desc


def test_omaha_mode_deals_four_and_awards_pot() -> None:
    mode = OmahaMode()
    assert mode.hole_card_count == 4
    p1 = Player(player_id="p1", session_token="t1", display_name="P1", seat_index=0, status=PlayerStatus.SEATED)
    p2 = Player(player_id="p2", session_token="t2", display_name="P2", seat_index=1, status=PlayerStatus.SEATED)

    p1.hole_cards = _cards("As", "Ad", "2c", "3h")  # Sets Aces using 2 hole + 3 board
    p2.hole_cards = _cards("Ks", "Kd", "Qs", "Jh")
    board = _cards("Ah", "8d", "5c", "9s", "4h")

    result = mode.evaluate_showdown(
        [p1, p2],
        board,
        contributions={"p1": 100, "p2": 100},
        folded_ids=set(),
        dealer_seat=0,
    )
    assert result["winners"] == ["p1"]
    assert result["total_payouts"]["p1"] == 200

