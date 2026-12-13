import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useTimer } from '../../hooks/useTimer';
import { MaterialIcon } from '../shared/MaterialIcon';

/**
 * Displays a 3-second centered popup announcing the selected game mode
 * before hole cards are dealt whenever the game mode changes.
 */
export function ModeAnnouncementPopup() {
  const room = useGameStore((s) => s.room);
  const { secondsLeft } = useTimer();

  const isAnnouncing = room?.status === 'mode_announce';
  const sel = room?.mode_selection;
  const activeSettings = room?.pending_settings ?? room?.settings;
  const activeSpecials: string[] = [];
  if (activeSettings?.bounty_72o_enabled) {
    activeSpecials.push(`72o Bounty (${activeSettings.bounty_72o_bb ?? 2} BB)`);
  }
  if (activeSettings?.duplicate_card_enabled) {
    activeSpecials.push('Duplicate Card (5-of-a-Kind)');
  }
  if (activeSettings?.wild_ace_enabled) {
    activeSpecials.push('Wild Ace');
  }

  return (
    <AnimatePresence>
      {isAnnouncing && sel?.announced_mode && (
        <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0, scale: 0.88, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: -8 }}
            transition={{ type: 'spring', stiffness: 320, damping: 24 }}
            className="bg-surface-container-lowest/95 backdrop-blur-2xl border-2 border-primary/70 rounded-2xl px-8 py-6 text-center shadow-[0_24px_70px_rgba(0,0,0,0.92),0_0_40px_rgba(242,202,80,0.25)] max-w-md w-full"
          >
            <div className="w-11 h-11 mx-auto mb-3 rounded-xl bg-primary/15 border border-primary/40 flex items-center justify-center">
              <MaterialIcon name="playing_cards" className="text-primary text-2xl" />
            </div>
            <span className="font-label-fine text-[10px] uppercase tracking-[0.25em] text-secondary font-bold">
              {sel.tag || sel.category || 'Next Game Mode'}
            </span>
            <h2 className="font-headline-lg text-2xl md:text-3xl text-primary mt-1 tracking-wide">
              {sel.label ?? sel.announced_mode}
            </h2>
            {activeSpecials.length > 0 && (
              <div className="mt-3 pt-3 border-t border-outline-variant/25">
                <span className="font-label-fine text-[9px] uppercase tracking-widest text-outline block mb-1.5">
                  Active Special Settings
                </span>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {activeSpecials.map((label) => (
                    <span
                      key={label}
                      className="px-2.5 py-0.5 rounded-full bg-primary/15 border border-primary/45 font-label-fine text-[10px] text-primary font-bold"
                    >
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}
            <p className="font-label-fine text-[11px] text-on-surface-variant uppercase tracking-widest mt-3">
              Dealing cards in {Math.max(1, secondsLeft)}s…
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

