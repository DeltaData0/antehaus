from engine.base import GameMode
from engine.blackjack_mayhem import BlackjackMayhemMode
from engine.deuce_wild_draw import DeuceWildDrawMode
from engine.double_pot import DoublePotMode
from engine.elevator import ElevatorMode
from engine.five55 import Five55Mode
from engine.five_card_draw import FiveCardDrawMode
from engine.good_bad_ugly import GoodBadUglyMode
from engine.haunted_holdem import HauntedHoldemMode
from engine.hilo_holdem import HiLoHoldemMode
from engine.hilo_omaha import HiLoOmahaMode
from engine.holdem import TexasHoldemMode
from engine.joker_holdem import JokerHoldemMode
from engine.kill_card import KillCardMode
from engine.mega_draft import MegaDraftMode
from engine.nine99 import Nine99Mode
from engine.omaha import OmahaMode
from engine.pineapple import CrazyPineappleMode
from engine.poker21 import Poker21Mode
from engine.pokerpatti import PokerPattiMode
from engine.roulette_flop import RouletteFlopMode
from engine.seven77 import Seven77Mode
from engine.seven_card_double import SevenCardDoubleMode
from engine.three_two_one import ThreeTwoOneMode
from engine.tictactoe import TicTacToeMode

MODE_CATEGORIES: list[dict[str, str]] = [
    {"id": "all", "label": "All"},
    {"id": "holdem", "label": "Hold'em"},
    {"id": "omaha", "label": "Omaha"},
    {"id": "wilds", "label": "Wilds"},
    {"id": "multimodes", "label": "Multi-Modes"},
    {"id": "draw", "label": "Draw"},
    {"id": "special", "label": "Special"},
]

_REGISTRY: dict[str, type[GameMode]] = {
    TexasHoldemMode.name: TexasHoldemMode,
    ElevatorMode.name: ElevatorMode,
    HauntedHoldemMode.name: HauntedHoldemMode,
    TicTacToeMode.name: TicTacToeMode,
    DoublePotMode.name: DoublePotMode,
    ThreeTwoOneMode.name: ThreeTwoOneMode,
    SevenCardDoubleMode.name: SevenCardDoubleMode,
    HiLoHoldemMode.name: HiLoHoldemMode,
    OmahaMode.name: OmahaMode,
    CrazyPineappleMode.name: CrazyPineappleMode,
    HiLoOmahaMode.name: HiLoOmahaMode,
    JokerHoldemMode.name: JokerHoldemMode,
    PokerPattiMode.name: PokerPattiMode,
    Poker21Mode.name: Poker21Mode,
    Five55Mode.name: Five55Mode,
    Seven77Mode.name: Seven77Mode,
    Nine99Mode.name: Nine99Mode,
    FiveCardDrawMode.name: FiveCardDrawMode,
    DeuceWildDrawMode.name: DeuceWildDrawMode,
    BlackjackMayhemMode.name: BlackjackMayhemMode,
    RouletteFlopMode.name: RouletteFlopMode,
    KillCardMode.name: KillCardMode,
    GoodBadUglyMode.name: GoodBadUglyMode,
    MegaDraftMode.name: MegaDraftMode,
}


def get_game_mode(name: str) -> GameMode:
    cls = _REGISTRY.get(name.strip().lower())
    if cls is None:
        raise ValueError(f"Unknown game mode: {name}")
    return cls()


def list_categories() -> list[dict[str, str]]:
    return [dict(c) for c in MODE_CATEGORIES]


def list_game_modes() -> list[dict]:
    return [
        {
            "name": cls.name,
            "label": cls.label,
            "category": cls.category,
            "tag": cls.tag,
            "description": cls.description,
            "max_players_limit": cls.max_players_limit,
        }
        for cls in _REGISTRY.values()
    ]


def eligible_modes_for(category: str = "all", player_count: int = 2) -> list[type[GameMode]]:
    """Return mode classes matching `category` and valid for `player_count` players."""
    cat = (category or "all").strip().lower()
    matches = [
        cls
        for cls in _REGISTRY.values()
        if (cat == "all" or cls.category == cat)
        and (cls.max_players_limit is None or player_count <= cls.max_players_limit)
    ]
    if matches:
        return matches
    return [
        cls
        for cls in _REGISTRY.values()
        if cls.max_players_limit is None or player_count <= cls.max_players_limit
    ]
