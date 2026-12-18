import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { PlayingCard } from '../table/PlayingCard';
import { MaterialIcon } from '../shared/MaterialIcon';

export function MegaDraftModal() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const { submitMegaBid, submitMegaPick } = useActions();
  const { secondsLeft, isPaused } = useTimer();

  const hand = room?.hand;
  const mega = hand?.mega_info;
  const [bidAmount, setBidAmount] = useState<number>(mega?.min_bid ?? 20);

  useEffect(() => {
    if (mega?.can_bid) {
      setBidAmount(mega.min_bid);
    }
  }, [mega?.subphase, mega?.min_bid, mega?.can_bid, hand?.hand_number]);

  if (!room || !session || !hand || hand.mode !== 'mega_draft' || !mega) {
    return null;
  }

  const bb = room.settings.big_blind;
  const subphase = mega.subphase;
  const activeDrafter = room.players.find((p) => p.player_id === mega.active_drafter_id);
  const isMyPick = mega.active_drafter_id === session.playerId;

  // Hide draft card grid whenever it's not Hero's turn so players cannot track which slot was picked
  if (subphase === 'draft' && !isMyPick) {
    return null;
  }

  const playerInitial = (pid: string) => {
    const name = room.players.find((p) => p.player_id === pid)?.display_name?.trim() || '?';
    return name.charAt(0).toUpperCase();
  };

  return (
    <div className="fixed inset-0 z-40 bg-surface-container-lowest/75 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-xl bg-surface-container-low border border-[#f2ca50]/45 rounded-2xl p-5 shadow-[0_24px_60px_rgba(0,0,0,0.92)] max-h-[88vh] flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 mb-3 flex-shrink-0">
          <div className="min-w-0">
            <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
              {subphase === 'auction'
                ? 'Mega Draft • Sealed Bid Auction'
                : subphase === 'tiebreak'
                  ? 'Tie for 1st • Blind Re-Bid'
                  : subphase === 'leaderboard'
                    ? 'Mega Draft • Auction Leaderboard'
                    : `Mega Draft • Round ${mega.draft_round}/2`}
            </span>
            <h2 className="font-headline-md text-xl text-on-surface truncate">
              {subphase === 'auction'
                ? 'Bid for Draft Pick Priority'
                : subphase === 'tiebreak'
                  ? 'Tie-Breaker Bid (Adds to Total)'
                  : subphase === 'leaderboard'
                    ? 'Auction Standings & Payouts'
                    : isMyPick
                      ? 'Your Turn — Pick 1 Card'
                      : `Waiting for ${activeDrafter?.display_name ?? 'Player'} to Pick…`}
            </h2>
            <p className="text-[11px] text-on-surface-variant">
              {subphase === 'auction'
                ? room.players.length <= 2
                  ? 'Heads-Up: Both bids go straight into the starting pot.'
                  : '1st & 2nd bids split among remaining players (who also keep their own bids).'
                : subphase === 'tiebreak'
                  ? 'Only tied 1st-place leaders re-bid; new bid adds onto your previous bid.'
                  : subphase === 'leaderboard'
                    ? mega.pot_fallback
                      ? 'Bids added to the main pot. Drafting begins in a moment...'
                      : '1st & 2nd paid to the table split. Drafting begins in a moment...'
                    : isMyPick
                      ? 'Only you can see the open cards right now. Choose 1 to keep.'
                      : 'Cards stay hidden face-down until it is your turn to draft.'}
            </p>
          </div>
          <span className="font-stack-counter text-xs font-bold px-3 py-1 rounded-full bg-surface-container text-primary flex-shrink-0">
            {isPaused ? 'PAUSED' : `${secondsLeft}s`}
          </span>
        </div>

        {/* Live Leaderboard (shown in tiebreak + settled leaderboard) */}
        {(subphase === 'tiebreak' || subphase === 'leaderboard') && mega.leaderboard.length > 0 && (
          <div className="space-y-1.5 overflow-y-auto pr-1 mb-3 max-h-[38vh]">
            {mega.leaderboard.map((row) => {
              const isMe = row.player_id === session.playerId;
              const isTieLeader = Boolean(row.in_tiebreak);
              return (
                <div
                  key={row.player_id}
                  className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 ${
                    isTieLeader
                      ? 'bg-[#f2ca50]/15 border-[#f2ca50]/70 shadow-sm'
                      : row.rank === 1
                        ? 'bg-[#f2ca50]/12 border-[#f2ca50]/50'
                        : 'bg-surface-container border-outline-variant/25'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-surface-container-lowest border border-[#f2ca50]/50 text-[11px] font-bold text-primary flex items-center justify-center flex-shrink-0">
                      {playerInitial(row.player_id)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-label-fine text-[10px] text-primary font-bold">
                          #{row.rank}
                        </span>
                        <span className="font-label-action text-xs sm:text-sm font-bold text-on-surface truncate">
                          {row.display_name}
                          {isMe ? ' (You)' : ''}
                        </span>
                      </div>
                      <span className="font-label-fine text-[10px] text-on-surface-variant block truncate">
                        {row.role}
                      </span>
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="font-stack-counter text-sm font-bold text-primary block">
                      ${row.bid.toLocaleString()}
                    </span>
                    {row.delta !== 0 && (
                      <span
                        className={`font-label-fine text-[10px] font-bold ${
                          row.delta > 0 ? 'text-secondary' : 'text-red-400'
                        }`}
                      >
                        {row.delta > 0 ? `+$${row.delta.toLocaleString()}` : `-$${Math.abs(row.delta).toLocaleString()}`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Auction / Tiebreak Sealed Bid Controls */}
        {(subphase === 'auction' || subphase === 'tiebreak') && (
          <div className="space-y-3 overflow-y-auto pr-1">
            {mega.can_bid ? (
              <div className="bg-surface-container rounded-xl p-4 border border-[#f2ca50]/30 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-label-fine uppercase text-on-surface-variant">
                    {subphase === 'tiebreak'
                      ? `Extra Bid (Prior: $${mega.my_cumulative_bid.toLocaleString()})`
                      : `Sealed Bid (Min $${mega.min_bid.toLocaleString()})`}
                  </span>
                  <span className="font-stack-counter text-base font-bold text-primary">
                    ${Math.max(mega.min_bid, Math.min(mega.max_bid, bidAmount)).toLocaleString()}
                  </span>
                </div>

                <input
                  type="range"
                  min={mega.min_bid}
                  max={Math.max(mega.min_bid, mega.max_bid)}
                  step={Math.max(1, Math.floor(bb / 2))}
                  value={Math.max(mega.min_bid, Math.min(mega.max_bid, bidAmount))}
                  onChange={(e) => setBidAmount(Number(e.target.value))}
                  disabled={isPaused}
                  className="w-full accent-[#f2ca50]"
                />

                <div className="flex items-center gap-2 flex-wrap">
                  {[
                    { label: 'Min', val: mega.min_bid },
                    { label: '2 BB', val: Math.min(mega.max_bid, Math.max(mega.min_bid, bb * 2)) },
                    { label: '5 BB', val: Math.min(mega.max_bid, Math.max(mega.min_bid, bb * 5)) },
                    { label: 'All-In', val: mega.max_bid },
                  ].map((q) => (
                    <button
                      key={q.label}
                      type="button"
                      disabled={isPaused}
                      onClick={() => setBidAmount(q.val)}
                      className="px-2.5 py-1 rounded-lg bg-surface-container-lowest hover:bg-surface-container-high border border-outline-variant/40 font-label-fine text-[10px] uppercase text-primary font-bold"
                    >
                      {q.label}
                    </button>
                  ))}
                  <input
                    type="number"
                    min={mega.min_bid}
                    max={mega.max_bid}
                    value={bidAmount}
                    onChange={(e) => setBidAmount(Number(e.target.value))}
                    disabled={isPaused}
                    className="ml-auto w-24 rounded-lg bg-surface-container-lowest border border-[#f2ca50]/40 px-2.5 py-1 text-right font-stack-counter text-xs text-primary"
                  />
                </div>

                <button
                  type="button"
                  disabled={isPaused}
                  onClick={() =>
                    submitMegaBid(Math.max(mega.min_bid, Math.min(mega.max_bid, Math.round(bidAmount))))
                  }
                  className="w-full py-2.5 rounded-xl bg-primary text-on-primary font-label-action text-xs uppercase tracking-wider font-bold hover:brightness-105 shadow-md disabled:opacity-50"
                >
                  Lock Sealed Bid (${Math.max(mega.min_bid, Math.min(mega.max_bid, Math.round(bidAmount))).toLocaleString()})
                </button>
              </div>
            ) : (
              <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/30 text-center space-y-2">
                <MaterialIcon name="hourglass_top" className="text-2xl text-primary animate-pulse" />
                <p className="text-xs text-on-surface-variant">
                  {mega.my_bid_submitted
                    ? `Your sealed bid ($${mega.my_cumulative_bid.toLocaleString()} total) is locked. Waiting for other bidders...`
                    : 'Waiting for tied 1st-place leaders to submit blind re-bids...'}
                </p>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5 justify-center">
              {mega.active_bidder_ids.map((pid) => {
                const name = room.players.find((p) => p.player_id === pid)?.display_name ?? 'Player';
                const done = mega.submitted_player_ids.includes(pid);
                return (
                  <span
                    key={pid}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-label-fine text-[10px] ${
                      done
                        ? 'bg-[#a6d0bd]/15 border-[#a6d0bd]/50 text-secondary'
                        : 'bg-surface-container border-outline-variant/30 text-on-surface-variant'
                    }`}
                  >
                    <MaterialIcon name={done ? 'check_circle' : 'schedule'} className="text-[12px]" />
                    {name}
                  </span>
                );
              })}
            </div>
          </div>
        )}

        {/* 12-Card Private Draft Grid */}
        {subphase === 'draft' && (
          <div className="space-y-3 overflow-y-auto pr-1">
            <div className="grid grid-cols-4 sm:grid-cols-6 gap-2 justify-items-center py-1">
              {mega.draft_pool.map((slot) => {
                if (slot.taken) {
                  return (
                    <div
                      key={`draft-slot-${slot.slot}`}
                      className="w-14 sm:w-16 aspect-[25/36] rounded bg-surface-container-lowest/40 border border-dashed border-outline-variant/25 flex items-center justify-center"
                    >
                      <span className="font-label-fine text-[8px] uppercase text-outline/60">
                        Picked
                      </span>
                    </div>
                  );
                }
                if (slot.card) {
                  return (
                    <div
                      key={`draft-slot-${slot.slot}`}
                      className="transition-transform hover:-translate-y-1"
                    >
                      <PlayingCard
                        card={slot.card}
                        size="md"
                        onClick={isPaused ? undefined : () => submitMegaPick(slot.slot)}
                        className="cursor-pointer ring-1 ring-[#f2ca50]/45 hover:ring-[#f2ca50]"
                      />
                    </div>
                  );
                }
                return (
                  <div
                    key={`draft-slot-${slot.slot}`}
                    className="w-14 sm:w-16 aspect-[25/36] rounded bg-surface-container-lowest border border-outline-variant/35 overflow-hidden relative shadow"
                  >
                    <img
                      src="/cards/BACK.png"
                      alt="Hidden Draft Card"
                      className="w-full h-full object-cover opacity-90"
                    />
                    <span className="absolute bottom-0.5 right-1 font-label-fine text-[8px] text-primary/70 font-bold">
                      #{slot.slot + 1}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5 justify-center pt-1 border-t border-outline-variant/20">
              <span className="font-label-fine text-[9px] uppercase text-outline mr-1">
                Pick Order:
              </span>
              {mega.draft_order.map((pid, idx) => {
                const name = room.players.find((p) => p.player_id === pid)?.display_name ?? 'Player';
                const active = pid === mega.active_drafter_id;
                return (
                  <span
                    key={pid}
                    className={`px-2 py-0.5 rounded-full font-label-fine text-[10px] border ${
                      active
                        ? 'bg-primary text-on-primary border-primary font-bold animate-pulse'
                        : 'bg-surface-container border-outline-variant/30 text-on-surface-variant'
                    }`}
                  >
                    {idx + 1}. {name}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
}
