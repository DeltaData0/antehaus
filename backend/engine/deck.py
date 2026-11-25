from dataclasses import dataclass
import secrets
from typing import Literal

Suit = Literal["s", "h", "d", "c"]

RANK_NAMES = {
    2: "2",
    3: "3",
    4: "4",
    5: "5",
    6: "6",
    7: "7",
    8: "8",
    9: "9",
    10: "T",
    11: "J",
    12: "Q",
    13: "K",
    14: "A",
}

SUIT_SYMBOLS = {"s": "♠", "h": "♥", "d": "♦", "c": "♣"}
SUIT_ORDER = {"c": 0, "d": 1, "h": 2, "s": 3}

_sys_rand = secrets.SystemRandom()


@dataclass(frozen=True)
class Card:
    """Immutable playing card with rank (2-14, 14=Ace) and suit ('s','h','d','c')."""

    rank: int
    suit: Suit

    @property
    def code(self) -> str:
        return f"{RANK_NAMES[self.rank]}{self.suit}"

    @property
    def label(self) -> str:
        rank_lbl = "10" if self.rank == 10 else RANK_NAMES[self.rank]
        return f"{rank_lbl}{SUIT_SYMBOLS[self.suit]}"

    def to_dict(self) -> dict:
        return {
            "rank": self.rank,
            "suit": self.suit,
            "code": self.code,
        }

    @classmethod
    def from_code(cls, code: str) -> "Card":
        """Parse card shorthand like 'As', 'Th', '10d', '2c'."""
        code = code.strip()
        suit = code[-1].lower()
        rank_str = code[:-1].upper()
        rev_ranks = {v: k for k, v in RANK_NAMES.items()}
        rev_ranks["10"] = 10
        if rank_str not in rev_ranks or suit not in SUIT_SYMBOLS:
            raise ValueError(f"Invalid card code: {code}")
        return cls(rank=rev_ranks[rank_str], suit=suit)  # type: ignore[arg-type]


class Deck:
    """Server-side 52-card deck using CSPRNG Fisher-Yates shuffle."""

    def __init__(self) -> None:
        self._cards: list[Card] = [
            Card(rank=r, suit=s)  # type: ignore[arg-type]
            for s in ("s", "h", "d", "c")
            for r in range(2, 15)
        ]
        _sys_rand.shuffle(self._cards)
        self._cursor = 0

    def draw(self, count: int = 1) -> list[Card]:
        if self._cursor + count > len(self._cards):
            raise RuntimeError("Deck exhausted")
        dealt = self._cards[self._cursor : self._cursor + count]
        self._cursor += count
        return dealt

    def peek_remaining(self, count: int) -> list[Card]:
        """Return upcoming board cards for Rabbit Hunting without mutating."""
        return self._cards[self._cursor : self._cursor + count]

    @property
    def remaining_count(self) -> int:
        return len(self._cards) - self._cursor

