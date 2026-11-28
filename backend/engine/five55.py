from engine.seven77 import Seven77Mode


class Five55Mode(Seven77Mode):
    """555 (3+2 Split): 5 hole cards partitioned into 3-card 555 target + 2-card Hold'em."""

    name = "five55"
    label = "555 (3+2)"
    hole_card_count = 5
    category = "multimodes"
    tag = "Target 555"
    description = "5 hole cards split after River: 3 cards form closest number to 555 (A=1, 10/J/Q/K=0) + 2 Hold'em."
    target_number = 555
    _front_label = "555"

