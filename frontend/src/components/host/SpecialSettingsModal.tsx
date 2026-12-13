import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { MaterialIcon } from '../shared/MaterialIcon';
import { overlayFadeVariants } from '../../animations/presets';

interface SpecialSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border transition-colors duration-200 focus:outline-none ${
        checked
          ? 'bg-primary border-primary shadow-[0_0_12px_rgba(242,202,80,0.4)]'
          : 'bg-surface-container-highest border-outline-variant/50'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-surface-container-lowest shadow transition-transform duration-200 mt-[1px] ${
          checked ? 'translate-x-5' : 'translate-x-[1px]'
        }`}
      />
    </button>
  );
}

/**
 * Global Special Settings modal toggled by Host across every game mode.
 */
export function SpecialSettingsModal({ open, onClose }: SpecialSettingsModalProps) {
  const room = useGameStore((s) => s.room);
  const { updateSettings } = useActions();

  if (!room) return null;

  const active = room.pending_settings ?? room.settings;
  const bountyEnabled = Boolean(active.bounty_72o_enabled);
  const bountyBb = active.bounty_72o_bb ?? 2;
  const duplicateCard = Boolean(active.duplicate_card_enabled);
  const wildAce = Boolean(active.wild_ace_enabled);
  const isMidHand =
    room.status === 'playing' ||
    room.status === 'paused' ||
    room.status === 'rabbit_vote' ||
    room.status === 'mode_select' ||
    room.status === 'kill_card_select';

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          variants={overlayFadeVariants}
          initial="initial"
          animate="animate"
          exit="exit"
          onClick={onClose}
          className="fixed inset-0 z-[60] bg-surface-container-lowest/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <motion.div
            initial={{ scale: 0.94, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.94, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-surface-container-low border border-primary/45 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.92)] overflow-hidden"
          >
            <div className="px-5 py-4 bg-surface-container-lowest border-b border-outline-variant/30 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/40 flex items-center justify-center">
                  <MaterialIcon name="auto_awesome" className="text-primary text-[20px]" />
                </div>
                <div>
                  <h2 className="font-headline-md text-lg text-on-surface leading-tight">
                    Special Settings
                  </h2>
                  <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline">
                    Table-wide modifiers ({isMidHand ? 'staged next hand' : 'active immediately'})
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface-variant flex items-center justify-center"
              >
                <MaterialIcon name="close" className="text-[18px]" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[70vh] overflow-y-auto">
              {/* 1. 72o Bounty */}
              <div className="bg-surface-container p-4 rounded-xl border border-outline-variant/30 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-label-action text-sm font-bold text-primary">
                        72o Bounty
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-primary/15 border border-primary/35 font-label-fine text-[9px] uppercase text-primary font-bold">
                        {bountyBb} BB / Player
                      </span>
                    </div>
                    <p className="font-body-md text-xs text-on-surface-variant mt-1 leading-relaxed">
                      Win any hand at Showdown or uncontested fold while holding strictly 7 and 2
                      offsuit to collect this bounty from every dealt player.
                    </p>
                  </div>
                  <ToggleSwitch
                    label="Toggle 72o Bounty"
                    checked={bountyEnabled}
                    onChange={(next) => updateSettings({ bounty_72o_enabled: next })}
                  />
                </div>

                {bountyEnabled && (
                  <div className="pt-2.5 border-t border-outline-variant/25 flex items-center justify-between gap-3">
                    <span className="font-label-fine text-[10px] uppercase tracking-wider text-on-surface-variant">
                      Bounty Amount (Big Blinds):
                    </span>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={bountyBb}
                        onChange={(e) =>
                          updateSettings({
                            bounty_72o_bb: Math.min(100, Math.max(1, Number(e.target.value) || 1)),
                          })
                        }
                        className="w-20 bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-2.5 py-1 text-center font-stack-counter text-sm font-bold text-primary focus:outline-none focus:border-primary"
                      />
                      <span className="font-label-fine text-[10px] text-outline uppercase">BB</span>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Duplicate Card */}
              <div className="bg-surface-container p-4 rounded-xl border border-outline-variant/30 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-label-action text-sm font-bold text-on-surface">
                      Duplicate Card
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-secondary-container/70 text-secondary font-label-fine text-[9px] uppercase font-bold">
                      5-of-a-Kind Top
                    </span>
                  </div>
                  <p className="font-body-md text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Duplicates 1 random card from the standard 52 with the exact same suit and rank
                    with no indicator. Jokers (in wild games) are added afterward; Five of a Kind
                    becomes the top hand.
                  </p>
                </div>
                <ToggleSwitch
                  label="Toggle Duplicate Card"
                  checked={duplicateCard}
                  onChange={(next) => updateSettings({ duplicate_card_enabled: next })}
                />
              </div>

              {/* 3. Wild Ace */}
              <div className="bg-surface-container p-4 rounded-xl border border-outline-variant/30 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-label-action text-sm font-bold text-on-surface">
                      Wild Ace
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-primary/15 border border-primary/35 text-primary font-label-fine text-[9px] uppercase font-bold">
                      Any-Suit Ace
                    </span>
                  </div>
                  <p className="font-body-md text-xs text-on-surface-variant mt-1 leading-relaxed">
                    Adds an extra Wild Ace (`A✦`) to the deck that can act as an Ace of any suit
                    (`♠/♥/♦/♣`). Added after Duplicate Card so it can never be duplicated.
                  </p>
                </div>
                <ToggleSwitch
                  label="Toggle Wild Ace"
                  checked={wildAce}
                  onChange={(next) => updateSettings({ wild_ace_enabled: next })}
                />
              </div>
            </div>

            <div className="px-5 py-3.5 bg-surface-container-lowest border-t border-outline-variant/30 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-wider font-bold"
              >
                Done
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
