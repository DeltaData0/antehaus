from rooms.manager import RoomManager
from rooms.models import PlayerStatus, RoomStatus


def test_lock_room_blocks_new_knocks():
    mgr = RoomManager()
    room, host = mgr.create_room("Host")

    ok, err = mgr.lock_room(room.room_id, host.player_id, True)
    assert ok and not err

    r, p, join_err = mgr.knock_to_join(room.room_id, "Intruder")
    assert r is None and p is None
    assert "locked" in (join_err or "").lower()


def test_mid_hand_mutations_are_staged_and_0_chip_bust_sits_out():
    mgr = RoomManager()
    room, host = mgr.create_room("Host", initial_stack=1000)
    _, p1, _ = mgr.knock_to_join(room.room_id, "Alice")
    mgr.approve_player(room.room_id, host.player_id, p1.player_id, 500)

    # Simulate active hand
    room.status = RoomStatus.PLAYING

    # 1) Approve new player mid-hand -> WAITING_NEXT_HAND
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    ok, _, approved_p2, staged = mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1500)
    assert ok and staged is True
    assert approved_p2 is not None and approved_p2.status == PlayerStatus.WAITING_NEXT_HAND

    # 2) Adjust stack mid-hand -> staged, active stack untouched
    ok_adj, _, _, staged_adj = mgr.adjust_stack(room.room_id, host.player_id, p1.player_id, 300)
    assert ok_adj and staged_adj is True
    assert p1.stack == 500
    assert p1.pending_stack_delta == 300

    # 3) Update settings mid-hand -> staged
    ok_set, _, staged_set = mgr.update_settings(room.room_id, host.player_id, {"big_blind": 100})
    assert ok_set and staged_set is True
    assert room.settings.big_blind == 20
    assert room.pending_settings is not None and room.pending_settings.big_blind == 100

    # Simulate host busting to 0 chips during hand
    host.stack = 0

    # Finalize hand -> staged changes apply, 0-chip player becomes SITTING_OUT
    busted = mgr.finalize_hand_and_promote_staged(room)
    assert host.player_id in busted
    assert host.status == PlayerStatus.SITTING_OUT
    assert p1.stack == 800
    assert p1.pending_stack_delta == 0
    assert p2.status == PlayerStatus.SEATED
    assert room.settings.big_blind == 100


def test_dedicated_rebuy_approval_keeps_existing_seat():
    mgr = RoomManager()
    room, host = mgr.create_room("Host", initial_stack=1000)
    _, p1, _ = mgr.knock_to_join(room.room_id, "Alice")
    mgr.approve_player(room.room_id, host.player_id, p1.player_id, 500)
    original_seat = p1.seat_index
    p1.stack = 0
    p1.status = PlayerStatus.SITTING_OUT

    mgr.request_rebuy(room.room_id, p1.player_id, 1000)
    assert p1.pending_rebuy_request == 1000

    # Reject preserves seat
    ok_rej, _, _ = mgr.reject_rebuy(room.room_id, host.player_id, p1.player_id)
    assert ok_rej and p1.seat_index == original_seat and p1.pending_rebuy_request is None

    # Approve rebuy restores stack & SEATED status without changing seat
    mgr.request_rebuy(room.room_id, p1.player_id, 1000)
    ok_app, _, _, staged = mgr.approve_rebuy(room.room_id, host.player_id, p1.player_id, 1000)
    assert ok_app and not staged
    assert p1.seat_index == original_seat
    assert p1.stack == 1000
    assert p1.status == PlayerStatus.SEATED


def test_mid_hand_sit_back_in_and_mid_hand_rebuy_promote_to_seated():
    mgr = RoomManager()
    room, host = mgr.create_room("Host", initial_stack=1000)
    _, p1, _ = mgr.knock_to_join(room.room_id, "Alice")
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p1.player_id, 500)
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 500)

    # p1 busted & is sitting out; p2 manually sat out
    p1.stack = 0
    p1.status = PlayerStatus.SITTING_OUT
    p1.wants_sit_out = True  # Even if sit-out was toggled before busting
    p2.status = PlayerStatus.SITTING_OUT
    p2.wants_sit_out = True

    room.status = RoomStatus.PLAYING

    # Mid-hand: p1 requests and receives rebuy approval; p2 toggles back in
    mgr.request_rebuy(room.room_id, p1.player_id, 1000)
    ok_rb, _, _, staged_rb = mgr.approve_rebuy(room.room_id, host.player_id, p1.player_id, 1000)
    assert ok_rb and staged_rb
    assert p1.wants_sit_out is False
    assert p1.status == PlayerStatus.SITTING_OUT  # Still out for current hand

    p2.wants_sit_out = False  # Sat back in mid-hand
    assert p2.status == PlayerStatus.SITTING_OUT  # Still out for current hand

    # Hand ends -> both must be SEATED and eligible for next hand
    mgr.finalize_hand_and_promote_staged(room)
    assert p1.stack == 1000
    assert p1.status == PlayerStatus.SEATED
    assert p2.stack == 500
    assert p2.status == PlayerStatus.SEATED


def test_departed_ledger_and_chip_transfers():
    mgr = RoomManager()
    room, host = mgr.create_room("Host", initial_stack=1000)
    _, p1, _ = mgr.knock_to_join(room.room_id, "Alice")
    _, p2, _ = mgr.knock_to_join(room.room_id, "Bob")
    mgr.approve_player(room.room_id, host.player_id, p1.player_id, 1000)
    mgr.approve_player(room.room_id, host.player_id, p2.player_id, 1000)

    # Bob wins $400 from Alice, then gets kicked / leaves
    p1.stack = 600
    p2.stack = 1400
    ok_kick, _, _ = mgr.kick_player(room.room_id, host.player_id, p2.player_id)
    assert ok_kick
    assert len(room.departed_ledger) == 1
    assert room.departed_ledger[0]["player_id"] == p2.player_id
    assert room.departed_ledger[0]["total_buy_in"] == 1000
    assert room.departed_ledger[0]["current_stack"] == 1400

    # Transfer $250 from Host to Alice between hands -> total_buy_in stays unchanged
    ok_tx, err_tx, sender, recipient, staged = mgr.transfer_chips(
        room.room_id, host.player_id, p1.player_id, 250
    )
    assert ok_tx and not err_tx and not staged
    assert sender.stack == 750 and sender.total_buy_in == 1000
    assert recipient.stack == 850 and recipient.total_buy_in == 1000

    # Transfer blocked if sender is live inside an active hand
    room.status = RoomStatus.PLAYING
    from types import SimpleNamespace
    room.hand_state = SimpleNamespace(participant_ids=[host.player_id, p1.player_id])
    ok_mid, _, _, _, _ = mgr.transfer_chips(room.room_id, host.player_id, p1.player_id, 100)
    assert not ok_mid

    # Folded sender can still transfer chips cleanly (staged onto active recipient)
    host.status = PlayerStatus.FOLDED
    ok_folded, _, _, _, staged_f = mgr.transfer_chips(room.room_id, host.player_id, p1.player_id, 100)
    assert ok_folded and staged_f
    assert host.stack == 650
    assert p1.pending_stack_delta == 100

    # Between hands with stale hand_state (MODE_SELECT / RABBIT_VOTE / showdown) transfers apply immediately
    host.status = PlayerStatus.SEATED
    for non_live_status, phase in [
        (RoomStatus.MODE_SELECT, "showdown"),
        (RoomStatus.RABBIT_VOTE, "showdown"),
        (RoomStatus.PLAYING, "showdown"),
    ]:
        room.status = non_live_status
        room.hand_state = SimpleNamespace(participant_ids=[host.player_id, p1.player_id], phase=phase)
        before_sender = host.stack
        before_rec = p1.stack
        ok_nl, err_nl, _, _, staged_nl = mgr.transfer_chips(
            room.room_id, host.player_id, p1.player_id, 50
        )
        assert ok_nl and not err_nl and not staged_nl
        assert host.stack == before_sender - 50
        assert p1.stack == before_rec + 50



