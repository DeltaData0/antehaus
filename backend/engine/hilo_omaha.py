from typing import Any, Optional

from engine.deck import Card
from engine.omaha import OmahaMode
from engine.pot import calculate_pots, distribute_chips_with_odd_rule, distribute_split_pot, sort_by_left_of_dealer
from evaluators.lowball_eval import evaluate_best_omaha_low_27_with_cards
from evaluators.omaha_eval import evaluate_exact_k_holdem_with_cards
from rooms.models import Player, PlayerStatus


class HiLoOmahaMode(OmahaMode):
    """Hi-Lo Omaha: 4 hole cards, exact 2+3; Best High & 2-7 No-Qualifier Worst Hand split 50/50."""

    name = "hilo_omaha"
    label = "Hi-Lo Omaha"
    hole_card_count = 4
    category = "omaha"
    tag = "Best + Worst Split"
    description = "4 hole cards (exact 2+3): Best high hand & worst 2-7 poker hand (Aces high, pairs/straights/flushes hurt) split 50/50."

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        _, hi_desc, _ = evaluate_exact_k_holdem_with_cards(player.hole_cards, community_cards, 2)
        if len(community_cards) >= 3:
            _, lo_desc, _ = evaluate_best_omaha_low_27_with_cards(player.hole_cards, community_cards, 2)
            return f"HI: {hi_desc} • LO: {lo_desc}"
        return hi_desc

    def evaluate_showdown(
        self,
        players: list[Player],
        community_cards: list[Card],
        contributions: dict[str, int],
        folded_ids: set[str],
        dealer_seat: int,
        max_seats: int = 8,
    ) -> dict[str, Any]:
        pots = calculate_pots(contributions, folded_ids)
        by_id = {p.player_id: p for p in players}
        seat_map = {p.player_id: (p.seat_index or 0) for p in players}

        hi_scores: dict[str, tuple[tuple[int, tuple[int, ...]], str, list[Card]]] = {}
        lo_scores: dict[str, tuple[tuple[int, tuple[int, ...]], str, list[Card]]] = {}
        for p in players:
            if p.player_id in folded_ids:
                continue
            hi_scores[p.player_id] = evaluate_exact_k_holdem_with_cards(p.hole_cards, community_cards, 2)
            lo_scores[p.player_id] = evaluate_best_omaha_low_27_with_cards(p.hole_cards, community_cards, 2)

        total_payouts: dict[str, int] = {}
        pot_results: list[dict[str, Any]] = []
        hi_stage_payouts: dict[str, int] = {}
        lo_stage_payouts: dict[str, int] = {}
        hi_stage_breakdown: list[dict[str, Any]] = []
        lo_stage_breakdown: list[dict[str, Any]] = []

        for idx, pot in enumerate(pots):
            eligible = [pid for pid in pot.eligible_player_ids if pid in hi_scores]
            if not eligible:
                continue

            best_hi = max(hi_scores[pid][0] for pid in eligible)
            hi_winners = [pid for pid in eligible if hi_scores[pid][0] == best_hi]

            best_lo = min(lo_scores[pid][0] for pid in eligible)
            lo_winners = [pid for pid in eligible if lo_scores[pid][0] == best_lo]

            payouts = distribute_split_pot(
                pot.amount, lo_winners, hi_winners, seat_map, dealer_seat, max_seats
            )
            for pid, amt in payouts.items():
                total_payouts[pid] = total_payouts.get(pid, 0) + amt

            half = pot.amount // 2
            odd = pot.amount % 2
            lo_share = half
            hi_share = half
            if odd:
                all_w = list(dict.fromkeys([*lo_winners, *hi_winners]))
                earliest = sort_by_left_of_dealer(all_w, seat_map, dealer_seat, max_seats)[0]
                if earliest in lo_winners:
                    lo_share += 1
                else:
                    hi_share += 1
            for pid, amt in distribute_chips_with_odd_rule(
                hi_share, hi_winners, seat_map, dealer_seat, max_seats
            ).items():
                hi_stage_payouts[pid] = hi_stage_payouts.get(pid, 0) + amt
            for pid, amt in distribute_chips_with_odd_rule(
                lo_share, lo_winners, seat_map, dealer_seat, max_seats
            ).items():
                lo_stage_payouts[pid] = lo_stage_payouts.get(pid, 0) + amt

            pot_name = "Main Pot" if idx == 0 else f"Side Pot {idx}"
            hi_stage_breakdown.append(
                {
                    "pot_name": pot_name,
                    "amount": hi_share,
                    "winners": hi_winners,
                    "desc": hi_scores[hi_winners[0]][1],
                }
            )
            lo_stage_breakdown.append(
                {
                    "pot_name": pot_name,
                    "amount": lo_share,
                    "winners": lo_winners,
                    "desc": lo_scores[lo_winners[0]][1],
                }
            )

            scooped = set(hi_winners) == set(lo_winners) and len(hi_winners) == 1
            pot_results.append(
                {
                    "pot_index": idx,
                    "name": pot_name,
                    "amount": pot.amount,
                    "tp_winners": lo_winners,
                    "he_winners": hi_winners,
                    "tp_desc": lo_scores[lo_winners[0]][1],
                    "he_desc": hi_scores[hi_winners[0]][1],
                    "scooped": scooped,
                    "payouts": payouts,
                    "winners": sorted(payouts.keys()),
                }
            )

        hi_all_winners = list(
            dict.fromkeys(pid for b in hi_stage_breakdown for pid in b["winners"])
        )
        lo_all_winners = list(
            dict.fromkeys(pid for b in lo_stage_breakdown for pid in b["winners"])
        )
        hi_winning_codes = list(
            dict.fromkeys(c.code for pid in hi_all_winners for c in hi_scores[pid][2])
        )
        lo_winning_codes = list(
            dict.fromkeys(c.code for pid in lo_all_winners for c in lo_scores[pid][2])
        )

        revealed_hands = {
            pid: {
                "cards": [c.to_dict() for c in by_id[pid].hole_cards],
                "holdem_desc": f"HI: {hi_scores[pid][1]} • LO: {lo_scores[pid][1]}",
            }
            for pid in hi_scores
        }

        all_winners = sorted(total_payouts.keys(), key=lambda pid: -total_payouts[pid])
        reveal_stages: list[dict[str, Any]] = []
        if pot_results:
            reveal_stages = [
                {
                    "stage_index": 0,
                    "key": "hi",
                    "title": "High Hand Pot",
                    "board_index": 0 if community_cards else None,
                    "winners": hi_all_winners,
                    "winning_desc": hi_stage_breakdown[0]["desc"],
                    "winning_card_codes": hi_winning_codes,
                    "payouts": hi_stage_payouts,
                    "pot_breakdown": hi_stage_breakdown,
                },
                {
                    "stage_index": 1,
                    "key": "lo",
                    "title": "Low (2-7) Hand Pot",
                    "board_index": 0 if community_cards else None,
                    "winners": lo_all_winners,
                    "winning_desc": lo_stage_breakdown[0]["desc"],
                    "winning_card_codes": lo_winning_codes,
                    "payouts": lo_stage_payouts,
                    "pot_breakdown": lo_stage_breakdown,
                },
            ]
        return {
            "mode": self.name,
            "pot_results": pot_results,
            "total_payouts": total_payouts,
            "winners": all_winners,
            "revealed_hands": revealed_hands,
            "reveal_stages": reveal_stages,
        }
