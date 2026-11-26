from dataclasses import dataclass, field
import math
from typing import Optional

from engine.deck import Card


@dataclass
class RabbitVoteState:
    eligible_voter_ids: set[str]
    remaining_cards: list[Card]
    threshold: float = 0.5
    votes: dict[str, bool] = field(default_factory=dict)
    resolved: bool = False
    passed: Optional[bool] = None

    @property
    def total_voters(self) -> int:
        return len(self.eligible_voter_ids)

    @property
    def yes_count(self) -> int:
        return sum(1 for v in self.votes.values() if v)

    @property
    def no_count(self) -> int:
        return sum(1 for v in self.votes.values() if not v)

    @property
    def required_yes(self) -> int:
        if self.total_voters == 0:
            return 1
        return max(1, math.ceil(self.total_voters * self.threshold))

    def cast_vote(self, player_id: str, vote: bool) -> tuple[bool, str]:
        if self.resolved:
            return False, "Rabbit hunting vote already closed"
        if player_id not in self.eligible_voter_ids:
            return False, "Only seated players in the hand may vote"
        if player_id in self.votes:
            return False, "You have already voted"

        self.votes[player_id] = bool(vote)

        # Early pass if required yes threshold is met
        if self.yes_count >= self.required_yes:
            self.resolved = True
            self.passed = True
        else:
            remaining_voters = self.total_voters - len(self.votes)
            if self.yes_count + remaining_voters < self.required_yes:
                self.resolved = True
                self.passed = False

        return True, ""

    def finalize_on_timeout(self) -> bool:
        if not self.resolved:
            self.resolved = True
            self.passed = self.yes_count >= self.required_yes
        return bool(self.passed)

    def summary(self) -> dict:
        return {
            "yes_count": self.yes_count,
            "no_count": self.no_count,
            "total_voters": self.total_voters,
            "required_yes": self.required_yes,
            "resolved": self.resolved,
            "passed": self.passed,
            "eligible_voter_ids": sorted(self.eligible_voter_ids),
        }

