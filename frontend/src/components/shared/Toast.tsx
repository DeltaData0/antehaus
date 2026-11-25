import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { MaterialIcon } from './MaterialIcon';

export function ToastStack() {
  const toasts = useGameStore((s) => s.toasts);
  const dismissToast = useGameStore((s) => s.dismissToast);

  return (
    <div className="fixed top-16 right-4 z-[70] flex flex-col gap-2 pointer-events-none">
      <AnimatePresence>
        {toasts.map((toast) => {
          const colors =
            toast.kind === 'error'
              ? 'bg-error-container/95 text-on-error-container border-error/40'
              : toast.kind === 'gold'
                ? 'bg-surface-container-high/95 text-primary border-primary/40'
                : 'bg-surface-container/95 text-on-surface border-outline-variant/40';
          return (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, x: 24, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, x: 24, scale: 0.95 }}
              className={`pointer-events-auto flex items-center gap-2 px-3 py-2 rounded-lg border backdrop-blur-md shadow-xl text-xs font-label-action ${colors}`}
            >
              <MaterialIcon
                name={toast.kind === 'error' ? 'error' : toast.kind === 'gold' ? 'auto_awesome' : 'info'}
                className="text-[16px]"
              />
              <span>{toast.message}</span>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                className="ml-1 opacity-70 hover:opacity-100"
              >
                <MaterialIcon name="close" className="text-[14px]" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

