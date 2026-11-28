from engine.seven77 import Seven77Mode


class Nine99Mode(Seven77Mode):
    """999 (3+2 Split): 5 hole cards partitioned into 3-card 999 target + 2-card Hold'em."""

    name = "nine99"
    label = "999 (3+2)"
    hole_card_count = 5
    category = "multimodes"
    tag = "Target 999"
    description = "5 hole cards split after River: 3 cards form closest number to 999 (A=1, 10/J/Q/K=0) + 2 Hold'em."
    target_number = 999
    _front_label = "999"

