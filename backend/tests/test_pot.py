from engine.pot import calculate_pots, distribute_chips_with_odd_rule, distribute_split_pot


def test_multi_way_all_in_side_pots():
    # P1 all-in 100, P2 all-in 300, P3 calls 300, P4 folded after putting 50
    contribs = {"p1": 100, "p2": 300, "p3": 300, "p4": 50}
    pots = calculate_pots(contribs, folded_ids={"p4"})

    assert len(pots) == 2
    # Main pot: 50*4 + 50*3 = 350, eligible p1, p2, p3
    assert pots[0].amount == 350
    assert set(pots[0].eligible_player_ids) == {"p1", "p2", "p3"}
    # Side pot: (300 - 100) * 2 = 400, eligible p2, p3
    assert pots[1].amount == 400
    assert set(pots[1].eligible_player_ids) == {"p2", "p3"}


def test_odd_chip_awarded_earliest_left_of_dealer():
    # Dealer at seat 5. Winners at seat 1 and seat 7.
    # Clockwise left of seat 5: 6, 7, 0, 1 -> seat 7 is earliest!
    seat_map = {"p_s1": 1, "p_s7": 7}
    payouts = distribute_chips_with_odd_rule(101, ["p_s1", "p_s7"], seat_map, dealer_seat=5)
    assert payouts == {"p_s7": 51, "p_s1": 50}


def test_pokerpatti_split_pot_scoop_and_odd_chip():
    seat_map = {"p1": 1, "p2": 3, "p3": 6}
    # Scoop when same player wins both halves
    scoop = distribute_split_pot(501, ["p2"], ["p2"], seat_map, dealer_seat=0)
    assert scoop == {"p2": 501}

    # Split 50/50 with odd chip going to earliest clockwise left of dealer (seat 0 -> p1 at seat 1)
    split = distribute_split_pot(501, ["p2"], ["p1"], seat_map, dealer_seat=0)
    assert split == {"p1": 251, "p2": 250}

    # Multi-way tie in TP (p1 & p3) vs p2 in HE, pot 101, dealer at seat 0 -> p1 (seat 1) earliest
    multi = distribute_split_pot(101, ["p1", "p3"], ["p2"], seat_map, dealer_seat=0)
    assert sum(multi.values()) == 101
    assert multi == {"p1": 26, "p3": 25, "p2": 50}

