from typing import Any, Optional

from engine.deck import Card
from engine.holdem import TexasHoldemMode
from evaluators.holdem_eval import evaluate_5card
from rooms.models import Player, PlayerStatus, Room, RoomSettings


class FiveCardDrawMode(TexasHoldemMode):
    """5 Card Draw: Deal 5 -> Pre-Draw Bet -> Draw (0-5 swap) -> Post-Draw Bet -> Showdown."""

    name = "five_card_draw"
    label = "5 Card Draw"
    hole_card_count = 5
    community_card_count = 0
    max_players_limit = 5
    category = "draw"
    tag = "Max 5 Players"
    description = "Deal 5 cards, pre-draw bet, swap 0–5 cards for fresh cards, final bet. Locked if >5 players."

    def get_betting_rounds(self) -> list[str]:
        return ["predraw", "postdraw"]

    def deal_community(self, deck, round_name: str) -> list[Card]:
        return []

    def get_intermediate_phase(self, after_round: str) -> Optional[str]:
        if after_round == "predraw":
            return "draw"
        return None

    def get_intermediate_timer_seconds(self, settings: RoomSettings) -> int:
        return settings.draw_timer_seconds

    def _evaluate_player_hand_with_cards(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
        score, desc = evaluate_5card(hole_cards)
        return score, desc, list(hole_cards)

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        if len(player.hole_cards) != 5 or player.status == PlayerStatus.FOLDED:
            return None
        _, desc = evaluate_5card(player.hole_cards)
        return desc

    def handle_intermediate_action(
        self, room: Room, player_id: str, action_data: dict[str, Any]
    ) -> tuple[bool, str, dict[str, Any]]:
        player = room.players.get(player_id)
        if not player:
            return False, "Player not found", {}
        if player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
            return False, "Folded or inactive players cannot draw cards", {}
        if player.has_acted_intermediate:
            return False, "You have already completed your draw", {}
        if len(player.hole_cards) != 5:
            return False, "Player must hold 5 hole cards to draw", {}

        raw_indices = action_data.get("discard_indices", [])
        if not isinstance(raw_indices, list) or len(raw_indices) > 5:
            return False, "discard_indices must be a list of 0 to 5 card indices", {}
        if not all(isinstance(i, int) and not isinstance(i, bool) and 0 <= i < 5 for i in raw_indices):
            return False, "Card indices must be integers between 0 and 4", {}
        unique_indices = sorted(set(raw_indices))
        if len(unique_indices) != len(raw_indices):
            return False, "Duplicate card indices in draw request", {}

        if unique_indices:
            hand_state = room.hand_state
            if not hand_state or getattr(hand_state, "deck", None) is None:
                return False, "No active deck available for draw", {}
            replacements = hand_state.deck.draw(len(unique_indices))
            new_hand = list(player.hole_cards)
            for idx, new_card in zip(unique_indices, replacements):
                new_hand[idx] = new_card
            player.hole_cards = new_hand

        player.has_acted_intermediate = True
        return True, "", {
            "swapped_count": len(unique_indices),
            "cards": [c.to_dict() for c in player.hole_cards],
        }

    def handle_intermediate_timeout(self, room: Room) -> list[dict[str, Any]]:
        """Auto-stand pat (swap 0 cards) for timed-out players."""
        auto_events: list[dict[str, Any]] = []
        for player in room.seated_players():
            if player.status not in (PlayerStatus.SEATED, PlayerStatus.ALL_IN):
                continue
            if player.has_acted_intermediate or len(player.hole_cards) != 5:
                continue
            player.has_acted_intermediate = True
            auto_events.append(
                {
                    "player_id": player.player_id,
                    "swapped_count": 0,
                    "cards": [c.to_dict() for c in player.hole_cards],
                }
            )
        return auto_events
