from engine.deck import Card, Deck
from engine.holdem import TexasHoldemMode
from evaluators.joker_eval import evaluate_best_joker_holdem_with_cards
from rooms.models import RoomSettings


class JokerHoldemMode(TexasHoldemMode):
    """Poker with Joker: Hold'em with 1-4 wild Jokers; Five of a Kind is the top hand."""

    name = "joker_holdem"
    label = "Joker Hold'em"
    hole_card_count = 2
    category = "wilds"
    tag = "Wild • 5-of-a-Kind"
    description = "Texas Hold'em with 1–4 wild Jokers in the deck. Five of a Kind is the highest hand."

    def build_deck(self, settings: RoomSettings) -> Deck:
        return Deck(
            joker_count=settings.joker_count,
            duplicate_card=settings.duplicate_card_enabled,
            wild_ace=settings.wild_ace_enabled,
        )

    def _evaluate_player_hand_with_cards(
        self, hole_cards: list[Card], community_cards: list[Card]
    ) -> tuple[tuple[int, tuple[int, ...]], str, list[Card]]:
        return evaluate_best_joker_holdem_with_cards(hole_cards, community_cards)

