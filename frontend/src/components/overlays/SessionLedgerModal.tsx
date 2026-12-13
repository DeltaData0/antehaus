import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { LedgerEntry } from '../../store/types';
import { MaterialIcon } from '../shared/MaterialIcon';
import { overlayFadeVariants } from '../../animations/presets';

export function SessionLedgerModal() {
  const open = useGameStore((s) => s.ledgerModalOpen);
  const setOpen = useGameStore((s) => s.setLedgerModalOpen);
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const { sendChips } = useActions();

  const [sendTarget, setSendTarget] = useState<LedgerEntry | null>(null);
  const [sendAmount, setSendAmount] = useState<number>(100);

  useEffect(() => {
    if (!open) {
      setSendTarget(null);
    }
  }, [open]);

  if (!room) return null;

  const bb = room.settings.big_blind || 20;
  const mePlayer = session
    ? room.players.find((p) => p.player_id === session.playerId)
    : undefined;
  const myStack = mePlayer?.stack ?? 0;

  const rawEntries: LedgerEntry[] =
    room.ledger && room.ledger.length > 0
      ? room.ledger
      : room.players.map((p) => ({
          player_id: p.player_id,
          display_name: p.display_name,
          seat_index: p.seat_index,
          total_buy_in: p.total_buy_in ?? p.stack + (p.pending_stack_delta ?? 0),
          current_stack: p.stack + (p.pending_stack_delta ?? 0),
          left: false,
          is_host: p.is_host,
        }));

  const rows = rawEntries
    .map((entry) => ({
      entry,
      buyIn: entry.total_buy_in,
      currentStack: entry.current_stack,
      net: entry.current_stack - entry.total_buy_in,
    }))
    .sort((a, b) => Number(Boolean(a.entry.left)) - Number(Boolean(b.entry.left)) || b.net - a.net);

  const totalInPlay = rows
    .filter((r) => !r.entry.left)
    .reduce((sum, r) => sum + r.currentStack, 0);
  const totalBuyIns = rows.reduce((sum, r) => sum + r.buyIn, 0);

  const openSendMode = (target: LedgerEntry) => {
    const defaultAmt = Math.min(myStack, Math.max(bb * 5, 100));
    setSendAmount(Math.max(1, defaultAmt));
    setSendTarget(target);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={overlayFadeVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={() => setOpen(false)}
          className="fixed inset-0 z-50 bg-surface-container-lowest/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl bg-surface-container-low border border-primary/35 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden"
          >
            <div className="px-5 py-4 bg-surface-container-lowest border-b border-outline-variant/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/40 flex items-center justify-center">
                  <MaterialIcon name="receipt_long" className="text-primary text-[18px]" />
                </div>
                <div>
                  <h2 className="font-headline-md text-lg text-on-surface leading-tight">
                    {sendTarget ? `Send Chips to ${sendTarget.display_name}` : 'Session Ledger'}
                  </h2>
                  <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline">
                    Table {room.room_id} • ${totalInPlay.toLocaleString()} Active • ${totalBuyIns.toLocaleString()} Total Buy-In
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => (sendTarget ? setSendTarget(null) : setOpen(false))}
                className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant flex items-center justify-center"
              >
                <MaterialIcon name={sendTarget ? 'arrow_back' : 'close'} className="text-[18px]" />
              </button>
            </div>

            {sendTarget ? (
              <div className="p-5 space-y-4">
                <div className="bg-surface-container p-3.5 rounded-xl border border-outline-variant/30 flex items-center justify-between">
                  <div>
                    <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline block">
                      Your Available Stack
                    </span>
                    <span className="font-stack-counter text-lg font-bold text-primary">
                      ${myStack.toLocaleString()}
                    </span>
                  </div>
                  <div className="text-right">
                    <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline block">
                      Recipient Stack
                    </span>
                    <span className="font-stack-counter text-base font-bold text-on-surface">
                      ${sendTarget.current_stack.toLocaleString()}
                    </span>
                  </div>
                </div>

                <div>
                  <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline block mb-2">
                    Select Amount to Send
                  </span>
                  <div className="grid grid-cols-4 gap-2 mb-3">
                    {[
                      { label: '1 BB', val: bb },
                      { label: '5 BB', val: bb * 5 },
                      { label: '10 BB', val: bb * 10 },
                      { label: 'Half', val: Math.floor(myStack / 2) },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        disabled={myStack <= 0}
                        onClick={() =>
                          setSendAmount(Math.max(1, Math.min(myStack, preset.val)))
                        }
                        className="py-1.5 px-2 rounded-lg bg-surface-container-high hover:bg-surface-bright border border-outline-variant/35 font-label-fine text-[10px] uppercase text-primary font-bold disabled:opacity-40"
                      >
                        {preset.label} (${Math.min(myStack, preset.val).toLocaleString()})
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center bg-surface-container-lowest border border-outline-variant/40 rounded-xl px-3.5 py-2.5">
                    <span className="text-outline font-stack-counter mr-1.5">$</span>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, myStack)}
                      value={sendAmount}
                      onChange={(e) =>
                        setSendAmount(Math.max(0, Math.min(myStack, Number(e.target.value) || 0)))
                      }
                      className="w-full bg-transparent text-primary font-stack-counter text-lg font-bold focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setSendTarget(null)}
                    className="flex-1 py-2.5 rounded-xl bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-action text-xs uppercase font-bold"
                  >
                    Back to Ledger
                  </button>
                  <button
                    type="button"
                    disabled={sendAmount <= 0 || sendAmount > myStack}
                    onClick={() => {
                      sendChips(sendTarget.player_id, sendAmount);
                      setSendTarget(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase font-bold disabled:opacity-40"
                  >
                    Send ${sendAmount.toLocaleString()}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-4 max-h-[65vh] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-surface-container-lowest text-outline font-label-fine text-[10px] uppercase tracking-wider">
                      <th className="py-2 px-3 rounded-l-lg">Player</th>
                      <th className="py-2 px-3 text-right">Total Buy-In</th>
                      <th className="py-2 px-3 text-right">Stack</th>
                      <th className="py-2 px-3 text-right">Net P&amp;L</th>
                      <th className="py-2 px-3 text-right rounded-r-lg">Send</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container text-xs">
                    {rows.map(({ entry, buyIn, currentStack, net }) => {
                      const isSelf = session?.playerId === entry.player_id;
                      const canSend = Boolean(
                        !isSelf && !entry.left && mePlayer && mePlayer.seat_index !== null && myStack > 0
                      );
                      return (
                        <tr
                          key={`${entry.player_id}-${entry.left ? 'left' : 'active'}`}
                          className={
                            entry.left
                              ? 'opacity-65 bg-surface-container-lowest/40'
                              : isSelf
                                ? 'bg-primary/5'
                                : 'hover:bg-surface-container/40'
                          }
                        >
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded bg-surface-container text-[10px] font-label-fine flex items-center justify-center text-outline font-bold">
                                #{(entry.seat_index ?? 0) + 1}
                              </span>
                              <span className="font-label-action font-semibold text-on-surface">
                                {entry.display_name}
                                {isSelf ? ' (You)' : ''}
                              </span>
                              {entry.is_host && (
                                <span className="px-1.5 py-0.2 rounded bg-primary/20 text-primary font-label-fine text-[8px] uppercase font-bold">
                                  Host
                                </span>
                              )}
                              {entry.left && (
                                <span className="px-1.5 py-0.2 rounded bg-surface-container-highest text-outline font-label-fine text-[8px] uppercase font-bold">
                                  Left
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right font-stack-counter text-on-surface-variant">
                            ${buyIn.toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right font-stack-counter text-primary font-bold">
                            ${currentStack.toLocaleString()}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right font-stack-counter font-bold ${
                              net > 0
                                ? 'text-secondary'
                                : net < 0
                                  ? 'text-error'
                                  : 'text-outline'
                            }`}
                          >
                            {net > 0 ? '+' : net < 0 ? '-' : ''}$
                            {Math.abs(net).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {canSend ? (
                              <button
                                type="button"
                                onClick={() => openSendMode(entry)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-secondary-container/80 hover:bg-secondary text-secondary-fixed hover:text-on-secondary border border-secondary/35 font-label-fine text-[9px] uppercase font-bold transition-colors"
                              >
                                <MaterialIcon name="send" className="text-[11px]" />
                                Send
                              </button>
                            ) : (
                              <span className="text-outline/40 font-label-fine text-[10px]">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
