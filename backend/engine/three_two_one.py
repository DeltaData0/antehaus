from typing import Any, Optional

from engine.base import GameMode
from engine.deck import Card, Deck
from engine.pot import (
    calculate_pots,
    distribute_chips_with_odd_rule,
    distribute_multi_board_pot,
    sort_by_left_of_dealer,
)
from evaluators.omaha_eval import evaluate_exact_k_holdem, evaluate_exact_k_holdem_with_cards
from rooms.models import Player, PlayerStatus, Room, RoomSettings


class ThreeTwoOneMode(GameMode):
    """3-2-1 Split Pot: 6 hole cards + 3 boards; partition 3+2+1 after River (max 6 players)."""

    name = "three_two_one"
    label = "3-2-1 Split"
    hole_card_count = 6
    board_count = 3
    max_players_limit = 6
    category = "holdem"
    tag = "6 Cards • 3 Boards"
    description = "6 hole cards & 3 boards. Partition after River into 3 cards (Board 1: 3+2), 2 cards (Board 2: 2+3), and 1 card (Board 3: 1+4)."

    def deal_hole_cards(self, players: list[Player], deck: Deck) -> dict[str, list[Card]]:
        dealt: dict[str, list[Card]] = {}
        for p in players:
            cards = deck.draw(self.hole_card_count)
            p.hole_cards = cards
            dealt[p.player_id] = cards
        return dealt

    def get_intermediate_phase(self, after_round: str) -> Optional[str]:
        if after_round == "river":
            return "partition"
        return None

    def get_intermediate_timer_seconds(self, settings: RoomSettings) -> int:
        return settings.partition_timer_seconds

    def hero_hint_boards(self, player: Player, community_boards: list[list[Card]]) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        if len(player.split_hands) == 3 and [len(g) for g in player.split_hands] == [3, 2, 1]:
            parts = []
            for idx, (grp, exact_h) in enumerate(zip(player.split_hands, (3, 2, 1))):
                board = community_boards[idx] if idx < len(community_boards) else []
                _, desc = evaluate_exact_k_holdem(grp, board, exact_hole=exact_h)
                parts.append(f"B{idx + 1}: {desc}")
            return " • ".join(parts)
        return "6 Cards • Partition 3+2+1 after River"

    def _extract_groups(
        self, player: Player, action_data: dict[str, Any]
    ) -> tuple[bool, str, list[list[int]]]:
        groups = action_data.get("groups")
        if (
            not isinstance(groups, list)
            or len(groups) != 3
            or not all(isinstance(g, list) for g in groups)
            or [len(g) for g in groups] != [3, 2, 1]
        ):
            return False, "Must assign groups of 3, 2, and 1 cards", []
        flat = [i for g in groups for i in g]
        if not all(isinstance(i, int) and not isinstance(i, bool) for i in flat):
            return False, "Card indices must be integers", []
        if sorted(flat) != [0, 1, 2, 3, 4, 5]:
            return False, "Partition must use each of the 6 hole cards exactly once", []
        return True, "", groups

    def save_partition_draft(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> bool:
        player = room.players.get(player_id)
        if not player or player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False
        if player.has_acted_intermediate or len(player.hole_cards) != 6:
            return False
        ok, _, groups = self._extract_groups(player, action_data)
        if not ok:
            return False
        player.split_hands = [[player.hole_cards[i] for i in g] for g in groups]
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
            return False, "You have already submitted your 3+2+1 partition", {}
        if len(player.hole_cards) != 6:
            return False, "Player must hold 6 hole cards to partition", {}

        ok, err, groups = self._extract_groups(player, action_data)
        if not ok:
            return False, err, {}

        player.split_hands = [[player.hole_cards[i] for i in g] for g in groups]
        player.has_acted_intermediate = True
        return True, "", {
            "split_hands": [[c.to_dict() for c in grp] for grp in player.split_hands]
        }

    def handle_intermediate_timeout(self, room: Room) -> list[dict[str, Any]]:
        auto_events: list[dict[str, Any]] = []
        for player in room.seated_players():
            if player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
                continue
            if player.has_acted_intermediate or len(player.hole_cards) != 6:
                continue
            if len(player.split_hands) != 3 or [len(g) for g in player.split_hands] != [3, 2, 1]:
                player.split_hands = [
                    list(player.hole_cards[:3]),
                    list(player.hole_cards[3:5]),
                    list(player.hole_cards[5:6]),
                ]
            player.has_acted_intermediate = True
            auto_events.append(
                {
                    "player_id": player.player_id,
                    "split_hands": [[c.to_dict() for c in grp] for grp in player.split_hands],
                }
            )
        return auto_events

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

        boards = [
            community_boards[i] if i < len(community_boards) else []
            for i in range(3)
        ]
        b_scores: list[dict[str, tuple[tuple[int, tuple[int, ...]], str]]] = [{}, {}, {}]
        b_best_cards: list[dict[str, list[Card]]] = [{}, {}, {}]
        for p in players:
            if p.player_id in folded_ids:
                continue
            if len(p.split_hands) != 3 or [len(g) for g in p.split_hands] != [3, 2, 1]:
                p.split_hands = [
                    list(p.hole_cards[:3]),
                    list(p.hole_cards[3:5]),
                    list(p.hole_cards[5:6]),
                ]
            for bi, exact_h in enumerate((3, 2, 1)):
                score, desc, best_5 = evaluate_exact_k_holdem_with_cards(
                    p.split_hands[bi], boards[bi], exact_hole=exact_h
                )
                b_scores[bi][p.player_id] = (score, desc)
                b_best_cards[bi][p.player_id] = best_5

        total_payouts: dict[str, int] = {}
        pot_results: list[dict[str, Any]] = []
        stage_payouts: list[dict[str, int]] = [{}, {}, {}]
        stage_breakdowns: list[list[dict[str, Any]]] = [[], [], []]

        for idx, pot in enumerate(pots):
            eligible = [pid for pid in pot.eligible_player_ids if pid in b_scores[0]]
            if not eligible:
                continue

            board_winners: list[list[str]] = []
            board_descs: list[str] = []
            for bi in range(3):
                best = max(b_scores[bi][pid][0] for pid in eligible)
                ws = [pid for pid in eligible if b_scores[bi][pid][0] == best]
                board_winners.append(ws)
                board_descs.append(b_scores[bi][ws[0]][1])

            payouts = distribute_multi_board_pot(
                pot.amount, board_winners, seat_map, dealer_seat, max_seats
            )
            for pid, amt in payouts.items():
                total_payouts[pid] = total_payouts.get(pid, 0) + amt

            base = pot.amount // 3
            rem = pot.amount % 3
            extra_boards = set(
                sorted(
                    range(3),
                    key=lambda bi: (
                        (seat_map[sort_by_left_of_dealer(board_winners[bi], seat_map, dealer_seat, max_seats)[0]] - dealer_seat - 1)
                        % max_seats,
                        bi,
                    ),
                )[:rem]
            )
            pot_name = "Main Pot" if idx == 0 else f"Side Pot {idx}"
            for bi in range(3):
                share = base + (1 if bi in extra_boards else 0)
                for pid, amt in distribute_chips_with_odd_rule(
                    share, board_winners[bi], seat_map, dealer_seat, max_seats
                ).items():
                    stage_payouts[bi][pid] = stage_payouts[bi].get(pid, 0) + amt
                stage_breakdowns[bi].append(
                    {
                        "pot_name": pot_name,
                        "amount": share,
                        "winners": board_winners[bi],
                        "desc": board_descs[bi],
                    }
                )

            pot_results.append(
                {
                    "pot_index": idx,
                    "name": pot_name,
                    "amount": pot.amount,
                    "board_winners": board_winners,
                    "board_descs": board_descs,
                    "payouts": payouts,
                    "winners": sorted(payouts.keys()),
                }
            )

        reveal_stages: list[dict[str, Any]] = []
        if pot_results:
            for bi, exact_h in enumerate((3, 2, 1)):
                ws = list(
                    dict.fromkeys(pid for b in stage_breakdowns[bi] for pid in b["winners"])
                )
                winning_codes = list(
                    dict.fromkeys(
                        c.code for pid in ws for c in b_best_cards[bi].get(pid, [])
                    )
                )
                reveal_stages.append(
                    {
                        "stage_index": bi,
                        "key": f"b{bi + 1}",
                        "title": f"Board {bi + 1} ({exact_h}+{5 - exact_h})",
                        "board_index": bi,
                        "winners": ws,
                        "winning_desc": stage_breakdowns[bi][0]["desc"],
                        "winning_card_codes": winning_codes,
                        "payouts": stage_payouts[bi],
                        "pot_breakdown": stage_breakdowns[bi],
                    }
                )

        revealed_hands = {
            pid: {
                "cards": [c.to_dict() for c in by_id[pid].hole_cards],
                "split_hands": [[c.to_dict() for c in grp] for grp in by_id[pid].split_hands],
                "holdem_desc": f"B1: {b_scores[0][pid][1]} • B2: {b_scores[1][pid][1]} • B3: {b_scores[2][pid][1]}",
            }
            for pid in b_scores[0]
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

    def evaluate_showdown(
        self,
        players: list[Player],
        community_cards: list[Card],
        contributions: dict[str, int],
        folded_ids: set[str],
        dealer_seat: int,
        max_seats: int = 8,
    ) -> dict[str, Any]:
        return self.evaluate_multi_board_showdown(
            players, [community_cards], contributions, folded_ids, dealer_seat, max_seats
        )

