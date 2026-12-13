import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { CategoryMeta, GameModeName, ModeMeta } from '../../store/types';
import { MaterialIcon } from '../shared/MaterialIcon';
import { overlayFadeVariants } from '../../animations/presets';

interface ModeRuleSpec {
  deal: string;
  flow: string;
  showdown: string;
}

const MODE_RULES: Record<GameModeName, ModeRuleSpec> = {
  holdem: {
    deal: '2 private hole cards + 5 community cards.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting.',
    showdown: 'Best 5-card hand using 0, 1, or 2 hole cards.',
  },
  tictactoe: {
    deal: '2 private hole cards + 3x3 community grid (9 cards total).',
    flow: 'Preflop Bet -> Flop opens 4 corners -> Turn opens 4 middle edges (hollow square) -> River opens the center card.',
    showdown: 'Must use exact 2 hole cards + 3 community cards forming any straight Tic-Tac-Toe line (3 rows, 3 columns, or 2 diagonals).',
  },
  double_pot: {
    deal: '2 private hole cards + 2 separate 5-card community boards.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting across both boards.',
    showdown: 'Pot splits 50/50 between Board 1 winner and Board 2 winner.',
  },
  three_two_one: {
    deal: '6 hole cards + 3 simultaneous community boards (Max 6 players).',
    flow: 'Preflop -> Flop -> Turn -> River, then 3+2+1 card split into Board 1, Board 2, and Board 3.',
    showdown: 'Turnwise 5s reveals top-down: B1 exact 3+2, B2 exact 2+3, B3 exact 1+4.',
  },
  seven_card_double: {
    deal: '7 hole cards + 5 community cards (Max 6 players).',
    flow: 'Preflop -> Flop -> Turn -> River betting, then split 2 Hold’em + 5 In-Hand cards.',
    showdown: 'Turnwise 5s reveals: Hold’em pot (50%) + 5-Card In-Hand Poker pot (50%).',
  },
  hilo_holdem: {
    deal: '4 hole cards + 5 community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then split 2 High + 2 Low Hold’em.',
    showdown: '0/1/2 hole cards allowed per side. Best High (50%) & 2-7 Worst Hand (50%). Turnwise 5s reveal.',
  },
  omaha: {
    deal: '4 hole cards + 5 community cards.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting.',
    showdown: 'Must use exact 2 hole cards + 3 community cards.',
  },
  pineapple: {
    deal: '3 hole cards + 5 community cards.',
    flow: 'Preflop betting -> Flop betting -> mandatory discard of 1 hole card -> Turn -> River.',
    showdown: 'Must use exact 2 remaining hole cards + 3 community cards.',
  },
  hilo_omaha: {
    deal: '4 hole cards + 5 community cards.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting.',
    showdown: 'Exact 2+3 on both sides: High (50%) & 2-7 No-Qualifier Worst Hand (50%, Ace high). Turnwise 5s reveal.',
  },
  joker_holdem: {
    deal: '2 hole cards + 5 community cards (1–4 Wild Jokers in deck).',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting.',
    showdown: 'Best 5 cards; Jokers substitute for any card (Five of a Kind beats Royal Flush).',
  },
  pokerpatti: {
    deal: '5 hole cards + 5 community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then split 3 Teen Patti + 2 Hold’em.',
    showdown: 'Turnwise 5s reveals: Hold’em pot (50%) + 3-Card Teen Patti pot (50%).',
  },
  poker21: {
    deal: '4 hole cards + 5 community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then split 2 Hold’em + 2 Blackjack.',
    showdown: 'Hold’em pot (50%) + Blackjack <= 21 pot (50%, A+A = 12). Turnwise 5s reveal.',
  },
  five55: {
    deal: '5 hole cards + 5 community cards.',
    flow: 'Preflop -> Flop -> Turn -> River, then split 3 Target-555 + 2 Hold’em.',
    showdown: 'Hold’em (50%) + closest 3-digit number to 555 (50%; A=1, 10/J/Q/K=0). Turnwise 5s reveal.',
  },
  seven77: {
    deal: '5 hole cards + 5 community cards.',
    flow: 'Preflop -> Flop -> Turn -> River, then split 3 Target-777 + 2 Hold’em.',
    showdown: 'Hold’em (50%) + closest 3-digit number to 777 (50%; A=1, 10/J/Q/K=0). Turnwise 5s reveal.',
  },
  nine99: {
    deal: '5 hole cards + 5 community cards.',
    flow: 'Preflop -> Flop -> Turn -> River, then split 3 Target-999 + 2 Hold’em.',
    showdown: 'Hold’em (50%) + closest 3-digit number to 999 (50%; A=1, 10/J/Q/K=0). Turnwise 5s reveal.',
  },
  five_card_draw: {
    deal: '5 hole cards each, no community cards (Max 5 players).',
    flow: 'Pre-Draw Bet -> Swap 0–5 cards -> Post-Draw Bet.',
    showdown: 'Best 5-card in-hand poker combination wins.',
  },
  blackjack_mayhem: {
    deal: '2 initial hole cards + 5 community cards (Max 6 players).',
    flow: 'Preflop Bet -> Blackjack Hit/Stand (>21 busts/folds; hitting 21 or standing on Natural 21 collects BB bounty) -> Flop -> Turn -> River.',
    showdown: 'Must use exact 2 hole cards + 3 community cards.',
  },
  roulette_flop: {
    deal: '2 private hole cards + 5 community cards.',
    flow: 'Preflop Bet -> blind 4-suit pick -> reveal suits together -> Flop reveals 1 card every 1.5s (0 = pay 1 BB & fold; 1 = safe; 2 = +1 BB bounty/player; 3 = win pot!) -> Flop -> Turn -> River.',
    showdown: 'Standard best 5-card Texas Hold’em hand wins (unless 3-suit Flop already ended the hand).',
  },
  kill_card: {
    deal: 'Dealer picks 1 of 13 Kill Ranks (2–A) before 2 hole cards + 5 community cards are dealt.',
    flow: 'Standard Preflop -> Flop -> Turn -> River Hold’em betting.',
    showdown: 'Best 5-card hand wins. Any pot winner (showdown or fold-out win) holding the Kill Rank collects 1 BB from every dealt player.',
  },
};

const FALLBACK_CATEGORIES: CategoryMeta[] = [
  { id: 'all', label: 'All' },
  { id: 'holdem', label: "Hold'em" },
  { id: 'omaha', label: 'Omaha' },
  { id: 'wilds', label: 'Wilds' },
  { id: 'multimodes', label: 'Multi-Modes' },
  { id: 'draw', label: 'Draw' },
  { id: 'special', label: 'Special' },
];

export function ModesGuideModal() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const open = useGameStore((s) => s.modesModalOpen);
  const setOpen = useGameStore((s) => s.setModesModalOpen);
  const [catFilter, setCatFilter] = useState<string>('all');
  const [selectedMode, setSelectedMode] = useState<ModeMeta | null>(null);

  const modes = room?.available_modes ?? [];
  const categories = room?.mode_categories ?? FALLBACK_CATEGORIES;

  const filteredModes = useMemo(
    () => modes.filter((m) => catFilter === 'all' || m.category === catFilter),
    [modes, catFilter]
  );

  if (!room) return null;

  const hand = room.hand;
  const phase = hand?.phase ?? '';
  const isPlaying = room.status === 'playing' || room.status === 'paused';
  const isBettingPhase =
    phase === 'preflop' ||
    phase === 'flop' ||
    phase === 'turn' ||
    phase === 'river' ||
    phase === 'predraw' ||
    phase === 'postdraw';
  const isMyBetTurn = Boolean(isPlaying && isBettingPhase && hand?.active_player_id === session?.playerId && hand?.turn_info);
  const hasPreActionBar = Boolean(
    isPlaying &&
      hand &&
      (isBettingPhase || phase === 'blackjack_hit') &&
      hand.active_player_id !== session?.playerId &&
      room.players.find((p) => p.player_id === session?.playerId)?.status !== 'folded'
  );

  const buttonPosClass = isMyBetTurn
    ? 'bottom-[138px] right-3 md:bottom-4 md:right-[354px]'
    : hasPreActionBar
      ? 'bottom-14 right-3 md:bottom-16 md:right-4'
      : 'bottom-2 right-3 md:bottom-4 md:right-4';

  const activeSpec = selectedMode ? MODE_RULES[selectedMode.name] : null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSelectedMode(null);
          setOpen(true);
        }}
        className={`fixed ${buttonPosClass} z-30 flex items-center gap-1.5 bg-surface-container-low/95 hover:bg-surface-container border border-primary/40 hover:border-primary px-3 py-1.5 rounded-xl shadow-[0_8px_24px_rgba(0,0,0,0.8)] font-label-action text-xs uppercase tracking-wider text-primary font-bold transition-all`}
      >
        <MaterialIcon name="menu_book" className="text-[16px]" />
        <span>Modes</span>
      </button>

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
              className="w-full max-w-2xl bg-surface-container-low border border-primary/35 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.92)] overflow-hidden flex flex-col max-h-[82vh]"
            >
              <div className="px-5 py-4 bg-surface-container-lowest border-b border-outline-variant/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  {selectedMode ? (
                    <button
                      type="button"
                      onClick={() => setSelectedMode(null)}
                      className="w-8 h-8 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary flex items-center justify-center"
                      title="Back to Modes List"
                    >
                      <MaterialIcon name="arrow_back" className="text-[18px]" />
                    </button>
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-primary/15 border border-primary/40 flex items-center justify-center">
                      <MaterialIcon name="menu_book" className="text-primary text-[18px]" />
                    </div>
                  )}
                  <div>
                    <h2 className="font-headline-md text-lg text-on-surface leading-tight">
                      {selectedMode ? selectedMode.label : 'Game Modes & Rules'}
                    </h2>
                    <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline">
                      {selectedMode
                        ? `${selectedMode.category.toUpperCase()} • ${selectedMode.tag || 'Variant'}`
                        : 'Select any game mode to view its rules'}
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

              {selectedMode ? (
                <div className="p-5 overflow-y-auto space-y-4">
                  <p className="font-body-md text-xs md:text-sm text-on-surface-variant leading-relaxed">
                    {selectedMode.description}
                  </p>

                  {activeSpec && (
                    <div className="grid grid-cols-1 gap-3">
                      <div className="bg-surface-container p-3.5 rounded-xl border border-outline-variant/25">
                        <span className="font-label-fine text-[10px] uppercase tracking-wider text-primary font-bold block mb-1">
                          Deal &amp; Cards
                        </span>
                        <p className="text-xs text-on-surface leading-relaxed">{activeSpec.deal}</p>
                      </div>
                      <div className="bg-surface-container p-3.5 rounded-xl border border-outline-variant/25">
                        <span className="font-label-fine text-[10px] uppercase tracking-wider text-secondary font-bold block mb-1">
                          Streets &amp; Action
                        </span>
                        <p className="text-xs text-on-surface leading-relaxed">{activeSpec.flow}</p>
                      </div>
                      <div className="bg-surface-container p-3.5 rounded-xl border border-outline-variant/25">
                        <span className="font-label-fine text-[10px] uppercase tracking-wider text-primary font-bold block mb-1">
                          Showdown Rule
                        </span>
                        <p className="text-xs text-on-surface leading-relaxed">{activeSpec.showdown}</p>
                      </div>
                    </div>
                  )}

                  {selectedMode.max_players_limit !== null && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/15 border border-primary/35 font-label-fine text-[10px] text-primary uppercase font-bold">
                      <MaterialIcon name="group" className="text-[14px]" />
                      Max {selectedMode.max_players_limit} Players
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-4 flex flex-col gap-3 overflow-hidden">
                  {(() => {
                    const eff = room.pending_settings ?? room.settings;
                    const activeSpecials: string[] = [];
                    if (eff.bounty_72o_enabled) activeSpecials.push(`72o Bounty (${eff.bounty_72o_bb ?? 2} BB)`);
                    if (eff.duplicate_card_enabled) activeSpecials.push('Duplicate Card (5-of-a-Kind)');
                    if (eff.wild_ace_enabled) activeSpecials.push('Wild Ace');
                    if (activeSpecials.length === 0) return null;
                    return (
                      <div className="px-3 py-2 rounded-xl bg-primary/10 border border-primary/35 flex flex-wrap items-center gap-1.5">
                        <span className="font-label-fine text-[9px] uppercase tracking-wider text-primary font-bold mr-1">
                          Active Special Settings:
                        </span>
                        {activeSpecials.map((lbl) => (
                          <span
                            key={lbl}
                            className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-primary/40 font-label-fine text-[9px] text-primary font-bold"
                          >
                            {lbl}
                          </span>
                        ))}
                      </div>
                    );
                  })()}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setCatFilter(cat.id)}
                        className={`px-2.5 py-1 rounded-full font-label-fine text-[10px] uppercase font-bold tracking-wider transition-colors ${
                          catFilter === cat.id
                            ? 'bg-primary text-on-primary shadow'
                            : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1 max-h-[55vh]">
                    {filteredModes.map((m) => {
                      const isCurrent = m.name === room.game_mode;
                      return (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() => setSelectedMode(m)}
                          className={`text-left p-3 rounded-xl border transition-all flex flex-col gap-1 ${
                            isCurrent
                              ? 'bg-primary/10 border-primary/60 shadow-sm'
                              : 'bg-surface-container hover:bg-surface-container-high border-outline-variant/25 hover:border-primary/40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span className="font-label-action text-sm text-on-surface font-bold">
                              {m.label}
                            </span>
                            <span className="font-label-fine text-[9px] uppercase px-2 py-0.5 rounded-full bg-surface-container-lowest text-primary font-bold">
                              {isCurrent ? 'Active' : m.tag || m.category}
                            </span>
                          </div>
                          <p className="font-body-md text-[11px] text-on-surface-variant line-clamp-2">
                            {m.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
