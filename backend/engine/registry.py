from engine.base import GameMode
from engine.five_card_draw import FiveCardDrawMode
from engine.holdem import TexasHoldemMode
from engine.joker_holdem import JokerHoldemMode
from engine.omaha import OmahaMode
from engine.pineapple import CrazyPineappleMode
from engine.pokerpatti import PokerPattiMode
from engine.seven77 import Seven77Mode

_REGISTRY: dict[str, type[GameMode]] = {
    TexasHoldemMode.name: TexasHoldemMode,
    CrazyPineappleMode.name: CrazyPineappleMode,
    PokerPattiMode.name: PokerPattiMode,
    OmahaMode.name: OmahaMode,
    Seven77Mode.name: Seven77Mode,
    FiveCardDrawMode.name: FiveCardDrawMode,
    JokerHoldemMode.name: JokerHoldemMode,
}


def get_game_mode(name: str) -> GameMode:
    cls = _REGISTRY.get(name.strip().lower())
    if cls is None:
        raise ValueError(f"Unknown game mode: {name}")
    return cls()


def list_game_modes() -> list[dict[str, str]]:
    return [{"name": cls.name, "label": cls.label} for cls in _REGISTRY.values()]

