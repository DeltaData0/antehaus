from typing import Any, Optional

from engine.deck import Card
from engine.holdem import TexasHoldemMode
from engine.pot import calculate_pots, distribute_multi_board_pot
from evaluators.holdem_eval import evaluate_best_holdem, evaluate_best_holdem_with_cards
from rooms.models import Player, PlayerStatus


class DoublePotMode(TexasHoldemMode):
    """Double Pot Hold'em: 2 hole cards, 2 simultaneous community boards, 50/50 split pot."""

    name = "double_pot"
    label = "Double Pot"
    hole_card_count = 2
    board_count = 2
    category = "holdem"
    tag = "2 Boards • Split"
    description = "2 hole cards with 2 simultaneous community boards. Pots split 50/50 between Board 1 and Board 2 winners."

    def hero_hint_boards(self, player: Player, community_boards: list[list[Card]]) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        if len(community_boards) < 2:
            return self.hero_hint(player, community_boards[0] if community_boards else [])
        _, d1 = evaluate_best_holdem(player.hole_cards, community_boards[0])
        _, d2 = evaluate_best_holdem(player.hole_cards, community_boards[1])
        return f"B1: {d1} • B2: {d2}"

    def evaluate_multi_board_showdown(
        self,
        players: list[Player],
        community_boards: list[list[Card]],
        contributions: dict[str, int],
        folded_ids: set[str],
        dealer_seat: int,
        max_seats: int = 8,
    ) -> dict[str, Any]:
        pots = calculate_pots(contributions, folded_ids)
        by_id = {p.player_id: p for p in players}
        seat_map = {p.player_id: (p.seat_index or 0) for p in players}

        board1 = community_boards[0] if len(community_boards) > 0 else []
        board2 = community_boards[1] if len(community_boards) > 1 else []

        b_scores: list[dict[str, tuple[tuple[int, tuple[int, ...]], str, list[Card]]]] = [{}, {}]
        for p in players:
            if p.player_id not in folded_ids:
                b_scores[0][p.player_id] = evaluate_best_holdem_with_cards(p.hole_cards, board1)
                b_scores[1][p.player_id] = evaluate_best_holdem_with_cards(p.hole_cards, board2)

        total_payouts: dict[str, int] = {}
        pot_results: list[dict[str, Any]] = []
        winning_codes: set[str] = set()

        for idx, pot in enumerate(pots):
            eligible = [pid for pid in pot.eligible_player_ids if pid in b_scores[0]]
            if not eligible:
                continue

            board_winners: list[list[str]] = []
            board_descs: list[str] = []
            for bi in range(2):
                best = max(b_scores[bi][pid][0] for pid in eligible)
                ws = [pid for pid in eligible if b_scores[bi][pid][0] == best]
                board_winners.append(ws)
                board_descs.append(b_scores[bi][ws[0]][1])
                for w in ws:
                    winning_codes.update(c.code for c in b_scores[bi][w][2])

            payouts = distribute_multi_board_pot(
                pot.amount, board_winners, seat_map, dealer_seat, max_seats
            )
            for pid, amt in payouts.items():
                total_payouts[pid] = total_payouts.get(pid, 0) + amt

            pot_results.append(
                {
                    "pot_index": idx,
                    "name": "Main Pot" if idx == 0 else f"Side Pot {idx}",
                    "amount": pot.amount,
                    "board_winners": board_winners,
                    "board_descs": board_descs,
                    "payouts": payouts,
                    "winners": sorted(payouts.keys()),
                }
            )

        revealed_hands = {
            pid: {
                "cards": [c.to_dict() for c in by_id[pid].hole_cards],
                "holdem_desc": f"B1: {b_scores[0][pid][1]} • B2: {b_scores[1][pid][1]}",
            }
            for pid in b_scores[0]
        }

        all_winners = sorted(total_payouts.keys(), key=lambda pid: -total_payouts[pid])
        reveal_stages = [
            {
                "stage_index": 0,
                "pot_type": "double_pot",
                "title": self.label,
                "board_index": None,
                "winners": all_winners,
                "winning_desc": " / ".join(pot_results[0]["board_descs"]) if pot_results else "",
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

