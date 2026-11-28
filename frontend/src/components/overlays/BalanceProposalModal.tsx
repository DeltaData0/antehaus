import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { MaterialIcon } from '../shared/MaterialIcon';

/**
 * Prompts a player to approve or decline when the Host proposes setting
 * their exact chip balance to a new value.
 */
export function BalanceProposalModal() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const { respondBalanceProposal } = useActions();

  if (!room || !session) return null;
  const me = room.players.find((p) => p.player_id === session.playerId);
  if (!me || me.pending_balance_proposal === undefined || me.pending_balance_proposal === null) {
    return null;
  }

  const proposed = me.pending_balance_proposal;
  const diff = proposed - me.stack;
  const isMidHand =
    room.status === 'playing' ||
    room.status === 'paused' ||
    room.status === 'rabbit_vote' ||
    room.status === 'mode_select' ||
    room.status === 'mode_announce';

  return (
    <div className="fixed inset-0 z-50 bg-surface-container-lowest/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-surface-container-low border border-primary/50 rounded-2xl p-6 shadow-2xl">
        <div className="flex items-center gap-2 mb-3">
          <MaterialIcon name="account_balance_wallet" className="text-primary text-2xl" />
          <h2 className="font-headline-md text-xl text-primary">Balance Change Request</h2>
        </div>

        <p className="text-xs text-on-surface-variant leading-relaxed">
          The Table Host proposed updating your chip stack
          {isMidHand ? ' (takes effect next hand)' : ''}:
        </p>

        <div className="my-4 bg-surface-container rounded-xl p-3.5 border border-outline-variant/30 flex items-center justify-between">
          <div>
            <span className="font-label-fine text-[10px] uppercase text-outline block">Current</span>
            <span className="font-stack-counter text-base font-bold text-on-surface">
              ${me.stack.toLocaleString()}
            </span>
          </div>
          <MaterialIcon name="arrow_forward" className="text-primary text-lg" />
          <div className="text-right">
            <span className="font-label-fine text-[10px] uppercase text-outline block">
              Proposed ({diff >= 0 ? '+' : ''}
              {diff.toLocaleString()})
            </span>
            <span className="font-stack-counter text-base font-bold text-primary">
              ${proposed.toLocaleString()}
            </span>
          </div>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => respondBalanceProposal(false)}
            className="flex-1 py-2.5 rounded-xl bg-surface-container-high hover:bg-error-container text-error text-xs font-label-action uppercase font-bold transition-colors"
          >
            Decline
          </button>
          <button
            type="button"
            onClick={() => respondBalanceProposal(true)}
            className="flex-1 py-2.5 rounded-xl bg-primary-container hover:bg-primary text-on-primary text-xs font-label-action uppercase font-bold transition-colors"
          >
            Approve
          </button>
        </div>
      </div>
    </div>
  );
}

