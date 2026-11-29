from typing import Any, Optional

from engine.base import GameMode
from engine.deck import Card, Deck
from engine.pot import (
    calculate_pots,
    distribute_chips_with_odd_rule,
    distribute_split_pot,
    sort_by_left_of_dealer,
)
from evaluators.holdem_eval import evaluate_best_holdem, evaluate_best_holdem_with_cards
from evaluators.teenpatti_eval import evaluate_teenpatti
from rooms.models import Player, PlayerStatus, Room, RoomSettings


class PokerPattiMode(GameMode):
    """PokerPatti: 5 hole cards, partition into 3 Teen Patti + 2 Hold'em after final bet."""

    name = "pokerpatti"
    label = "PokerPatti 3+2"
    hole_card_count = 5
    category = "multimodes"
    tag = "VIP Special"
    description = "5 hole cards split after final bet into 3 Teen Patti + 2 Hold'em. Splits pots 50/50."
    _front_label = "TP"

    def _evaluate_front_3card(
        self, cards: list[Card]
    ) -> tuple[tuple[int, tuple[float | int, ...]], str]:
        return evaluate_teenpatti(cards)

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        if len(player.tp_hand) == 3 and len(player.he_hand) == 2:
            _, front_desc = self._evaluate_front_3card(player.tp_hand)
            _, he_desc = evaluate_best_holdem(player.he_hand, community_cards)
            return f"{self._front_label}: {front_desc} • HE: {he_desc}"
        return "5 Cards • Partition after River"

    def deal_hole_cards(self, players: list[Player], deck: Deck) -> dict[str, list[Card]]:
        dealt: dict[str, list[Card]] = {}
        for p in players:
            cards = deck.draw(self.hole_card_count)
            p.hole_cards = cards
            dealt[p.player_id] = cards
        return dealt

    def get_intermediate_phase(self, after_round: str) -> Optional[str]:
        # Partition occurs after the final (River) betting round, just before card reveal
        if after_round == "river":
            return "partition"
        return None

    def get_intermediate_timer_seconds(self, settings: RoomSettings) -> int:
        return settings.partition_timer_seconds

    def _extract_partition(
        self, player: Player, action_data: dict[str, Any]
    ) -> tuple[bool, str, list[int], list[int]]:
        tp_indices = action_data.get("tp_indices")
        he_indices = action_data.get("he_indices")
        if (
            not isinstance(tp_indices, list)
            or not isinstance(he_indices, list)
            or len(tp_indices) != 3
            or len(he_indices) != 2
        ):
            return False, "Must assign 3 cards to Teen Patti and 2 cards to Hold'em", [], []

        if not all(isinstance(i, int) and not isinstance(i, bool) for i in (*tp_indices, *he_indices)):
            return False, "Card indices must be integers", [], []

        combined = [*tp_indices, *he_indices]
        if sorted(combined) != [0, 1, 2, 3, 4]:
            return False, "Partition must use each of the 5 hole cards exactly once", [], []

        return True, "", tp_indices, he_indices

    def save_partition_draft(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> bool:
        """Persist the player's current in-progress 3+2 arrangement for timeout fallback."""
        player = room.players.get(player_id)
        if not player or player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False
        if player.has_acted_intermediate or len(player.hole_cards) != 5:
            return False
        ok, _, tp_indices, he_indices = self._extract_partition(player, action_data)
        if not ok:
            return False
        player.tp_hand = [player.hole_cards[i] for i in tp_indices]
        player.he_hand = [player.hole_cards[i] for i in he_indices]
        return True

    def handle_intermediate_action(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> tuple[bool, str, dict[str, Any]]:
        player = room.players.get(player_id)
        if not player:
            return False, "Player not found", {}
        if player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False, "Folded or inactive players cannot partition", {}
        if player.has_acted_intermediate:
            return False, "You have already submitted your 3+2 partition", {}
        if len(player.hole_cards) != 5:
            return False, "Player must hold 5 hole cards to partition", {}

        ok, err, tp_indices, he_indices = self._extract_partition(player, action_data)
        if not ok:
            return False, err, {}

        player.tp_hand = [player.hole_cards[i] for i in tp_indices]
        player.he_hand = [player.hole_cards[i] for i in he_indices]
        player.has_acted_intermediate = True
        return True, "", {
            "tp_hand": [c.to_dict() for c in player.tp_hand],
            "he_hand": [c.to_dict() for c in player.he_hand],
        }

    def handle_intermediate_timeout(self, room: Room) -> list[dict[str, Any]]:
        """Keep any arranged draft; otherwise auto-assign first 3 + last 2 dealt cards."""
        auto_events: list[dict[str, Any]] = []
        for player in room.seated_players():
            if player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
                continue
            if player.has_acted_intermediate or len(player.hole_cards) != 5:
                continue

            if len(player.tp_hand) != 3 or len(player.he_hand) != 2:
                player.tp_hand = list(player.hole_cards[:3])
                player.he_hand = list(player.hole_cards[3:5])
            player.has_acted_intermediate = True
            auto_events.append(
                {
                    "player_id": player.player_id,
                    "tp_hand": [c.to_dict() for c in player.tp_hand],
                    "he_hand": [c.to_dict() for c in player.he_hand],
                }
            )
        return auto_events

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

        tp_scores: dict[str, tuple[tuple[int, tuple[float | int, ...]], str]] = {}
        he_scores: dict[str, tuple[tuple[int, tuple[int, ...]], str]] = {}
        he_best_cards: dict[str, list[Card]] = {}

        for p in players:
            if p.player_id in folded_ids:
                continue
            tp_cards = p.tp_hand if len(p.tp_hand) == 3 else list(p.hole_cards[:3])
            he_cards = p.he_hand if len(p.he_hand) == 2 else list(p.hole_cards[3:5])
            p.tp_hand = tp_cards
            p.he_hand = he_cards
            tp_scores[p.player_id] = self._evaluate_front_3card(tp_cards)
            score, desc, best_5 = evaluate_best_holdem_with_cards(he_cards, community_cards)
            he_scores[p.player_id] = (score, desc)
            he_best_cards[p.player_id] = best_5

        total_payouts: dict[str, int] = {}
        pot_results: list[dict[str, Any]] = []
        he_stage_payouts: dict[str, int] = {}
        tp_stage_payouts: dict[str, int] = {}
        he_stage_breakdown: list[dict[str, Any]] = []
        tp_stage_breakdown: list[dict[str, Any]] = []

        for idx, pot in enumerate(pots):
            eligible = [pid for pid in pot.eligible_player_ids if pid in tp_scores and pid in he_scores]
            if not eligible:
                continue

            best_tp = max(tp_scores[pid][0] for pid in eligible)
            tp_winners = [pid for pid in eligible if tp_scores[pid][0] == best_tp]

            best_he = max(he_scores[pid][0] for pid in eligible)
            he_winners = [pid for pid in eligible if he_scores[pid][0] == best_he]

            payouts = distribute_split_pot(
                pot.amount, tp_winners, he_winners, seat_map, dealer_seat, max_seats
            )
            for pid, amt in payouts.items():
                total_payouts[pid] = total_payouts.get(pid, 0) + amt

            half = pot.amount // 2
            odd = pot.amount % 2
            tp_share = half
            he_share = half
            if odd:
                all_w = list(dict.fromkeys([*tp_winners, *he_winners]))
                earliest = sort_by_left_of_dealer(all_w, seat_map, dealer_seat, max_seats)[0]
                if earliest in tp_winners:
                    tp_share += 1
                else:
                    he_share += 1
            for pid, amt in distribute_chips_with_odd_rule(
                he_share, he_winners, seat_map, dealer_seat, max_seats
            ).items():
                he_stage_payouts[pid] = he_stage_payouts.get(pid, 0) + amt
            for pid, amt in distribute_chips_with_odd_rule(
                tp_share, tp_winners, seat_map, dealer_seat, max_seats
            ).items():
                tp_stage_payouts[pid] = tp_stage_payouts.get(pid, 0) + amt

            pot_name = "Main Pot" if idx == 0 else f"Side Pot {idx}"
            he_stage_breakdown.append(
                {
                    "pot_name": pot_name,
                    "amount": he_share,
                    "winners": he_winners,
                    "desc": he_scores[he_winners[0]][1],
                }
            )
            tp_stage_breakdown.append(
                {
                    "pot_name": pot_name,
                    "amount": tp_share,
                    "winners": tp_winners,
                    "desc": tp_scores[tp_winners[0]][1],
                }
            )

            scooped = set(tp_winners) == set(he_winners) and len(tp_winners) == 1
            pot_results.append(
                {
                    "pot_index": idx,
                    "name": pot_name,
                    "amount": pot.amount,
                    "tp_winners": tp_winners,
                    "he_winners": he_winners,
                    "tp_desc": tp_scores[tp_winners[0]][1],
                    "he_desc": he_scores[he_winners[0]][1],
                    "scooped": scooped,
                    "payouts": payouts,
                    "winners": sorted(payouts.keys()),
                }
            )

        he_all_winners = list(
            dict.fromkeys(pid for b in he_stage_breakdown for pid in b["winners"])
        )
        tp_all_winners = list(
            dict.fromkeys(pid for b in tp_stage_breakdown for pid in b["winners"])
        )
        he_winning_codes = list(
            dict.fromkeys(
                c.code for pid in he_all_winners for c in he_best_cards.get(pid, [])
            )
        )
        tp_winning_codes = list(
            dict.fromkeys(
                c.code for pid in tp_all_winners for c in by_id[pid].tp_hand
            )
        )

        front_title = (
            "Teen Patti Pot"
            if self._front_label == "TP"
            else f"{self._front_label} Target Pot"
        )
        reveal_stages: list[dict[str, Any]] = []
        if pot_results:
            reveal_stages = [
                {
                    "stage_index": 0,
                    "key": "he",
                    "title": "Hold'em Pot",
                    "board_index": 0,
                    "winners": he_all_winners,
                    "winning_desc": he_stage_breakdown[0]["desc"],
                    "winning_card_codes": he_winning_codes,
                    "payouts": he_stage_payouts,
                    "pot_breakdown": he_stage_breakdown,
                },
                {
                    "stage_index": 1,
                    "key": "tp",
                    "title": front_title,
                    "board_index": None,
                    "winners": tp_all_winners,
                    "winning_desc": tp_stage_breakdown[0]["desc"],
                    "winning_card_codes": tp_winning_codes,
                    "payouts": tp_stage_payouts,
                    "pot_breakdown": tp_stage_breakdown,
                },
            ]

        revealed_hands = {
            pid: {
                "cards": [c.to_dict() for c in by_id[pid].hole_cards],
                "tp_hand": [c.to_dict() for c in by_id[pid].tp_hand],
                "he_hand": [c.to_dict() for c in by_id[pid].he_hand],
                "tp_desc": tp_scores[pid][1],
                "he_desc": he_scores[pid][1],
            }
            for pid in tp_scores
        }

        all_winners = sorted(total_payouts.keys(), key=lambda pid: -total_payouts[pid])
        return {
            "mode": self.name,
            "pot_results": pot_results,
            "total_payouts": total_payouts,
            "winners": all_winners,
            "revealed_hands": revealed_hands,
            "reveal_stages": reveal_stages,
        }

