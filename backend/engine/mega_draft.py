from typing import Any

from engine.betting import ordered_seats_from
from engine.deck import Card, Deck
from engine.holdem import TexasHoldemMode
from rooms.models import Player


def resolve_mega_auction(
    participants: list[Player],
    cumulative_bids: dict[str, int],
    dealer_seat: int,
    max_seats: int,
) -> dict[str, Any]:
    """Resolve Mega Draft sealed-bid auction results, tiebreaks, and payouts.

    Returns dict with:
      - status: "tiebreak" | "resolved"
      - tied_ids: list[str] (non-empty when status == "tiebreak")
      - ordered_ids: list[str] (draft pick order: 1st .. Nth)
      - leaderboard: list[dict]
      - stack_deltas: dict[str, int]
      - pot_adds: dict[str, int]
      - pot_fallback: bool
    """
    seat_ordered = ordered_seats_from(participants, dealer_seat, max_seats)
    seat_order_rank = {p.player_id: idx for idx, p in enumerate(seat_ordered)}
    by_id = {p.player_id: p for p in participants}

    sorted_ids = sorted(
        [p.player_id for p in participants],
        key=lambda pid: (-cumulative_bids.get(pid, 0), seat_order_rank[pid]),
    )
    top_bid = cumulative_bids.get(sorted_ids[0], 0)
    top_tied = [pid for pid in sorted_ids if cumulative_bids.get(pid, 0) == top_bid]

    # Trigger tiebreak for 1st place whenever >= 2 tie and at least 1 has chips above current bid
    if len(top_tied) >= 2 and any(by_id[pid].stack > cumulative_bids.get(pid, 0) for pid in top_tied):
        leaderboard = [
            {
                "rank": 1 if pid in top_tied else idx + 1,
                "player_id": pid,
                "display_name": by_id[pid].display_name,
                "bid": cumulative_bids.get(pid, 0),
                "role": "TIED 1ST • RE-BID" if pid in top_tied else "Waiting",
                "delta": 0,
                "in_tiebreak": pid in top_tied,
            }
            for idx, pid in enumerate(sorted_ids)
        ]
        return {
            "status": "tiebreak",
            "tied_ids": top_tied,
            "ordered_ids": sorted_ids,
            "leaderboard": leaderboard,
            "stack_deltas": {},
            "pot_adds": {},
            "pot_fallback": False,
        }

    winner_id = sorted_ids[0]
    non_winners = [pid for pid in sorted_ids if pid != winner_id]
    second_bid = cumulative_bids.get(non_winners[0], 0) if non_winners else 0
    second_group = [pid for pid in non_winners if cumulative_bids.get(pid, 0) == second_bid]
    others = [pid for pid in non_winners if pid not in second_group]

    stack_deltas: dict[str, int] = {pid: 0 for pid in sorted_ids}
    pot_adds: dict[str, int] = {}
    pot_fallback = len(participants) <= 2 or len(others) == 0

    if pot_fallback:
        for pid in sorted_ids:
            bid = cumulative_bids.get(pid, 0)
            stack_deltas[pid] = -bid
            pot_adds[pid] = bid
    else:
        payers = [winner_id, *second_group]
        pool = sum(cumulative_bids.get(pid, 0) for pid in payers)
        for pid in payers:
            stack_deltas[pid] = -cumulative_bids.get(pid, 0)
        others_ordered = sorted(others, key=lambda pid: seat_order_rank[pid])
        base, rem = divmod(pool, len(others_ordered))
        for idx, pid in enumerate(others_ordered):
            stack_deltas[pid] = base + (1 if idx < rem else 0)

    leaderboard = []
    for idx, pid in enumerate(sorted_ids):
        bid = cumulative_bids.get(pid, 0)
        delta = stack_deltas[pid]
        if pot_fallback:
            role = f"{'1st' if idx == 0 else ('2nd' if pid in second_group else f'#{idx + 1}')} • To Pot"
        elif pid == winner_id:
            role = f"1st • Pays ${bid:,}"
        elif pid in second_group:
            role = f"2nd • Pays ${bid:,}"
        else:
            role = f"#{idx + 1} • Keeps Bid + ${delta:,}"
        leaderboard.append(
            {
                "rank": 1 if pid == winner_id else (2 if pid in second_group else idx + 1),
                "player_id": pid,
                "display_name": by_id[pid].display_name,
                "bid": bid,
                "role": role,
                "delta": delta,
                "in_tiebreak": False,
            }
        )

    return {
        "status": "resolved",
        "tied_ids": [],
        "ordered_ids": sorted_ids,
        "leaderboard": leaderboard,
        "stack_deltas": stack_deltas,
        "pot_adds": pot_adds,
        "pot_fallback": pot_fallback,
    }


class MegaDraftMode(TexasHoldemMode):
    """Mega Draft: sealed-bid auction + 2 rounds of private 12-card turn drafting -> direct Flop Hold'em."""

    name = "mega_draft"
    label = "Mega Draft"
    hole_card_count = 2
    max_players_limit = 8
    category = "special"
    tag = "Auction + 1.5x Draft"
    description = (
        "Sealed-bid auction (min 1 BB) sets draft order; 1st & 2nd's bids split among others "
        "(or pot in 2P / all-tied 2nd). Draft 2 cards over two private rounds (1.5x players rounded up), then Flop->Turn->River Hold'em."
    )

    def deal_hole_cards(self, players: list[Player], deck: Deck) -> dict[str, list[Card]]:
        # Cards are drafted privately after the sealed-bid auction instead of pre-dealt.
        for p in players:
            p.hole_cards = []
        return {p.player_id: [] for p in players}

    def get_betting_rounds(self) -> list[str]:
        return ["flop", "turn", "river"]
