from engine.deck import Card
from voting.rabbit import RabbitVoteState


def test_rabbit_vote_threshold_passes_and_fails():
    cards = [Card.from_code("Qh"), Card.from_code("3d")]

    # 3 voters, 50% threshold -> required_yes = ceil(1.5) = 2
    rv = RabbitVoteState({"p1", "p2", "p3"}, cards, threshold=0.5)
    ok, _ = rv.cast_vote("p1", True)
    assert ok and not rv.resolved

    # Duplicate vote rejected
    ok_dup, _ = rv.cast_vote("p1", False)
    assert not ok_dup

    # Non-voter rejected
    ok_other, _ = rv.cast_vote("outsider", True)
    assert not ok_other

    # Second YES passes immediately
    ok2, _ = rv.cast_vote("p2", True)
    assert ok2 and rv.resolved and rv.passed is True

    # Early fail when two NO votes make 2 YES impossible
    rv_fail = RabbitVoteState({"p1", "p2", "p3"}, cards, threshold=0.5)
    rv_fail.cast_vote("p1", False)
    assert not rv_fail.resolved
    rv_fail.cast_vote("p2", False)
    assert rv_fail.resolved and rv_fail.passed is False


def test_rabbit_vote_timeout_finalization():
    cards = [Card.from_code("Ac")]
    rv = RabbitVoteState({"p1", "p2", "p3"}, cards, threshold=0.5)
    rv.cast_vote("p1", True)
    assert rv.finalize_on_timeout() is False  # 1/3 < 50%

