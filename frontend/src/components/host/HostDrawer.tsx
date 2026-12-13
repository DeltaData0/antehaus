import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { useTimer } from '../../hooks/useTimer';
import { CategoryMeta, GameModeName, ModeMeta, ModeSelectionPolicy } from '../../store/types';
import { MaterialIcon } from '../shared/MaterialIcon';
import { SpecialSettingsModal } from './SpecialSettingsModal';
import { drawerSlideVariants } from '../../animations/presets';

const DEFAULT_CATEGORIES: CategoryMeta[] = [
  { id: 'all', label: 'All' },
  { id: 'holdem', label: "Hold'em" },
  { id: 'omaha', label: 'Omaha' },
  { id: 'wilds', label: 'Wilds' },
  { id: 'multimodes', label: 'Multi-Modes' },
  { id: 'draw', label: 'Draw' },
  { id: 'special', label: 'Special' },
];

const SELECTION_POLICIES: Array<{ id: ModeSelectionPolicy; label: string; desc: string }> = [
  { id: 'host', label: 'Host', desc: 'Host picks mode' },
  { id: 'random', label: 'Random', desc: 'Random from category' },
  { id: 'dealer', label: 'Dealer', desc: 'Dealer button chooses' },
  { id: 'winner', label: "Winner's Choice", desc: 'Prev hand winner picks' },
  { id: 'polling', label: 'Polling', desc: 'Weighted vote (5 modes)' },
];

const FALLBACK_MODES: ModeMeta[] = [
  {
    name: 'holdem',
    label: "Texas Hold'em",
    category: 'holdem',
    tag: 'Classic 2-Card',
    description: '2 hole cards dealt, 5 community board cards. Best 5-card combination wins the pot.',
    max_players_limit: null,
  },
  {
    name: 'pineapple',
    label: 'Crazy Pineapple',
    category: 'omaha',
    tag: '3-Card • Exact 2+3',
    description: '3 hole cards dealt, discard 1 after Flop. Showdown must use exact 2 remaining hole + 3 board cards.',
    max_players_limit: null,
  },
  {
    name: 'omaha',
    label: 'Omaha',
    category: 'omaha',
    tag: '2+3 Exact',
    description: '4 hole cards dealt, 5 community board cards. Showdown must use exactly 2 hole + 3 board cards.',
    max_players_limit: null,
  },
  {
    name: 'joker_holdem',
    label: "Joker Hold'em",
    category: 'wilds',
    tag: 'Wild • 5-of-a-Kind',
    description: "Texas Hold'em with 1–4 wild Jokers in the deck. Five of a Kind is the highest hand.",
    max_players_limit: null,
  },
  {
    name: 'pokerpatti',
    label: 'PokerPatti 3+2',
    category: 'multimodes',
    tag: 'VIP Special',
    description: "5 hole cards split after final bet into 3 Teen Patti + 2 Hold'em. Splits pots 50/50.",
    max_players_limit: null,
  },
  {
    name: 'seven77',
    label: '777 (3+2)',
    category: 'multimodes',
    tag: 'Target 777',
    description: "5 hole cards split after River: 3 cards form closest number to 777 (A=1, 10/J/Q/K=0) + 2 Hold'em.",
    max_players_limit: null,
  },
  {
    name: 'five_card_draw',
    label: '5 Card Draw',
    category: 'draw',
    tag: 'Max 5 Players',
    description: 'Deal 5 cards, pre-draw bet, swap 0–5 cards for fresh cards, final bet. Locked if >5 players.',
    max_players_limit: 5,
  },
];

export function HostDrawer() {
  const open = useGameStore((s) => s.hostDrawerOpen);
  const setOpen = useGameStore((s) => s.setHostDrawerOpen);
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const { remainingMs } = useTimer();

  const {
    pauseGame,
    resumeGame,
    approvePlayer,
    rejectPlayer,
    approveRebuy,
    rejectRebuy,
    setMode,
    proposeExactBalance,
    setPlayerSitOut,
    kickPlayer,
    updateSettings,
    lockRoom,
  } = useActions();

  const [buyInDrafts, setBuyInDrafts] = useState<Record<string, number>>({});
  const [rebuyDrafts, setRebuyDrafts] = useState<Record<string, number>>({});
  const [balanceDrafts, setBalanceDrafts] = useState<Record<string, number>>({});
  const [sbDraft, setSbDraft] = useState(10);
  const [bbDraft, setBbDraft] = useState(20);
  const [anteDraft, setAnteDraft] = useState(0);
  const [entryStackDraft, setEntryStackDraft] = useState(2000);
  const [turnTimerDraft, setTurnTimerDraft] = useState(25);
  const [discardTimerDraft, setDiscardTimerDraft] = useState(15);
  const [partitionTimerDraft, setPartitionTimerDraft] = useState(30);
  const [drawTimerDraft, setDrawTimerDraft] = useState(25);
  const [modeSelectTimerDraft, setModeSelectTimerDraft] = useState(15);
  const [jokerCountDraft, setJokerCountDraft] = useState(2);
  const [policyDraft, setPolicyDraft] = useState<ModeSelectionPolicy>('host');
  const [categoryDraft, setCategoryDraft] = useState<string>('all');
  const [browseCategory, setBrowseCategory] = useState<string>('all');
  const [rabbitEnabledDraft, setRabbitEnabledDraft] = useState(true);
  const [specialSettingsOpen, setSpecialSettingsOpen] = useState(false);

  useEffect(() => {
    if (!room) return;
    const activeSettings = room.pending_settings ?? room.settings;
    setSbDraft(activeSettings.small_blind);
    setBbDraft(activeSettings.big_blind);
    setAnteDraft(activeSettings.ante);
    setEntryStackDraft(activeSettings.entry_stack ?? 2000);
    setTurnTimerDraft(activeSettings.turn_timer_seconds);
    setDiscardTimerDraft(activeSettings.discard_timer_seconds);
    setPartitionTimerDraft(activeSettings.partition_timer_seconds);
    setDrawTimerDraft(activeSettings.draw_timer_seconds ?? 25);
    setModeSelectTimerDraft(activeSettings.mode_select_seconds ?? 15);
    setJokerCountDraft(activeSettings.joker_count ?? 2);
    setPolicyDraft(activeSettings.mode_selection_policy ?? 'host');
    setCategoryDraft(activeSettings.mode_category_filter ?? 'all');
    setRabbitEnabledDraft(activeSettings.rabbit_hunting_enabled);
  }, [room, open]);

  if (!room || !session || room.host_id !== session.playerId) return null;

  const isPaused = room.status === 'paused';
  const canPause =
    room.status === 'playing' ||
    room.status === 'rabbit_vote' ||
    room.status === 'mode_select' ||
    room.status === 'mode_announce';
  const isMidHand =
    room.status === 'playing' ||
    room.status === 'paused' ||
    room.status === 'rabbit_vote' ||
    room.status === 'mode_select' ||
    room.status === 'mode_announce';
  const effectiveMode = room.next_game_mode ?? room.game_mode;
  const applicants = room.pending_applicants ?? [];
  const rebuys = room.pending_rebuys ?? [];
  const categories = room.mode_categories ?? DEFAULT_CATEGORIES;
  const allModes = room.available_modes ?? FALLBACK_MODES;
  const filteredModes = allModes.filter(
    (m) => browseCategory === 'all' || m.category === browseCategory
  );

  const commitSettings = () => {
    updateSettings({
      small_blind: sbDraft,
      big_blind: bbDraft,
      ante: anteDraft,
      entry_stack: entryStackDraft,
      turn_timer_seconds: turnTimerDraft,
      discard_timer_seconds: discardTimerDraft,
      partition_timer_seconds: partitionTimerDraft,
      draw_timer_seconds: drawTimerDraft,
      mode_select_seconds: modeSelectTimerDraft,
      mode_selection_policy: policyDraft,
      mode_category_filter: categoryDraft,
      joker_count: jokerCountDraft,
      rabbit_hunting_enabled: rabbitEnabledDraft,
    });
  };

  return (
    <>
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 bg-surface-container-lowest/70 backdrop-blur-md flex justify-end">
          <div className="flex-1" onClick={() => setOpen(false)} />

          <motion.aside
            variants={drawerSlideVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className="w-full max-w-2xl h-full bg-surface-container-lowest/95 backdrop-blur-2xl border-l border-outline-variant/40 shadow-[0_0_50px_rgba(0,0,0,0.85)] flex flex-col overflow-hidden"
          >
            {/* VIP Concierge Header (Unified Table Theme) */}
            <div className="px-space-lg py-space-md bg-surface-container-low border-b border-outline-variant/30 flex items-center justify-between">
              <div className="flex items-center gap-space-md">
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-primary to-primary-container flex items-center justify-center shadow-[0_2px_12px_rgba(242,202,80,0.3)]">
                  <MaterialIcon name="admin_panel_settings" className="text-on-primary text-[22px]" />
                </div>
                <div>
                  <div className="flex items-center gap-space-xs">
                    <span className="font-label-fine text-[10px] uppercase tracking-widest text-primary font-bold">
                      Salon Concierge
                    </span>
                    <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                    <span className="font-label-fine text-[10px] text-secondary uppercase">
                      Master Host
                    </span>
                  </div>
                  <h2 className="font-headline-md text-headline-md text-on-surface">
                    Table Control Console
                  </h2>
                </div>
              </div>

              <div className="flex items-center gap-space-sm">
                <div className="bg-surface-container px-space-sm py-1 rounded-lg border border-outline-variant/30">
                  <span className="font-label-action text-xs text-primary">
                    TABLE {room.room_id}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="w-9 h-9 rounded-lg bg-surface-container-high hover:bg-surface-bright text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors"
                >
                  <MaterialIcon name="close" className="text-[20px]" />
                </button>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto px-space-lg py-space-md space-y-space-lg">
              {/* SECTION 1: LIVE MID-HAND INTERVENTION */}
              <section className="bg-surface-container-low p-space-md rounded-xl border border-outline-variant/25 shadow-md">
                <div className="flex items-center justify-between mb-space-sm">
                  <div className="flex items-center gap-space-xs">
                    <MaterialIcon name="speed" className="text-primary text-[20px]" />
                    <h3 className="font-title-table text-base text-on-surface">
                      Live Hand Intervention
                    </h3>
                  </div>
                  <span className="font-label-fine text-[10px] bg-secondary-container/70 text-secondary px-space-sm py-0.5 rounded-full uppercase">
                    Hand #{room.hand_number} • {room.status}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-space-sm">
                  <button
                    type="button"
                    disabled={!canPause || isPaused}
                    onClick={pauseGame}
                    className="group relative overflow-hidden bg-gradient-to-br from-error-container to-surface-container-high p-space-md rounded-xl text-left shadow-lg transition-all flex flex-col justify-between h-28 border border-error/30 disabled:opacity-40"
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-label-fine text-[10px] uppercase tracking-wider text-error font-bold flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-error animate-pulse" />
                        Active Hand #{room.hand_number}
                      </span>
                      <MaterialIcon name="pause_circle" className="text-error text-[28px]" />
                    </div>
                    <div>
                      <span className="font-headline-md text-lg text-on-surface block">
                        Pause Table
                      </span>
                      <span className="font-label-fine text-[10px] text-on-surface-variant">
                        Freezes turn, discard, split &amp; vote clocks
                      </span>
                    </div>
                  </button>

                  <div
                    className={`bg-surface-container p-space-md rounded-xl flex flex-col justify-between h-28 border ${
                      isPaused ? 'border-secondary/60' : 'border-outline-variant/20 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-label-fine text-[10px] uppercase tracking-wider text-outline">
                        {isPaused ? 'Paused Ready' : 'Standby Mode'}
                      </span>
                      <MaterialIcon
                        name="play_circle"
                        className={`text-[22px] ${isPaused ? 'text-secondary' : 'text-outline'}`}
                      />
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        <span className="font-headline-md text-lg text-on-surface block">
                          Resume Hand
                        </span>
                        <span className="font-label-fine text-[10px] text-outline">
                          Clock:{' '}
                          <span className="text-primary font-bold">
                            {(remainingMs / 1000).toFixed(1)}s
                          </span>
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={!isPaused}
                        onClick={resumeGame}
                        className="bg-secondary-container hover:bg-secondary text-secondary-fixed hover:text-on-secondary px-space-sm py-1.5 rounded-lg font-label-action text-xs font-bold uppercase transition-colors disabled:opacity-40"
                      >
                        Resume
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* SECTION 2: ADMISSION QUEUE & REBUY REQUESTS */}
              <section className="bg-surface-container-low p-space-md rounded-xl border border-outline-variant/25 shadow-md">
                <div className="flex items-center justify-between mb-space-md">
                  <div className="flex items-center gap-space-xs">
                    <MaterialIcon name="door_front" className="text-primary text-[20px]" />
                    <h3 className="font-title-table text-base text-on-surface">
                      Admission Queue (Knock to Join)
                    </h3>
                  </div>
                  <span className="bg-primary-container text-on-primary font-label-action text-[11px] px-space-sm py-0.5 rounded-full font-bold">
                    {applicants.length + rebuys.length} Pending
                  </span>
                </div>

                {applicants.length === 0 && rebuys.length === 0 && (
                  <p className="text-xs text-outline italic">
                    No players waiting at the door or requesting rebuys.
                  </p>
                )}

                <div className="space-y-space-sm">
                  {applicants.map((app) => {
                    const defaultEntry = room.settings.entry_stack ?? 2000;
                    const buyInVal = buyInDrafts[app.player_id] ?? defaultEntry;
                    const initials = app.display_name.slice(0, 2).toUpperCase();
                    return (
                      <div
                        key={app.player_id}
                        className="bg-surface-container p-space-md rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-space-md border border-outline-variant/20"
                      >
                        <div className="flex items-center gap-space-md">
                          <div className="w-11 h-11 rounded-xl bg-surface-container-highest flex items-center justify-center font-headline-md text-lg text-primary">
                            {initials}
                          </div>
                          <div>
                            <div className="flex items-center gap-space-xs">
                              <span className="font-label-action text-sm text-on-surface font-bold">
                                {app.display_name}
                              </span>
                              <span className="font-label-fine text-[9px] text-secondary uppercase bg-secondary-container/60 px-1.5 py-0.5 rounded">
                                Knocking
                              </span>
                            </div>
                            <span className="font-label-fine text-[10px] text-outline">
                              {isMidHand ? 'Will join next hand' : 'Seats immediately'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-space-xs">
                          <div className="flex items-center bg-surface-container-lowest rounded-lg p-1 border border-outline-variant/30">
                            <span className="font-label-fine text-xs text-outline px-1.5">$</span>
                            <input
                              type="number"
                              min={1}
                              value={buyInVal}
                              onChange={(e) =>
                                setBuyInDrafts((prev) => ({
                                  ...prev,
                                  [app.player_id]: Math.max(1, Number(e.target.value) || 1),
                                }))
                              }
                              className="w-20 bg-transparent text-primary font-stack-counter text-sm font-bold focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => approvePlayer(app.player_id, buyInVal)}
                            className="bg-secondary-container hover:bg-secondary text-secondary-fixed hover:text-on-secondary font-label-action text-xs font-bold px-space-md py-2 rounded-lg transition-all flex items-center gap-1"
                          >
                            <MaterialIcon name="check" className="text-[16px]" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectPlayer(app.player_id)}
                            className="bg-surface-container-highest hover:bg-error-container text-error px-space-sm py-2 rounded-lg transition-colors"
                          >
                            <MaterialIcon name="close" className="text-[16px]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* Guardrail #4: Dedicated rebuy queue calls host:approve_rebuy / host:reject_rebuy */}
                  {rebuys.map((rb) => {
                    const rbVal = rebuyDrafts[rb.player_id] ?? rb.amount;
                    return (
                      <div
                        key={`rebuy-${rb.player_id}`}
                        className="bg-surface-container p-space-md rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-space-md border border-primary/30"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-label-action text-sm text-on-surface font-bold">
                              {rb.display_name}
                            </span>
                            <span className="font-label-fine text-[9px] text-primary uppercase bg-primary-container/25 px-1.5 py-0.5 rounded">
                              Rebuy Request (Seat #{(rb.seat_index ?? 0) + 1})
                            </span>
                          </div>
                          <span className="font-label-fine text-[10px] text-outline">
                            Current Stack: ${rb.current_stack.toLocaleString()}
                          </span>
                        </div>

                        <div className="flex items-center gap-space-xs">
                          <div className="flex items-center bg-surface-container-lowest rounded-lg p-1 border border-outline-variant/30">
                            <span className="font-label-fine text-xs text-outline px-1.5">+$</span>
                            <input
                              type="number"
                              min={1}
                              value={rbVal}
                              onChange={(e) =>
                                setRebuyDrafts((prev) => ({
                                  ...prev,
                                  [rb.player_id]: Math.max(1, Number(e.target.value) || 1),
                                }))
                              }
                              className="w-20 bg-transparent text-primary font-stack-counter text-sm font-bold focus:outline-none"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => approveRebuy(rb.player_id, rbVal)}
                            className="bg-primary-container hover:bg-primary text-on-primary font-label-action text-xs font-bold px-space-md py-2 rounded-lg transition-all"
                          >
                            Grant
                          </button>
                          <button
                            type="button"
                            onClick={() => rejectRebuy(rb.player_id)}
                            className="bg-surface-container-highest hover:bg-error-container text-error px-space-sm py-2 rounded-lg transition-colors"
                          >
                            <MaterialIcon name="close" className="text-[16px]" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Special Settings row just below Game Modes */}
                {(() => {
                  const eff = room.pending_settings ?? room.settings;
                  const activeCount =
                    (eff.bounty_72o_enabled ? 1 : 0) +
                    (eff.duplicate_card_enabled ? 1 : 0) +
                    (eff.wild_ace_enabled ? 1 : 0);
                  return (
                    <div className="mt-3 pt-3 border-t border-outline-variant/25">
                      <button
                        type="button"
                        onClick={() => setSpecialSettingsOpen(true)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-surface-container-high hover:bg-surface-bright border border-primary/35 hover:border-primary/70 transition-all"
                      >
                        <div className="flex items-center gap-2.5">
                          <MaterialIcon name="auto_awesome" className="text-primary text-[18px]" />
                          <div className="text-left">
                            <span className="font-label-action text-xs font-bold uppercase tracking-wider text-on-surface block">
                              Special Settings
                            </span>
                            <span className="font-label-fine text-[10px] text-outline">
                              72o Bounty, Duplicate Card, Wild Ace across all modes
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full font-label-fine text-[9px] uppercase font-bold ${
                              activeCount > 0
                                ? 'bg-primary text-on-primary'
                                : 'bg-surface-container text-outline'
                            }`}
                          >
                            {activeCount > 0 ? `${activeCount} Active` : 'None'}
                          </span>
                          <MaterialIcon name="chevron_right" className="text-outline text-[18px]" />
                        </div>
                      </button>
                    </div>
                  );
                })()}
              </section>

              {/* SECTION 3: GAME MODE SELECTOR & POLICY */}
              <section className="bg-surface-container-low p-space-md rounded-xl border border-outline-variant/25 shadow-md">
                <div className="flex items-center justify-between mb-space-sm">
                  <div className="flex items-center gap-space-xs">
                    <MaterialIcon name="style" className="text-primary text-[20px]" />
                    <h3 className="font-title-table text-base text-on-surface">
                      Game Mode &amp; Selection Rule {isMidHand ? `(Next Hand #${room.hand_number + 1})` : ''}
                    </h3>
                  </div>
                  <span className="font-label-fine text-[10px] text-primary uppercase font-bold">
                    {SELECTION_POLICIES.find((p) => p.id === policyDraft)?.label ?? 'Host'}
                  </span>
                </div>

                {/* 5-Option Mode Selection Policy */}
                <div className="mb-3">
                  <span className="font-label-fine text-[9px] uppercase tracking-wider text-outline block mb-1.5">
                    Mode Selection Policy (applies each hand)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {SELECTION_POLICIES.map((pol) => {
                      const activePol = policyDraft === pol.id;
                      return (
                        <button
                          key={pol.id}
                          type="button"
                          onClick={() => {
                            setPolicyDraft(pol.id);
                            updateSettings({ mode_selection_policy: pol.id });
                          }}
                          title={pol.desc}
                          className={`px-2 py-1.5 rounded-lg border text-center transition-all ${
                            activePol
                              ? 'bg-primary text-on-primary border-primary font-bold shadow'
                              : 'bg-surface-container hover:bg-surface-container-high border-outline-variant/25 text-on-surface-variant'
                          }`}
                        >
                          <span className="block font-label-action text-[11px]">{pol.label}</span>
                          <span className="block text-[9px] opacity-75 truncate">{pol.desc}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Random / Polling Pool Filter (separate from browsing tabs so browsing never locks Random) */}
                {(policyDraft === 'random' || policyDraft === 'polling') && (
                  <div className="mb-3 p-2.5 rounded-lg bg-surface-container border border-secondary/30">
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-label-fine text-[9px] uppercase tracking-wider text-secondary font-bold">
                        {policyDraft === 'random' ? 'Random Pool Category' : 'Polling Pool Category'}
                      </span>
                      <span className="text-[10px] text-on-surface-variant">
                        {policyDraft === 'random'
                          ? 'Draws randomly from this category'
                          : 'Picks up to 5 random modes from this category'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {categories.map((cat) => {
                        const activePool = categoryDraft === cat.id;
                        return (
                          <button
                            key={`pool-${cat.id}`}
                            type="button"
                            onClick={() => {
                              setCategoryDraft(cat.id);
                              updateSettings({ mode_category_filter: cat.id });
                            }}
                            className={`px-2.5 py-1 rounded-full font-label-fine text-[10px] uppercase font-bold transition-colors ${
                              activePool
                                ? 'bg-secondary text-on-secondary'
                                : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant'
                            }`}
                          >
                            {cat.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* UI Category Tabs for browsing available modes */}
                <div className="flex flex-wrap items-center gap-1.5 mb-3">
                  <span className="font-label-fine text-[9px] uppercase tracking-wider text-outline mr-1">
                    Browse:
                  </span>
                  {categories.map((cat) => {
                    const activeCat = browseCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setBrowseCategory(cat.id)}
                        className={`px-2.5 py-1 rounded-full font-label-fine text-[10px] uppercase font-bold transition-colors ${
                          activeCat
                            ? 'bg-primary text-on-primary'
                            : 'bg-surface-container hover:bg-surface-container-high text-on-surface-variant'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 gap-space-xs">
                  {filteredModes.map((m) => {
                    const selected = effectiveMode === m.name;
                    const lockedByPlayers =
                      m.max_players_limit !== null && room.players.length > m.max_players_limit;
                    return (
                      <div
                        key={m.name}
                        className={`rounded-xl transition-all border ${
                          lockedByPlayers
                            ? 'bg-surface-container-lowest/60 border-outline-variant/15 opacity-55'
                            : selected
                              ? 'bg-surface-container-highest border-primary/60 shadow-md'
                              : 'bg-surface-container border-outline-variant/20 hover:bg-surface-container-high'
                        }`}
                      >
                        <label
                          onClick={() => !lockedByPlayers && setMode(m.name)}
                          className={`flex items-start gap-space-md p-space-md ${
                            lockedByPlayers ? 'cursor-not-allowed' : 'cursor-pointer'
                          }`}
                        >
                          <input
                            type="radio"
                            name="game_mode"
                            checked={selected}
                            disabled={lockedByPlayers}
                            onChange={() => !lockedByPlayers && setMode(m.name)}
                            className="mt-1 accent-primary cursor-pointer disabled:cursor-not-allowed"
                          />
                          <div className="flex-1">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-label-action text-sm font-bold ${
                                  selected ? 'text-primary' : 'text-on-surface'
                                }`}
                              >
                                {m.label}
                              </span>
                              <span
                                className={`font-label-fine text-[10px] px-2 py-0.5 rounded-full uppercase font-bold ${
                                  lockedByPlayers
                                    ? 'bg-error-container/50 text-error'
                                    : selected
                                      ? 'bg-primary text-on-primary'
                                      : 'text-outline'
                                }`}
                              >
                                {lockedByPlayers
                                  ? `Locked (>${m.max_players_limit} Players)`
                                  : selected
                                    ? room.next_game_mode
                                      ? 'Queued'
                                      : 'Active'
                                    : m.tag || m.category}
                              </span>
                            </div>
                            <p className="font-body-md text-xs text-on-surface-variant mt-0.5">
                              {m.description}
                            </p>
                          </div>
                        </label>

                        {m.name === 'joker_holdem' && (selected || policyDraft !== 'host') && (
                          <div className="px-space-md pb-space-md pt-1 flex items-center justify-between gap-3 border-t border-outline-variant/20 mx-space-md">
                            <span className="font-label-fine text-[10px] uppercase tracking-wider text-on-surface-variant">
                              Jokers in Deck ({isMidHand ? 'next hand' : 'active'}):
                            </span>
                            <div className="flex items-center gap-1.5">
                              {[1, 2, 3, 4].map((cnt) => (
                                <button
                                  key={cnt}
                                  type="button"
                                  onClick={() => {
                                    setJokerCountDraft(cnt);
                                    updateSettings({ joker_count: cnt });
                                  }}
                                  className={`w-8 h-7 rounded-lg font-stack-counter text-xs font-bold transition-colors ${
                                    jokerCountDraft === cnt
                                      ? 'bg-primary text-on-primary shadow'
                                      : 'bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant'
                                  }`}
                                >
                                  {cnt}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Special Settings row just below Game Modes */}
                {(() => {
                  const eff = room.pending_settings ?? room.settings;
                  const activeCount =
                    (eff.bounty_72o_enabled ? 1 : 0) +
                    (eff.duplicate_card_enabled ? 1 : 0) +
                    (eff.wild_ace_enabled ? 1 : 0);
                  return (
                    <div className="mt-3 pt-3 border-t border-outline-variant/25">
                      <button
                        type="button"
                        onClick={() => setSpecialSettingsOpen(true)}
                        className="w-full flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-surface-container-high hover:bg-surface-bright border border-primary/35 hover:border-primary/70 transition-all"
                      >
                        <div className="flex items-center gap-2.5">
                          <MaterialIcon name="auto_awesome" className="text-primary text-[18px]" />
                          <div className="text-left">
                            <span className="font-label-action text-xs font-bold uppercase tracking-wider text-on-surface block">
                              Special Settings
                            </span>
                            <span className="font-label-fine text-[10px] text-outline">
                              72o Bounty, Duplicate Card, Wild Ace across all modes
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded-full font-label-fine text-[9px] uppercase font-bold ${
                              activeCount > 0
                                ? 'bg-primary text-on-primary'
                                : 'bg-surface-container text-outline'
                            }`}
                          >
                            {activeCount > 0 ? `${activeCount} Active` : 'None'}
                          </span>
                          <MaterialIcon name="chevron_right" className="text-outline text-[18px]" />
                        </div>
                      </button>
                    </div>
                  );
                })()}
              </section>

              {/* SECTION 4: SEATED PLAYER ROSTER & STACKS (X/8 SEATS) */}
              <section className="bg-surface-container-low p-space-md rounded-xl border border-outline-variant/25 shadow-md">
                <div className="flex items-center justify-between mb-space-md">
                  <div className="flex items-center gap-space-xs">
                    <MaterialIcon name="groups" className="text-primary text-[20px]" />
                    <h3 className="font-title-table text-base text-on-surface">
                      Seated Player Roster &amp; Stacks
                    </h3>
                  </div>
                  <span className="font-label-action text-xs text-on-surface-variant">
                    {room.players.length}/8 Seats Occupied
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="bg-surface-container-lowest text-outline font-label-fine text-[10px] uppercase tracking-wider">
                        <th className="py-2 px-3 rounded-l-lg">Seat / Player</th>
                        <th className="py-2 px-3">Stack</th>
                        <th className="py-2 px-3">Exact Balance</th>
                        <th className="py-2 px-3 text-right rounded-r-lg">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-surface-container text-xs">
                      {room.players.map((p) => {
                        const draftTarget = balanceDrafts[p.player_id] ?? p.stack;
                        return (
                        <tr key={p.player_id} className="hover:bg-surface-container/50">
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-6 h-6 rounded font-label-action text-[11px] flex items-center justify-center font-bold ${
                                  p.is_host
                                    ? 'bg-primary text-on-primary'
                                    : 'bg-surface-container text-outline'
                                }`}
                              >
                                #{(p.seat_index ?? 0) + 1}
                              </span>
                              <span className="font-label-action text-on-surface font-semibold">
                                {p.display_name}
                                {p.is_host ? ' (Host)' : ''}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-stack-counter text-primary font-bold">
                              ${p.stack.toLocaleString()}
                            </span>
                            {p.pending_balance_proposal !== null && p.pending_balance_proposal !== undefined && (
                              <span className="block font-label-fine text-[9px] text-primary/80">
                                Pending player approval (${p.pending_balance_proposal.toLocaleString()})
                              </span>
                            )}
                            {p.pending_stack_delta !== 0 && (
                              <span className="block font-label-fine text-[9px] text-secondary">
                                ({p.pending_stack_delta > 0 ? '+' : ''}
                                {p.pending_stack_delta} next hand)
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <div className="flex items-center bg-surface-container-lowest rounded-lg px-1.5 py-1 border border-outline-variant/30">
                                <span className="font-label-fine text-[10px] text-outline mr-0.5">$</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={draftTarget}
                                  onChange={(e) =>
                                    setBalanceDrafts((prev) => ({
                                      ...prev,
                                      [p.player_id]: Math.max(0, Number(e.target.value) || 0),
                                    }))
                                  }
                                  className="w-16 bg-transparent text-primary font-stack-counter text-xs font-bold focus:outline-none"
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() => proposeExactBalance(p.player_id, draftTarget)}
                                className="bg-surface-container-high hover:bg-primary hover:text-on-primary text-on-surface px-2 py-1 rounded text-[10px] font-label-action font-bold uppercase transition-colors"
                              >
                                {p.is_host ? 'Set' : 'Propose'}
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {p.is_host ? (
                              <span className="font-label-fine text-[10px] text-primary uppercase font-bold">
                                Host Seat
                              </span>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title={p.wants_sit_out ? 'Sit Back In' : 'Sit Out'}
                                  onClick={() => setPlayerSitOut(p.player_id, !p.wants_sit_out)}
                                  className={`p-1 rounded ${
                                    p.wants_sit_out
                                      ? 'bg-primary/20 text-primary'
                                      : 'hover:bg-surface-container-high text-on-surface-variant'
                                  }`}
                                >
                                  <MaterialIcon name="bedtime" className="text-[18px]" />
                                </button>
                                <button
                                  type="button"
                                  title="Kick Player"
                                  onClick={() => kickPlayer(p.player_id)}
                                  className="p-1 hover:bg-error-container text-error rounded"
                                >
                                  <MaterialIcon name="logout" className="text-[18px]" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* SECTION 5: STAKES, CLOCKS, LOCK ROOM & RABBIT HUNTING */}
              <section className="bg-surface-container-low p-space-md rounded-xl border border-outline-variant/25 shadow-md">
                <div className="flex items-center justify-between mb-space-md">
                  <div className="flex items-center gap-space-xs">
                    <MaterialIcon name="tune" className="text-primary text-[20px]" />
                    <h3 className="font-title-table text-base text-on-surface">
                      Table Stakes, Clocks &amp; Rules
                    </h3>
                  </div>
                  {isMidHand && (
                    <span className="font-label-fine text-[10px] text-secondary uppercase">
                      Changes stage for next hand
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-3 gap-space-sm">
                  {[
                    { label: 'Small Blind ($)', val: sbDraft, set: setSbDraft, min: 1 },
                    { label: 'Big Blind ($)', val: bbDraft, set: setBbDraft, min: 2 },
                    { label: 'Ante ($)', val: anteDraft, set: setAnteDraft, min: 0 },
                    { label: 'Entry Stack ($)', val: entryStackDraft, set: setEntryStackDraft, min: 1 },
                    { label: 'Turn Timer (s)', val: turnTimerDraft, set: setTurnTimerDraft, min: 5 },
                    { label: 'Discard Timer (s)', val: discardTimerDraft, set: setDiscardTimerDraft, min: 5 },
                    { label: 'Partition Timer (s)', val: partitionTimerDraft, set: setPartitionTimerDraft, min: 5 },
                    { label: 'Draw Timer (s)', val: drawTimerDraft, set: setDrawTimerDraft, min: 5 },
                    { label: 'Mode Select Timer (s)', val: modeSelectTimerDraft, set: setModeSelectTimerDraft, min: 5 },
                  ].map((field) => (
                    <div key={field.label} className="bg-surface-container p-space-sm rounded-lg border border-outline-variant/20">
                      <label className="font-label-fine text-[10px] text-outline uppercase block">
                        {field.label}
                      </label>
                      <input
                        type="number"
                        min={field.min}
                        value={field.val}
                        onChange={(e) =>
                          field.set(Math.max(field.min, Number(e.target.value) || field.min))
                        }
                        className="mt-1 w-full bg-transparent font-stack-counter text-lg text-primary font-bold focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                {/* Room Lock & Rabbit Hunt Toggles */}
                <div className="mt-space-md grid grid-cols-1 sm:grid-cols-2 gap-space-sm">
                  <button
                    type="button"
                    onClick={() => lockRoom(!room.is_locked)}
                    className={`p-space-sm rounded-lg flex items-center justify-between border transition-colors ${
                      room.is_locked
                        ? 'bg-error-container/40 border-error/40 text-error'
                        : 'bg-surface-container-high/60 border-outline-variant/25 text-on-surface'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-label-action">
                      <MaterialIcon name={room.is_locked ? 'lock' : 'lock_open'} className="text-[18px]" />
                      <span>{room.is_locked ? 'Room Locked' : 'Room Unlocked'}</span>
                    </div>
                    <span className="font-label-fine text-[10px] uppercase">
                      {room.is_locked ? 'No Knocks' : 'Open'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRabbitEnabledDraft((v) => !v)}
                    className={`p-space-sm rounded-lg flex items-center justify-between border transition-colors ${
                      rabbitEnabledDraft
                        ? 'bg-secondary-container/40 border-secondary/40 text-secondary'
                        : 'bg-surface-container-high/60 border-outline-variant/25 text-outline'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-label-action">
                      <MaterialIcon name="visibility" className="text-[18px]" />
                      <span>Rabbit Hunting</span>
                    </div>
                    <span className="font-label-fine text-[10px] uppercase">
                      {rabbitEnabledDraft ? 'Enabled (50%)' : 'Disabled'}
                    </span>
                  </button>
                </div>
              </section>
            </div>

            {/* Footer */}
            <div className="px-space-lg py-space-md bg-surface-container-low border-t border-outline-variant/30 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setSbDraft(10);
                  setBbDraft(20);
                  setAnteDraft(0);
                  setEntryStackDraft(2000);
                  setTurnTimerDraft(25);
                  setDiscardTimerDraft(15);
                  setPartitionTimerDraft(30);
                  setDrawTimerDraft(25);
                  setModeSelectTimerDraft(15);
                  setPolicyDraft('host');
                  setCategoryDraft('all');
                  setJokerCountDraft(2);
                  setRabbitEnabledDraft(true);
                }}
                className="text-on-surface-variant hover:text-on-surface font-label-fine text-[10px] uppercase tracking-wider flex items-center gap-1 transition-colors"
              >
                <MaterialIcon name="restart_alt" className="text-[16px]" />
                Reset Defaults
              </button>

              <div className="flex items-center gap-space-sm">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="px-space-md py-2 rounded-xl bg-surface-container-high hover:bg-surface-bright text-on-surface font-label-action text-xs uppercase tracking-wider font-bold transition-all"
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  onClick={() => {
                    commitSettings();
                    setOpen(false);
                  }}
                  className="px-space-lg py-2 rounded-xl bg-gradient-to-r from-primary to-primary-container text-on-primary font-label-action text-xs uppercase tracking-wider font-bold shadow-[0_2px_12px_rgba(242,202,80,0.3)] transition-all"
                >
                  Commit Changes
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
    <SpecialSettingsModal
      open={specialSettingsOpen}
      onClose={() => setSpecialSettingsOpen(false)}
    />
  </>
  );
}

