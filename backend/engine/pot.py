from dataclasses import dataclass


@dataclass
class SidePot:
    amount: int
    eligible_player_ids: list[str]

    def to_dict(self) -> dict:
        return {
            "amount": self.amount,
            "eligible_player_ids": list(self.eligible_player_ids),
        }


def calculate_pots(
    contributions: dict[str, int],
    folded_ids: set[str],
    bonus_pot: int = 0,
) -> list[SidePot]:
    """Build main pot and all-in side pots from total hand contributions.

    Consecutive pot layers with identical eligible non-folded players are merged.
    Optional `bonus_pot` (e.g. non-refundable Mega Draft auction pot) is added to the main pot.
    """
    positive_levels = sorted({amt for amt in contributions.values() if amt > 0})
    if not positive_levels:
        if bonus_pot > 0:
            eligible_all = [pid for pid in contributions.keys() if pid not in folded_ids]
            return [SidePot(amount=bonus_pot, eligible_player_ids=eligible_all)]
        return []

    raw_pots: list[SidePot] = []
    prev_level = 0
    for level in positive_levels:
        slice_per_player = level - prev_level
        contributors = [pid for pid, amt in contributions.items() if amt >= level]
        layer_amount = slice_per_player * len(contributors)
        eligible = [pid for pid in contributors if pid not in folded_ids]
        if layer_amount > 0:
            raw_pots.append(SidePot(amount=layer_amount, eligible_player_ids=eligible))
        prev_level = level

    merged: list[SidePot] = []
    for pot in raw_pots:
        if not pot.eligible_player_ids:
            # Edge case: dead money above remaining eligible players folds into previous pot
            if merged:
                merged[-1].amount += pot.amount
            continue
        if merged and set(merged[-1].eligible_player_ids) == set(pot.eligible_player_ids):
            merged[-1].amount += pot.amount
        else:
            merged.append(pot)

    if bonus_pot > 0:
        if merged:
            merged[0].amount += bonus_pot
        else:
            eligible_all = [pid for pid in contributions.keys() if pid not in folded_ids]
            merged.append(SidePot(amount=bonus_pot, eligible_player_ids=eligible_all))

    return merged


def sort_by_left_of_dealer(
    player_ids: list[str],
    seat_map: dict[str, int],
    dealer_seat: int,
    max_seats: int = 8,
) -> list[str]:
    """Order players clockwise starting immediately left of the dealer button."""
    return sorted(
        player_ids,
        key=lambda pid: (seat_map[pid] - dealer_seat - 1) % max_seats,
    )


def distribute_chips_with_odd_rule(
    total_amount: int,
    winner_ids: list[str],
    seat_map: dict[str, int],
    dealer_seat: int,
    max_seats: int = 8,
) -> dict[str, int]:
    """Split total_amount evenly among winner_ids, awarding odd chips clockwise left of dealer."""
    if not winner_ids or total_amount <= 0:
        return {}
    ordered = sort_by_left_of_dealer(list(dict.fromkeys(winner_ids)), seat_map, dealer_seat, max_seats)
    base = total_amount // len(ordered)
    remainder = total_amount % len(ordered)
    payouts: dict[str, int] = {}
    for idx, pid in enumerate(ordered):
        payouts[pid] = base + (1 if idx < remainder else 0)
    return payouts


def distribute_split_pot(
    pot_amount: int,
    tp_winners: list[str],
    he_winners: list[str],
    seat_map: dict[str, int],
    dealer_seat: int,
    max_seats: int = 8,
) -> dict[str, int]:
    """Split a PokerPatti pot 50/50 between Teen Patti and Hold'em winners.

    - If the same player wins both, they scoop 100%.
    - Odd chips (from an odd pot or multi-way ties) go to the winning player(s)
      in the earliest seat position clockwise left of the dealer button.
    """
    if pot_amount <= 0:
        return {}
    if not tp_winners and not he_winners:
        return {}
    if not tp_winners:
        return distribute_chips_with_odd_rule(pot_amount, he_winners, seat_map, dealer_seat, max_seats)
    if not he_winners:
        return distribute_chips_with_odd_rule(pot_amount, tp_winners, seat_map, dealer_seat, max_seats)

    half = pot_amount // 2
    odd = pot_amount % 2
    tp_share = half
    he_share = half

    if odd:
        # Determine which half contains the winner earliest clockwise left of dealer
        all_winners = list(dict.fromkeys([*tp_winners, *he_winners]))
        earliest = sort_by_left_of_dealer(all_winners, seat_map, dealer_seat, max_seats)[0]
        if earliest in tp_winners:
            tp_share += 1
        else:
            he_share += 1

    payouts: dict[str, int] = {}
    for pid, amt in distribute_chips_with_odd_rule(tp_share, tp_winners, seat_map, dealer_seat, max_seats).items():
        payouts[pid] = payouts.get(pid, 0) + amt
    for pid, amt in distribute_chips_with_odd_rule(he_share, he_winners, seat_map, dealer_seat, max_seats).items():
        payouts[pid] = payouts.get(pid, 0) + amt
    return payouts


def distribute_multi_board_pot(
    pot_amount: int,
    board_winners: list[list[str]],
    seat_map: dict[str, int],
    dealer_seat: int,
    max_seats: int = 8,
) -> dict[str, int]:
    """Split pot_amount evenly across N boards, awarding remainder chips clockwise left of dealer."""
    non_empty_idx = [i for i, ws in enumerate(board_winners) if ws]
    if pot_amount <= 0 or not non_empty_idx:
        return {}

    n_boards = len(non_empty_idx)
    base = pot_amount // n_boards
    rem = pot_amount % n_boards

    def _earliest_dist(board_i: int) -> tuple[int, int]:
        earliest = sort_by_left_of_dealer(board_winners[board_i], seat_map, dealer_seat, max_seats)[0]
        return ((seat_map[earliest] - dealer_seat - 1) % max_seats, board_i)

    extra_boards = set(sorted(non_empty_idx, key=_earliest_dist)[:rem])
    payouts: dict[str, int] = {}
    for board_i in non_empty_idx:
        share = base + (1 if board_i in extra_boards else 0)
        for pid, amt in distribute_chips_with_odd_rule(
            share, board_winners[board_i], seat_map, dealer_seat, max_seats
        ).items():
            payouts[pid] = payouts.get(pid, 0) + amt
    return payouts

