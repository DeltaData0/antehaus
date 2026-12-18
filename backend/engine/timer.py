import asyncio
from enum import Enum
import time
from typing import Awaitable, Callable, Optional


class TimerKind(str, Enum):
    TURN = "turn"
    DISCARD = "discard"
    PARTITION = "partition"
    DRAW = "draw"
    BLACKJACK = "blackjack_hit"
    REVEAL = "reveal"
    RABBIT_VOTE = "rabbit_vote"
    MODE_SELECT = "mode_select"
    MODE_ANNOUNCE = "mode_announce"
    KILL_CARD_SELECT = "kill_card_select"
    ROULETTE_SUIT = "roulette_suit"
    ROULETTE_REVEAL = "roulette_reveal"
    ELEVATOR_SWAP = "elevator_swap"
    MEGA_AUCTION = "mega_auction"
    MEGA_LEADERBOARD = "mega_leaderboard"
    MEGA_DRAFT = "mega_draft"
    AUTO_DEAL = "auto_deal"


class PausableTimer:
    """Millisecond-accurate pausable asyncio countdown timer."""

    def __init__(self, duration_ms: int, callback: Callable[..., Awaitable[None]], *args) -> None:
        self.total_ms = max(0, duration_ms)
        self.remaining_ms = max(0, duration_ms)
        self.callback = callback
        self.args = args
        self._task: Optional[asyncio.Task] = None
        self._start_time: Optional[float] = None
        self._paused = False
        self._cancelled = False
        self._completed = False

    @property
    def is_paused(self) -> bool:
        return self._paused

    def current_remaining_ms(self) -> int:
        if self._completed or self._cancelled:
            return 0
        if self._paused or self._start_time is None:
            return self.remaining_ms
        elapsed = int((time.monotonic() - self._start_time) * 1000)
        return max(0, self.remaining_ms - elapsed)

    def start(self) -> None:
        self._paused = False
        self._cancelled = False
        self._start_time = time.monotonic()
        self._task = asyncio.create_task(self._run())

    async def _run(self) -> None:
        try:
            await asyncio.sleep(self.remaining_ms / 1000.0)
            if not self._paused and not self._cancelled:
                self._completed = True
                self.remaining_ms = 0
                await self.callback(*self.args)
        except asyncio.CancelledError:
            pass

    def pause(self) -> int:
        """Freeze timer and store exact remaining_ms."""
        if self._completed or self._cancelled:
            return 0
        if self._task and not self._paused:
            self._paused = True
            if self._start_time is not None:
                elapsed = int((time.monotonic() - self._start_time) * 1000)
                self.remaining_ms = max(0, self.remaining_ms - elapsed)
            self._task.cancel()
        return self.remaining_ms

    def resume(self) -> int:
        """Resume countdown from stored remaining_ms."""
        if self._paused and not self._cancelled and not self._completed:
            self.start()
        return self.remaining_ms

    def cancel(self) -> None:
        self._cancelled = True
        if self._task:
            self._task.cancel()


class HandTimerController:
    """Unified timer controller routing all active hand timers through PausableTimer."""

    def __init__(self) -> None:
        self.active_timer: Optional[PausableTimer] = None
        self.kind: Optional[TimerKind] = None
        self.target_player_id: Optional[str] = None

    def start_timer(
        self,
        kind: TimerKind,
        duration_ms: int,
        callback: Callable[..., Awaitable[None]],
        *args,
        target_player_id: Optional[str] = None,
    ) -> None:
        self.cancel()
        self.kind = kind
        self.target_player_id = target_player_id
        self.active_timer = PausableTimer(duration_ms, callback, *args)
        self.active_timer.start()

    def pause(self) -> tuple[Optional[TimerKind], int]:
        if not self.active_timer:
            return None, 0
        remaining = self.active_timer.pause()
        return self.kind, remaining

    def resume(self) -> tuple[Optional[TimerKind], int]:
        if not self.active_timer:
            return None, 0
        remaining = self.active_timer.resume()
        return self.kind, remaining

    def current_state(self) -> dict:
        if not self.active_timer or not self.kind:
            return {
                "kind": None,
                "remaining_ms": 0,
                "total_ms": 0,
                "target_player_id": None,
                "paused": False,
            }
        return {
            "kind": self.kind.value,
            "remaining_ms": self.active_timer.current_remaining_ms(),
            "total_ms": self.active_timer.total_ms,
            "target_player_id": self.target_player_id,
            "paused": self.active_timer.is_paused,
        }

    def cancel(self) -> None:
        if self.active_timer:
            self.active_timer.cancel()
            self.active_timer = None
            self.kind = None
            self.target_player_id = None

