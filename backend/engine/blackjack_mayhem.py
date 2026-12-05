from typing import Any, Optional

from engine.deck import Card
from engine.omaha import OmahaMode
from evaluators.blackjack_eval import evaluate_blackjack_hand
from evaluators.omaha_eval import evaluate_exact_k_holdem_with_cards
from rooms.models import Player, PlayerStatus, RoomSettings


class BlackjackMayhemMode(OmahaMode):
    """Blackjack Mayhem: Deal 2, preflop bet, Blackjack Hit/Stand (hit 21 = BB bounty), then Flop+ with exact 2+3."""

    name = "blackjack_mayhem"
    label = "Blackjack Mayhem"
    hole_card_count = 2
    max_players_limit = 6
    category = "special"
    tag = "Hit 21 + 2+3 Exact"
    description = (
        "Deal 2, bet preflop, then Hit/Stand in Blackjack (>21 busts/folds; 21 wins BB bounty from every hand player). "
        "Flop–River follow; showdown must use exact 2 hole + 3 board cards (Max 6 players)."
    )

    def get_intermediate_phase(self, after_round: str) -> Optional[str]:
        if after_round == "preflop":
            return "blackjack_hit"
        return None

    def get_intermediate_timer_seconds(self, settings: RoomSettings) -> int:
        return settings.turn_timer_seconds

    def hero_hint(self, player: Player, community_cards: list[Card]) -> Optional[str]:
        if not player.hole_cards or player.status == PlayerStatus.FOLDED:
            return None
        if len(community_cards) < 3:
            _, total, desc = evaluate_blackjack_hand(player.hole_cards)
            return f"Blackjack: {desc}"
        _, desc, _ = evaluate_exact_k_holdem_with_cards(player.hole_cards, community_cards, 2)
        return desc
