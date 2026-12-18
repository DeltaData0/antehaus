from typing import Any, Optional

from engine.deck import Card
from engine.holdem import TexasHoldemMode
from engine.pot import calculate_pots, distribute_chips_with_odd_rule
from evaluators.gbu_eval import evaluate_gbu_hand_with_cards
from rooms.models import Player, PlayerStatus


class GoodBadUglyMode(TexasHoldemMode):
    """The Good, Bad, Ugly: 3 hidden modifier cards turn over on Flop (Wild), Turn (Dead), River (Knockout)."""

    name = "good_bad_ugly"
    label = "Good, Bad, Ugly"
    hole_card_count = 2
    category = "special"
    tag = "Wild • Dead • Knock-Out"
    description = (
        "3 hidden middle cards turn over one by one: Flop reveals The Good (rank is wild), "
        "Turn reveals The Bad (rank is dead), River reveals The Ugly (holding it knocks you out unless all would fold)."
    )

    def hero_hint_with_gbu(
        self,
        player: Player,
        community_cards: list[Card],
        good_rank: int | None,
        bad_rank: int | None,
    ) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        _, desc, _ = evaluate_gbu_hand_with_cards(
            player.hole_cards,
            community_cards,
            good_rank=good_rank,
            bad_rank=bad_rank,
        )
        return desc

    def evaluate_showdown_gbu(
        self,
        players: list[Player],
        community_cards: list[Card],
        contributions: dict[str, int],
        folded_ids: set[str],
        dealer_seat: int,
        good_rank: int | None,
        bad_rank: int | None,
        max_seats: int = 8,
    ) -> dict[str, Any]:
        pots = calculate_pots(contributions, folded_ids)
        by_id = {p.player_id: p for p in players}
        seat_map = {p.player_id: (p.seat_index or 0) for p in players}

        scores: dict[str, tuple[tuple[int, tuple[int, ...]], str, list[Card]]] = {}
        for p in players:
            if p.player_id not in folded_ids:
                scores[p.player_id] = evaluate_gbu_hand_with_cards(
                    p.hole_cards,
                    community_cards,
                    good_rank=good_rank,
                    bad_rank=bad_rank,
                )

        total_payouts: dict[str, int] = {}
        pot_results: list[dict[str, Any]] = []
        winning_codes: set[str] = set()

        for idx, pot in enumerate(pots):
            eligible = [pid for pid in pot.eligible_player_ids if pid in scores]
            if not eligible:
                continue
            best_score = max(scores[pid][0] for pid in eligible)
            winners = [pid for pid in eligible if scores[pid][0] == best_score]
            payouts = distribute_chips_with_odd_rule(
                pot.amount, winners, seat_map, dealer_seat, max_seats
            )
            for pid, amt in payouts.items():
                total_payouts[pid] = total_payouts.get(pid, 0) + amt
            for w in winners:
                winning_codes.update(c.code for c in scores[w][2])
            pot_results.append(
                {
                    "pot_index": idx,
                    "name": "Main Pot" if idx == 0 else f"Side Pot {idx}",
                    "amount": pot.amount,
                    "winners": winners,
                    "payouts": payouts,
                    "winning_desc": scores[winners[0]][1],
                }
            )

        revealed_hands = {
            pid: {
                "cards": [c.to_dict() for c in by_id[pid].hole_cards],
                "holdem_desc": scores[pid][1],
            }
            for pid in scores
        }
        all_winners = sorted(total_payouts.keys(), key=lambda pid: -total_payouts[pid])
        reveal_stages = [
            {
                "stage_index": 0,
                "pot_type": "showdown",
                "title": self.label,
                "board_index": 0 if community_cards else None,
                "winners": all_winners,
                "winning_desc": pot_results[0]["winning_desc"] if pot_results else "",
                "winning_card_codes": sorted(winning_codes),
                "payouts": dict(total_payouts),
                "pot_breakdown": pot_results,
            }
        ]
        return {
            "mode": self.name,
            "pot_results": pot_results,
            "total_payouts": total_payouts,
            "winners": all_winners,
            "revealed_hands": revealed_hands,
            "reveal_stages": reveal_stages,
        }
