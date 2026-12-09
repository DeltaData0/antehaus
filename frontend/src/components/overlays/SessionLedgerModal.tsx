import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { MaterialIcon } from '../shared/MaterialIcon';
import { overlayFadeVariants } from '../../animations/presets';

export function SessionLedgerModal() {
  const open = useGameStore((s) => s.ledgerModalOpen);
  const setOpen = useGameStore((s) => s.setLedgerModalOpen);
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);

  if (!room) return null;

  const rows = [...room.players]
    .map((p) => {
      const effectiveStack = p.stack + (p.pending_stack_delta ?? 0);
      const buyIn = p.total_buy_in ?? effectiveStack;
      const net = effectiveStack - buyIn;
      return {
        player: p,
        buyIn,
        currentStack: effectiveStack,
        net,
      };
    })
    .sort((a, b) => b.net - a.net);

  const totalInPlay = rows.reduce((sum, r) => sum + r.currentStack, 0);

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
            className="w-full max-w-xl bg-surface-container-low border border-primary/35 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.9)] overflow-hidden"
          >
            <div className="px-5 py-4 bg-surface-container-lowest border-b border-outline-variant/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/40 flex items-center justify-center">
                  <MaterialIcon name="receipt_long" className="text-primary text-[18px]" />
                </div>
                <div>
                  <h2 className="font-headline-md text-lg text-on-surface leading-tight">
                    Session Ledger
                  </h2>
                  <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline">
                    Table {room.room_id} • ${totalInPlay.toLocaleString()} Chips in Play
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant flex items-center justify-center"
              >
                <MaterialIcon name="close" className="text-[18px]" />
              </button>
            </div>

            <div className="p-4 max-h-[65vh] overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-surface-container-lowest text-outline font-label-fine text-[10px] uppercase tracking-wider">
                    <th className="py-2 px-3 rounded-l-lg">Player</th>
                    <th className="py-2 px-3 text-right">Total Buy-In</th>
                    <th className="py-2 px-3 text-right">Current Stack</th>
                    <th className="py-2 px-3 text-right rounded-r-lg">Net P&amp;L</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-surface-container text-xs">
                  {rows.map(({ player, buyIn, currentStack, net }) => {
                    const isSelf = session?.playerId === player.player_id;
                    return (
                      <tr
                        key={player.player_id}
                        className={isSelf ? 'bg-primary/5' : 'hover:bg-surface-container/40'}
                      >
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-2">
                            <span className="w-5 h-5 rounded bg-surface-container text-[10px] font-label-fine flex items-center justify-center text-outline font-bold">
                              #{(player.seat_index ?? 0) + 1}
                            </span>
                            <span className="font-label-action font-semibold text-on-surface">
                              {player.display_name}
                              {isSelf ? ' (You)' : ''}
                            </span>
                            {player.is_host && (
                              <span className="px-1.5 py-0.2 rounded bg-primary/20 text-primary font-label-fine text-[8px] uppercase font-bold">
                                Host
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
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
