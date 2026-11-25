import asyncio

import pytest

from engine.timer import HandTimerController, TimerKind


@pytest.mark.asyncio
async def test_pausable_timer_across_all_kinds():
    ctrl = HandTimerController()
    for kind in (TimerKind.TURN, TimerKind.DISCARD, TimerKind.PARTITION, TimerKind.RABBIT_VOTE):
        fired = False

        async def cb():
            nonlocal fired
            fired = True

        ctrl.start_timer(kind, 220, cb)
        await asyncio.sleep(0.08)
        paused_kind, remaining = ctrl.pause()
        assert paused_kind == kind
        assert 60 <= remaining <= 180

        # Wait past original deadline while paused — must NOT fire
        await asyncio.sleep(0.20)
        assert not fired

        # Resume and wait remaining + small buffer
        ctrl.resume()
        await asyncio.sleep((remaining / 1000.0) + 0.08)
        assert fired
        ctrl.cancel()

