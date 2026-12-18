from dataclasses import dataclass
import secrets
from typing import Literal

Suit = Literal["s", "h", "d", "c", "j", "w"]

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
    15: "JK",
}

SUIT_SYMBOLS = {"s": "♠", "h": "♥", "d": "♦", "c": "♣", "j": "★", "w": "✦"}
SUIT_ORDER = {"c": 0, "d": 1, "h": 2, "s": 3, "w": 4, "j": 5}

_sys_rand = secrets.SystemRandom()


@dataclass(frozen=True)
class Card:
    """Immutable playing card with rank (2-14, 14=Ace, 15=Joker) and suit ('s','h','d','c','j','w')."""

    rank: int
    suit: Suit
    joker_id: int = 0

    @property
    def is_joker(self) -> bool:
        return self.suit == "j" or self.rank == 15

    @property
    def is_wild_ace(self) -> bool:
        return self.suit == "w" and self.rank == 14

    @property
    def code(self) -> str:
        if self.is_joker:
            idx = self.joker_id if self.joker_id > 0 else 1
            return f"JK{idx}"
        if self.is_wild_ace:
            return "WA"
        return f"{RANK_NAMES[self.rank]}{self.suit}"

    @property
    def label(self) -> str:
        if self.is_joker:
            return f"JK{self.joker_id if self.joker_id > 0 else 1}★"
        if self.is_wild_ace:
            return "A✦"
        rank_lbl = "10" if self.rank == 10 else RANK_NAMES[self.rank]
        return f"{rank_lbl}{SUIT_SYMBOLS[self.suit]}"

    def to_dict(self) -> dict:
        data: dict = {
            "rank": self.rank,
            "suit": self.suit,
            "code": self.code,
        }
        if self.is_joker:
            data["is_joker"] = True
        if self.is_wild_ace:
            data["is_wild_ace"] = True
        return data

    @classmethod
    def from_code(cls, code: str) -> "Card":
        """Parse card shorthand like 'As', 'Th', '10d', '2c', 'JK1', or 'WA'."""
        code = code.strip()
        upper = code.upper()
        if upper == "WA":
            return cls(rank=14, suit="w")
        if upper.startswith("JK"):
            suffix = upper[2:] or "1"
            if not suffix.isdigit() or not (1 <= int(suffix) <= 4):
                raise ValueError(f"Invalid joker code: {code}")
            return cls(rank=15, suit="j", joker_id=int(suffix))

        suit = code[-1].lower()
        rank_str = code[:-1].upper()
        rev_ranks = {v: k for k, v in RANK_NAMES.items() if k != 15}
        rev_ranks["10"] = 10
        if rank_str not in rev_ranks or suit not in ("s", "h", "d", "c"):
            raise ValueError(f"Invalid card code: {code}")
        return cls(rank=rev_ranks[rank_str], suit=suit)  # type: ignore[arg-type]


class Deck:
    """Server-side deck (52 cards + optional Duplicate Card, Wild Ace, and up to 4 Jokers)."""

    def __init__(
        self,
        joker_count: int = 0,
        duplicate_card: bool = False,
        wild_ace: bool = False,
    ) -> None:
        base_52: list[Card] = [
            Card(rank=r, suit=s)  # type: ignore[arg-type]
            for s in ("s", "h", "d", "c")
            for r in range(2, 15)
        ]
        self._cards: list[Card] = list(base_52)
        # Execute Duplicate Card BEFORE Wild Ace and Jokers so extra wilds are never duplicated
        if duplicate_card:
            dup = _sys_rand.choice(base_52)
            self._cards.append(Card(rank=dup.rank, suit=dup.suit))
        if wild_ace:
            self._cards.append(Card(rank=14, suit="w"))
        clamped_jokers = max(0, min(4, int(joker_count)))
        for idx in range(1, clamped_jokers + 1):
            self._cards.append(Card(rank=15, suit="j", joker_id=idx))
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

    def return_and_shuffle(self, cards: list[Card]) -> None:
        """Return unpicked cards into the remaining deck tail and reshuffle."""
        if not cards:
            return
        remaining = list(self._cards[self._cursor :])
        remaining.extend(cards)
        _sys_rand.shuffle(remaining)
        self._cards = list(self._cards[: self._cursor]) + remaining

    @property
    def remaining_count(self) -> int:
        return len(self._cards) - self._cursor

