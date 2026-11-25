import { useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { MaterialIcon } from '../shared/MaterialIcon';

export function RebuyModal() {
  const open = useGameStore((s) => s.rebuyModalOpen);
  const setOpen = useGameStore((s) => s.setRebuyModalOpen);
  const { requestRebuy } = useActions();
  const [amount, setAmount] = useState(2000);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-surface-container-lowest/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-surface-container-low border border-outline-variant/40 rounded-xl p-6 shadow-2xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-headline-md text-xl text-primary">Request Rebuy</h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-outline hover:text-on-surface"
          >
            <MaterialIcon name="close" className="text-[20px]" />
          </button>
        </div>
        <p className="text-xs text-on-surface-variant mb-4">
          Your stack reached 0. Send a top-up request to the Table Host to return to action.
        </p>
        <div className="flex items-center bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2 mb-4">
          <span className="text-outline font-stack-counter mr-1">$</span>
          <input
            type="number"
            min={100}
            step={100}
            value={amount}
            onChange={(e) => setAmount(Math.max(100, Number(e.target.value) || 100))}
            className="w-full bg-transparent text-primary font-stack-counter text-base font-bold focus:outline-none"
          />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="flex-1 py-2 rounded-lg bg-surface-container-high text-on-surface text-xs font-label-action uppercase"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              requestRebuy(amount);
              setOpen(false);
            }}
            className="flex-1 py-2 rounded-lg bg-primary-container text-on-primary text-xs font-label-action uppercase font-bold"
          >
            Send Request
          </button>
        </div>
      </div>
    </div>
  );
}

