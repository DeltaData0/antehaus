import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { MaterialIcon } from '../shared/MaterialIcon';

export function ModeSelectionOverlay() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const { selectModeForHand, castModePollVote } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const [categoryFilter, setCategoryFilter] = useState<string>('all');

  const sel = room?.mode_selection;
  const availableModes = room?.available_modes ?? [];
  const categories = room?.mode_categories ?? [];

  const filteredPickerModes = useMemo(() => {
    const allowedSet = new Set(sel?.options ?? []);
    return availableModes.filter(
      (m) =>
        (allowedSet.size === 0 || allowedSet.has(m.name)) &&
        (categoryFilter === 'all' || m.category === categoryFilter)
    );
  }, [availableModes, sel?.options, categoryFilter]);

  if (!room || !session || room.status !== 'mode_select' || !sel) return null;

  const isPolling = sel.policy === 'polling';
  const isPicker = sel.selector_id === session.playerId;

  if (isPolling) {
    const options = (sel.options ?? [])
      .map((name) => availableModes.find((m) => m.name === name))
      .filter((m): m is NonNullable<typeof m> => Boolean(m));
    const votes = sel.votes ?? {};
    const totalVotes = Object.keys(votes).length;
    const myVote = votes[session.playerId];
    const canVote = (sel.voter_ids ?? []).includes(session.playerId);

    return (
      <div className="fixed inset-0 z-40 bg-surface-container-lowest/75 backdrop-blur-md flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-xl bg-surface-container-low border border-primary/40 rounded-2xl p-5 shadow-[0_24px_60px_rgba(0,0,0,0.9)] max-h-[85vh] flex flex-col"
        >
          <div className="flex items-center justify-between gap-3 mb-3 flex-shrink-0">
            <div className="min-w-0">
              <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
                Weighted Mode Poll
              </span>
              <h2 className="font-headline-md text-xl text-on-surface">
                Vote for the Next Hand&apos;s Game Mode
              </h2>
              <p className="text-[11px] text-on-surface-variant">
                More votes increase selection probability.
              </p>
            </div>
            <span className="font-stack-counter text-xs font-bold px-3 py-1 rounded-full bg-surface-container text-primary flex-shrink-0">
              {isPaused ? 'PAUSED' : `${secondsLeft}s`}
            </span>
          </div>

          <div className="space-y-2 mt-2 overflow-y-auto pr-1">
            {options.map((m) => {
              const voterEntries = Object.entries(votes).filter(([, modeName]) => modeName === m.name);
              const count = voterEntries.length;
              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
              const votedThis = myVote === m.name;
              const voterInitials = voterEntries.map(([pid]) => {
                const name = room.players.find((pl) => pl.player_id === pid)?.display_name?.trim() || '?';
                return { pid, name, initial: name.charAt(0).toUpperCase() };
              });
              return (
                <button
                  key={m.name}
                  type="button"
                  disabled={isPaused || !canVote}
                  onClick={() => castModePollVote(m.name)}
                  className={`w-full text-left rounded-xl p-3 border transition-all relative overflow-hidden ${
                    votedThis
                      ? 'bg-surface-container-highest border-primary shadow-md'
                      : 'bg-surface-container border-outline-variant/25 hover:bg-surface-container-high'
                  } disabled:opacity-70`}
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-[#f2ca50]/10 transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                  <div className="relative flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className={`font-label-action text-sm font-bold truncate ${votedThis ? 'text-primary' : 'text-on-surface'}`}>
                          {m.label}
                        </span>
                        <span className="font-label-fine text-[9px] uppercase px-1.5 py-0.5 rounded bg-surface-container-lowest text-outline flex-shrink-0">
                          {m.tag || m.category}
                        </span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant mt-0.5 truncate" title={m.description}>
                        {m.description}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      {voterInitials.length > 0 && (
                        <div className="flex items-center -space-x-1">
                          {voterInitials.map((v) => (
                            <span
                              key={v.pid}
                              title={v.name}
                              className="w-5 h-5 rounded-full bg-surface-container-lowest border border-[#f2ca50]/60 text-[10px] font-bold text-primary flex items-center justify-center shadow-sm"
                            >
                              {v.initial}
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="text-right">
                        <span className="font-stack-counter text-sm font-bold text-primary block">
                          {count} {count === 1 ? 'vote' : 'votes'}
                        </span>
                        <span className="font-label-fine text-[10px] text-outline">
                          {totalVotes > 0 ? `${count}/${totalVotes} odds` : 'Tap to vote'}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </motion.div>
      </div>
    );
  }

  // Dealer Selection or Winner's Choice
  const roleLabel = sel.policy === 'winner' ? "Winner's Choice" : 'Dealer Choice';

  return (
    <div className="fixed inset-0 z-40 bg-surface-container-lowest/75 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        className="w-full max-w-xl bg-surface-container-low border border-primary/40 rounded-2xl p-5 shadow-[0_24px_60px_rgba(0,0,0,0.9)] max-h-[85vh] flex flex-col"
      >
        <div className="flex items-center justify-between mb-3">
          <div>
            <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
              {roleLabel}
            </span>
            <h2 className="font-headline-md text-xl text-on-surface">
              {isPicker
                ? 'Choose the Next Game Mode'
                : `Waiting for ${sel.selector_name ?? 'Picker'} to Choose…`}
            </h2>
          </div>
          <span className="font-stack-counter text-xs font-bold px-3 py-1 rounded-full bg-surface-container text-primary">
            {isPaused ? 'PAUSED' : `${secondsLeft}s`}
          </span>
        </div>

        {isPicker ? (
          <>
            {categories.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-full font-label-fine text-[10px] uppercase font-bold transition-colors ${
                      categoryFilter === cat.id
                        ? 'bg-primary text-on-primary'
                        : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}

            <div className="overflow-y-auto space-y-2 pr-1">
              {filteredPickerModes.map((m) => (
                <button
                  key={m.name}
                  type="button"
                  disabled={isPaused}
                  onClick={() => selectModeForHand(m.name)}
                  className="w-full text-left p-3 rounded-xl bg-surface-container hover:bg-surface-container-high border border-outline-variant/25 hover:border-primary/50 transition-all"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-label-action text-sm font-bold text-on-surface">
                      {m.label}
                    </span>
                    <span className="font-label-fine text-[10px] uppercase text-primary font-bold">
                      {m.tag || m.category}
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant mt-0.5">{m.description}</p>
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="py-8 flex flex-col items-center text-center gap-2">
            <MaterialIcon name="style" className="text-4xl text-primary animate-pulse" />
            <p className="text-xs text-on-surface-variant">
              {sel.selector_name ?? 'The selected player'} is picking the next poker variant.
            </p>
          </div>
        )}
      </motion.div>
    </div>
  );
}

