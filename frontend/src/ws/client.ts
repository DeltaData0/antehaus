import { useGameStore } from '../store/useGameStore';
import { Card, ChatMessage, RoomProjection, TimerKind } from '../store/types';
import { clearStoredSession, loadStoredSession, WSEnvelope } from './protocol';

class AntehausWSClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private shouldReconnect = true;
  private pendingQueue: Array<{ type: string; payload: Record<string, unknown> }> = [];
  private soundHooks: {
    onDeal?: () => void;
    onChip?: () => void;
    onTurn?: () => void;
  } = {};

  registerSoundHooks(hooks: { onDeal?: () => void; onChip?: () => void; onTurn?: () => void }): void {
    this.soundHooks = hooks;
  }

  connect(): void {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const envWsUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_WS_URL;
    const url = envWsUrl || `${proto}//${window.location.host}/ws`;
    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      const store = useGameStore.getState();
      store.setConnected(true, false);

      // Flush stored session resume if present and not overridden by ?room= for a different room
      const stored = loadStoredSession();
      const urlRoom = new URLSearchParams(window.location.search).get('room')?.toUpperCase();
      if (stored && (!urlRoom || urlRoom === stored.roomCode)) {
        this.send('session:resume', {
          room_code: stored.roomCode,
          session_token: stored.sessionToken,
        });
      }

      while (this.pendingQueue.length > 0) {
        const next = this.pendingQueue.shift();
        if (next) this.send(next.type, next.payload);
      }
    };

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as WSEnvelope;
        this.handleIncoming(msg);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      const store = useGameStore.getState();
      store.setConnected(false, this.shouldReconnect);
      this.ws = null;
      if (this.shouldReconnect) {
        if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
        this.reconnectTimer = window.setTimeout(() => this.connect(), 1500);
      }
    };
  }

  send(type: string, payload: Record<string, unknown> = {}): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.pendingQueue.push({ type, payload });
      this.connect();
      return;
    }
    this.ws.send(JSON.stringify({ type, payload, ts: Date.now() }));
  }

  private handleIncoming(msg: WSEnvelope): void {
    const store = useGameStore.getState();
    const p = msg.payload as Record<string, unknown>;

    switch (msg.type) {
      case 'room:created': {
        const roomState = p.room_state as RoomProjection;
        const me = roomState.players.find((pl) => pl.player_id === p.player_id);
        store.setSession({
          roomCode: String(p.room_code),
          playerId: String(p.player_id),
          sessionToken: String(p.session_token),
          displayName: me?.display_name ?? 'Host',
        });
        store.setPendingStatus('none');
        store.applyRoomState(roomState);
        store.pushToast(`Private room ${p.room_code} opened`, 'gold');
        break;
      }

      case 'room:joined': {
        const stored = loadStoredSession();
        store.setSession({
          roomCode: String(p.room_code),
          playerId: String(p.player_id),
          sessionToken: String(p.session_token),
          displayName: stored?.displayName ?? 'Guest',
        });
        store.setPendingStatus('pending');
        break;
      }

      case 'session:resumed': {
        const roomState = p.room_state as RoomProjection;
        const playerId = String(p.player_id);
        const me = roomState.players.find((pl) => pl.player_id === playerId);
        const prev = loadStoredSession();
        if (prev) {
          store.setSession({
            ...prev,
            roomCode: String(p.room_code),
            playerId,
            displayName: me?.display_name ?? prev.displayName,
          });
        }
        store.setPendingStatus(p.status === 'pending' ? 'pending' : 'none');
        store.applyRoomState(roomState);
        break;
      }

      case 'room:state': {
        store.applyRoomState(p.room_projection as RoomProjection);
        break;
      }

      case 'player:knocked': {
        store.pushToast(`${p.display_name} knocked to join`, 'gold');
        break;
      }

      case 'player:rebuy_requested': {
        store.pushToast(`${p.display_name} requested $${Number(p.amount).toLocaleString()} rebuy`, 'gold');
        break;
      }

      case 'player:approved': {
        const myId = store.session?.playerId;
        if (p.player_id === myId) {
          store.setPendingStatus('none');
          store.pushToast(
            p.staged_for_next_hand
              ? 'Approved! You will be dealt into the next hand.'
              : 'Approved! Welcome to the table.',
            'gold'
          );
        }
        break;
      }

      case 'player:rejected': {
        if (p.player_id === store.session?.playerId) {
          clearStoredSession();
          store.setSession(null);
          store.setPendingStatus('rejected');
        }
        break;
      }

      case 'player:kicked': {
        if (p.player_id === store.session?.playerId) {
          clearStoredSession();
          store.setSession(null);
          store.setPendingStatus('kicked');
        }
        break;
      }

      case 'hand:start': {
        this.soundHooks.onDeal?.();
        store.clearSeatBadges(false);
        store.setPreAction('none');
        store.setMyCards((p.your_cards as Card[]) ?? []);
        store.setMyRabbitVote(null);
        store.applyRoomState(p.room_state as RoomProjection);
        break;
      }

      case 'hand:deal_community':
      case 'hand:street': {
        this.soundHooks.onDeal?.();
        store.clearSeatBadges(true);
        break;
      }

      case 'hand:action': {
        const pid = p.player_id ? String(p.player_id) : '';
        const act = String(p.action ?? '');
        const amt = Number(p.amount ?? 0);
        const totalBet = Number(p.player_bet ?? 0);
        if (amt > 0) {
          this.soundHooks.onChip?.();
        }
        if (pid) {
          if (act === 'fold') {
            store.setSeatBadge(pid, { label: 'FOLD', tone: 'neutral', sticky: true });
          } else if (act === 'check') {
            store.setSeatBadge(pid, { label: 'CHECK', tone: 'emerald' });
          } else if (act === 'call') {
            store.setSeatBadge(pid, { label: `CALL $${amt.toLocaleString()}`, tone: 'emerald' });
          } else if (act === 'raise') {
            store.setSeatBadge(pid, { label: `RAISE $${totalBet.toLocaleString()}`, tone: 'gold' });
          } else if (act === 'all_in') {
            store.setSeatBadge(pid, { label: 'ALL-IN', tone: 'error', sticky: true });
          }
        }
        break;
      }

      case 'hand:turn': {
        const targetId = String(p.player_id);
        if (targetId === store.session?.playerId) {
          this.soundHooks.onTurn?.();
        }
        store.setTimerSnapshot('turn', Number(p.timer_ms), Number(p.timer_ms), targetId, false);
        break;
      }

      case 'hand:phase': {
        const phase = String(p.phase) as TimerKind;
        const targetId = p.player_id ? String(p.player_id) : null;
        if (targetId && targetId === store.session?.playerId) {
          this.soundHooks.onTurn?.();
        }
        store.setTimerSnapshot(phase, Number(p.timer_ms), Number(p.timer_ms), targetId, false);
        break;
      }

      case 'hand:blackjack_hit': {
        if (p.player_id === store.session?.playerId && Array.isArray(p.your_cards)) {
          this.soundHooks.onDeal?.();
          store.setMyCards(p.your_cards as Card[]);
        }
        break;
      }

      case 'hand:blackjack_status': {
        const pid = p.player_id ? String(p.player_id) : '';
        const act = String(p.action ?? '');
        if (pid) {
          store.setSeatBadge(pid, {
            label: act === 'hit' ? 'HIT' : 'STAND',
            tone: act === 'hit' ? 'gold' : 'emerald',
          });
        }
        break;
      }

      case 'hand:blackjack_21': {
        const pid = p.player_id ? String(p.player_id) : '';
        const name = String(p.display_name ?? 'Player');
        const bounty = Number(p.bounty_total ?? 0);
        if (pid) {
          store.setSeatBadge(pid, { label: '21!', tone: 'gold', sticky: true });
        }
        store.pushToast(`${name} scored 21! Won $${bounty.toLocaleString()} BB bounty`, 'gold');
        break;
      }

      case 'hand:blackjack_busted': {
        const pid = p.player_id ? String(p.player_id) : '';
        const name = String(p.display_name ?? 'Player');
        if (pid) {
          store.setSeatBadge(pid, { label: 'BUSTED', tone: 'error', sticky: true });
        }
        store.pushToast(`${name} busted (${Number(p.total ?? 22)}) and folded`, 'info');
        break;
      }

      case 'hand:kill_card_select': {
        const dealerId = p.dealer_id ? String(p.dealer_id) : null;
        if (dealerId && dealerId === store.session?.playerId) {
          this.soundHooks.onTurn?.();
        }
        store.setTimerSnapshot('kill_card_select', Number(p.timer_ms), Number(p.timer_ms), dealerId, false);
        break;
      }

      case 'hand:kill_card_bounty': {
        const pid = p.player_id ? String(p.player_id) : '';
        const name = String(p.display_name ?? 'Player');
        const rLabel = String(p.rank_label ?? '');
        const bounty = Number(p.bounty_total ?? 0);
        if (bounty > 0) this.soundHooks.onChip?.();
        if (pid) {
          store.setSeatBadge(pid, {
            label: `KILL ${rLabel} +$${bounty.toLocaleString()}`,
            tone: 'gold',
            sticky: true,
          });
        }
        store.pushToast(`${name} claimed $${bounty.toLocaleString()} Kill Card (${rLabel}) bounty!`, 'gold');
        break;
      }

      case 'hand:roulette_votes': {
        const stepMs = Number(p.step_ms ?? 1500);
        if (stepMs > 0) {
          store.setTimerSnapshot('roulette_reveal', stepMs, stepMs, null, false);
        }
        store.pushToast('Roulette suits revealed — flipping Flop cards...', 'gold');
        break;
      }

      case 'hand:roulette_card': {
        this.soundHooks.onDeal?.();
        const stepMs = Number(p.step_ms ?? 1500);
        if (stepMs > 0) {
          store.setTimerSnapshot('roulette_reveal', stepMs, stepMs, null, false);
        }
        break;
      }

      case 'hand:roulette_resolved': {
        const results = (p.results ?? {}) as Record<
          string,
          { suit: string; matches: number; outcome: string; pot_paid: number; bounty_delta: number }
        >;
        let anyMoney = false;
        for (const [pid, res] of Object.entries(results)) {
          if (res.outcome === 'flush_win') {
            anyMoney = true;
            store.setSeatBadge(pid, { label: '3x FLUSH WIN!', tone: 'gold', sticky: true });
          } else if (res.outcome === 'bounty_win') {
            anyMoney = true;
            store.setSeatBadge(pid, {
              label: `2x +$${Math.max(0, res.bounty_delta).toLocaleString()}`,
              tone: 'gold',
            });
          } else if (res.outcome === 'safe') {
            store.setSeatBadge(pid, { label: '1x SAFE', tone: 'emerald' });
          } else if (res.outcome === 'fold_penalty') {
            anyMoney = true;
            store.setSeatBadge(pid, {
              label: `0x FOLD -$${res.pot_paid.toLocaleString()}`,
              tone: 'error',
              sticky: true,
            });
          }
        }
        if (anyMoney) this.soundHooks.onChip?.();
        break;
      }

      case 'hand:reveal_stage': {
        this.soundHooks.onDeal?.();
        store.setTimerSnapshot('reveal', Number(p.timer_ms), Number(p.timer_ms), null, false);
        break;
      }

      case 'hand:discard_done': {
        if (p.player_id === store.session?.playerId && Array.isArray(p.your_remaining_cards)) {
          store.setMyCards(p.your_remaining_cards as Card[]);
        }
        break;
      }

      case 'hand:cards_teased': {
        const pid = p.player_id ? String(p.player_id) : '';
        const name = String(p.display_name ?? 'Player');
        const cards = Array.isArray(p.cards) ? (p.cards as Card[]) : [];
        const labels = cards.map((c) => c.code.replace('s', '♠').replace('h', '♥').replace('d', '♦').replace('c', '♣')).join(' ');
        if (pid) {
          store.setSeatBadge(pid, { label: 'TEASED', tone: 'gold' });
        }
        if (pid !== store.session?.playerId && labels) {
          store.pushToast(`${name} teased ${labels}`, 'gold');
        }
        break;
      }

      case 'hand:draw_done': {
        if (p.player_id === store.session?.playerId && Array.isArray(p.your_cards)) {
          this.soundHooks.onDeal?.();
          store.setMyCards(p.your_cards as Card[]);
        }
        break;
      }

      case 'hand:your_cards': {
        if (Array.isArray(p.your_cards)) {
          this.soundHooks.onDeal?.();
          store.setMyCards(p.your_cards as Card[]);
        }
        break;
      }

      case 'hand:haunted_fold': {
        const name = String(p.display_name ?? 'Player');
        store.pushToast(`Haunted Board: ${name}'s cards joined the table!`, 'info');
        break;
      }

      case 'hand:gbu_ugly': {
        const elim = Array.isArray(p.eliminated) ? (p.eliminated as string[]) : [];
        if (p.all_safe) {
          store.pushToast('The Ugly spared everyone — nobody goes out!', 'gold');
        } else if (elim.length > 0) {
          for (const pid of elim) {
            store.setSeatBadge(String(pid), { label: 'UGLY OUT', tone: 'error', sticky: true });
          }
          store.pushToast(`The Ugly knocked out ${elim.length} player(s)!`, 'info');
        }
        break;
      }

      case 'hand:mega_leaderboard': {
        if (p.tiebreak) {
          store.pushToast('Tie for 1st! Re-bid round started', 'gold');
        } else {
          this.soundHooks.onChip?.();
          store.pushToast('Mega Draft auction settled — Draft starting!', 'gold');
        }
        break;
      }

      case 'game:paused': {
        store.setPaused(true, Number(p.remaining_ms), (p.timer_kind as TimerKind) ?? null);
        store.pushToast('Table paused by host', 'gold');
        break;
      }

      case 'game:resumed': {
        store.setPaused(false, Number(p.remaining_ms), (p.timer_kind as TimerKind) ?? null);
        store.pushToast('Table resumed', 'info');
        break;
      }

      case 'host:auto_deal_changed': {
        const enabled = Boolean(p.enabled);
        const reason = String(p.reason ?? '');
        if (enabled) {
          store.pushToast('Auto-Deal enabled (7s between hands)', 'gold');
        } else if (reason === 'insufficient_players') {
          store.pushToast('Auto-Deal stopped: fewer than 2 funded players', 'info');
        } else {
          store.pushToast('Auto-Deal disabled (manual)', 'info');
        }
        break;
      }

      case 'player:chips_sent': {
        const fromName = String(p.from_name ?? 'Player');
        const toName = String(p.to_name ?? 'Player');
        const amt = Number(p.amount ?? 0);
        const staged = Boolean(p.staged);
        store.pushToast(
          `${fromName} sent $${amt.toLocaleString()} to ${toName}${staged ? ' (next hand)' : ''}`,
          'gold'
        );
        break;
      }

      case 'hand:bounty_72o': {
        const name = String(p.display_name ?? 'Winner');
        const total = Number(p.bounty_total ?? 0);
        const bb = Number(p.bounty_bb ?? 1);
        store.pushToast(
          `72o Bounty! ${name} collected $${total.toLocaleString()} (${bb} BB/player)`,
          'gold'
        );
        break;
      }

      case 'vote:rabbit_start': {
        store.setMyRabbitVote(null);
        store.setTimerSnapshot('rabbit_vote', Number(p.timeout_ms), Number(p.timeout_ms), null, false);
        break;
      }

      case 'vote:rabbit_result': {
        if (p.passed) {
          this.soundHooks.onDeal?.();
          store.pushToast('Rabbit Hunt passed — un-dealt cards revealed!', 'gold');
        }
        break;
      }

      case 'mode:select_start': {
        store.setTimerSnapshot('mode_select', Number(p.timer_ms), Number(p.timer_ms), (p.selector_id as string) ?? null, false);
        break;
      }

      case 'hand:mode_announced': {
        store.setTimerSnapshot('mode_announce', Number(p.duration_ms), Number(p.duration_ms), null, false);
        break;
      }

      case 'player:balance_proposed': {
        store.pushToast(
          `Host proposed setting your balance to $${Number(p.target_balance).toLocaleString()}`,
          'gold'
        );
        break;
      }

      case 'player:balance_responded': {
        const name = String(p.display_name ?? 'Player');
        if (p.accepted) {
          store.pushToast(`${name} accepted balance change ($${Number(p.target_balance).toLocaleString()})`, 'gold');
        } else {
          store.pushToast(`${name} declined the balance change`, 'info');
        }
        break;
      }

      case 'chat:message': {
        store.addChatMessage(p as unknown as ChatMessage);
        break;
      }

      case 'error': {
        const code = String(p.code ?? '');
        const message = String(p.message ?? 'Unexpected error');
        if (code === 'SESSION_EXPIRED') {
          store.resetAll();
        } else {
          store.setError(message);
          store.pushToast(message, 'error');
        }
        break;
      }
    }
  }
}

export const wsClient = new AntehausWSClient();
