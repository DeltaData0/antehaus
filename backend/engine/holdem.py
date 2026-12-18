from typing import Any, Optional

from engine.base import GameMode
from engine.deck import Card, Deck
from engine.pot import calculate_pots, distribute_chips_with_odd_rule
from evaluators.holdem_eval import evaluate_best_holdem_with_cards
from rooms.models import Player, PlayerStatus, Room


class TexasHoldemMode(GameMode):
    """Standard 2-card No-Limit Texas Hold'em."""

    name = "holdem"
    label = "Texas Hold'em"
    hole_card_count = 2
    category = "holdem"
    tag = "Classic 2-Card"
    description = "2 hole cards dealt, 5 community board cards. Best 5-card combination wins the pot."

    def _evaluate_player_hand_with_cards(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
        return evaluate_best_holdem_with_cards(hole_cards, community_cards)

    def _evaluate_player_hand(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str]:
        score, desc, _ = self._evaluate_player_hand_with_cards(hole_cards, community_cards)
        return score, desc

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        _, desc = self._evaluate_player_hand(player.hole_cards, community_cards)
        return desc

    def deal_hole_cards(self, players: list[Player], deck: Deck) -> dict[str, list[Card]]:
        dealt: dict[str, list[Card]] = {}
        for p in players:
            cards = deck.draw(self.hole_card_count)
            p.hole_cards = cards
            dealt[p.player_id] = cards
        return dealt

    def handle_intermediate_action(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> tuple[bool, str, dict[str, Any]]:
        return False, f"{self.label} has no intermediate phase", {}

    def handle_intermediate_timeout(self, room: Room) -> list[dict[str, Any]]:
        return []

    def evaluate_showdown(
        self,
        players: list[Player],
        community_cards: list[Card],
        contributions: dict[str, int],
        folded_ids: set[str],
        dealer_seat: int,
        max_seats: int = 8,
        bonus_pot: int = 0,
    ) -> dict[str, Any]:
        pots = calculate_pots(contributions, folded_ids, bonus_pot=bonus_pot)
        by_id = {p.player_id: p for p in players}
        seat_map = {p.player_id: (p.seat_index or 0) for p in players}

        scores: dict[str, tuple[tuple[int, tuple[int, ...]], str, list[Card]]] = {}
        for p in players:
            if p.player_id not in folded_ids:
                scores[p.player_id] = self._evaluate_player_hand_with_cards(p.hole_cards, community_cards)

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

