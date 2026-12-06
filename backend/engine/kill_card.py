from engine.holdem import TexasHoldemMode


class KillCardMode(TexasHoldemMode):
    """Kill Card: Dealer picks 1 of 13 ranks before deal; winning while holding it pays 1 BB from everyone."""

    name = "kill_card"
    label = "Kill Card"
    hole_card_count = 2
    max_players_limit = 8
    category = "special"
    tag = "Dealer Kill Rank + 1BB Bounty"
    description = (
        "Standard Hold'em, but before cards are dealt the Dealer picks 1 of the 13 ranks (2–A) as the Kill Card. "
        "Whoever wins the pot (at showdown or by making everyone fold) while holding that rank collects a 1 BB bounty from every dealt player."
    )
