from typing import Optional

from engine.holdem import TexasHoldemMode
from rooms.models import RoomSettings


class RouletteFlopMode(TexasHoldemMode):
    """Roulette Flop: Hold'em with blind pre-flop 4-suit prediction and 1.5s Flop card reveals."""

    name = "roulette_flop"
    label = "Roulette Flop"
    hole_card_count = 2
    max_players_limit = 8
    category = "special"
    tag = "Suit Roulette + 3-Flush Win"
    description = (
        "Deal 2 and bet preflop. Active players blindly lock in 1 of 4 suits before the Flop reveals 1 card every 1.5s: "
        "0 matches = pay 1 BB into pot & autofold; 1 match = safe; 2 matches = +1 BB bounty from every other suit picker; "
        "3 matching suits = win the entire pot immediately."
    )

    def get_intermediate_phase(self, after_round: str) -> Optional[str]:
        if after_round == "preflop":
            return "roulette_suit"
        return None

    def get_intermediate_timer_seconds(self, settings: RoomSettings) -> int:
        return settings.discard_timer_seconds
