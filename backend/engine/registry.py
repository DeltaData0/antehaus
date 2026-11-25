from engine.base import GameMode
from engine.holdem import TexasHoldemMode
from engine.pineapple import CrazyPineappleMode
from engine.pokerpatti import PokerPattiMode

_REGISTRY: dict[str, type[GameMode]] = {
    TexasHoldemMode.name: TexasHoldemMode,
    CrazyPineappleMode.name: CrazyPineappleMode,
    PokerPattiMode.name: PokerPattiMode,
}


def get_game_mode(name: str) -> GameMode:
    cls = _REGISTRY.get(name.strip().lower())
    if cls is None:
        raise ValueError(f"Unknown game mode: {name}")
    return cls()


def list_game_modes() -> list[dict[str, str]]:
    return [{"name": cls.name, "label": cls.label} for cls in _REGISTRY.values()]

