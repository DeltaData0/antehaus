import { useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { useActions } from '../../hooks/useActions';
import { PlayingCard } from '../table/PlayingCard';
import { MaterialIcon } from '../shared/MaterialIcon';
import { DiscardTray } from '../modes/DiscardTray';
import { DrawTray } from '../modes/DrawTray';
import { BlackjackHitTray } from '../modes/BlackjackHitTray';
import { RouletteSuitTray } from '../modes/RouletteSuitTray';
import { PartitionTray } from '../modes/PartitionTray';
import { Partition321Tray } from '../modes/Partition321Tray';
import { TimerRing } from '../seats/TimerRing';
import { DealerButton } from '../shared/DealerButton';
import { useTimer } from '../../hooks/useTimer';

export function HeroZone() {
  const room = useGameStore((s) => s.room);
  const session = useGameStore((s) => s.session);
  const myCards = useGameStore((s) => s.myCards);
  const setRebuyModalOpen = useGameStore((s) => s.setRebuyModalOpen);
  const setLedgerModalOpen = useGameStore((s) => s.setLedgerModalOpen);
  const seatBadges = useGameStore((s) => s.seatBadges);
  const { showCards, teaseCards, toggleSitOut } = useActions();
  const { secondsLeft, isPaused } = useTimer();
  const [teasingMode, setTeasingMode] = useState(false);
  const [selectedTeaseIndices, setSelectedTeaseIndices] = useState<number[]>([]);

  const currentHandNum = room?.hand?.hand_number ?? 0;
  const currentPhase = room?.hand?.phase ?? '';
  const myStatus = room?.players.find((p) => p.player_id === session?.playerId)?.status;

  useEffect(() => {
    setTeasingMode(false);
    setSelectedTeaseIndices([]);
  }, [currentHandNum]);

  useEffect(() => {
    if (
      myStatus === 'folded' ||
      myStatus === 'sitting_out' ||
      currentPhase === 'reveal' ||
      currentPhase === 'showdown'
    ) {
      setTeasingMode(false);
      setSelectedTeaseIndices([]);
    }
  }, [myStatus, currentPhase]);

  if (!room || !session) return null;

  const me = room.players.find((p) => p.player_id === session.playerId);
  if (!me) return null;

  const hand = room.hand;
  const phase = hand?.phase;
  const inHand = me.status === 'seated' || me.status === 'all_in';
  const isMyTurn = hand?.active_player_id === me.player_id;
  const isUrgentTurn = isMyTurn && !isPaused && secondsLeft > 0 && secondsLeft <= 5;
  const heroActionBadge = seatBadges[me.player_id];
  const isDealer = room.dealer_seat === me.seat_index;

  const is321 = hand?.mode === 'three_two_one';
  const showDiscardTray =
    phase === 'discard' && inHand && !me.has_acted_intermediate && myCards.length === 3;
  const showPartitionTray =
    phase === 'partition' &&
    inHand &&
    !me.has_acted_intermediate &&
    (is321 ? myCards.length === 6 : myCards.length >= 4);
  const showDrawTray =
    phase === 'draw' && inHand && !me.has_acted_intermediate && myCards.length === 5;
  const showBlackjackHitTray = Boolean(
    phase === 'blackjack_hit' && isMyTurn && inHand && hand?.blackjack_info
  );
  const showRouletteTray = Boolean(phase === 'roulette_suit' && inHand);
  const isPickingTray =
    showDiscardTray ||
    showPartitionTray ||
    showDrawTray ||
    showBlackjackHitTray ||
    showRouletteTray;

  const isPostRound = room.status === 'between_hands' || room.status === 'rabbit_vote';
  const alreadyRevealed = Boolean(hand?.showdown_result?.revealed_hands?.[me.player_id]);
  const canShowCards = isPostRound && myCards.length > 0 && !alreadyRevealed;
  const teasedCounts: Record<string, number> = {};
  for (const c of me.teased_cards ?? []) {
    teasedCounts[c.code] = (teasedCounts[c.code] ?? 0) + 1;
  }
  const selectedTeaseSet = new Set(selectedTeaseIndices);
  const canTeaseCards = Boolean(
    room.status === 'playing' &&
      inHand &&
      !isPickingTray &&
      phase !== 'reveal' &&
      phase !== 'showdown' &&
      (() => {
        const rem = { ...teasedCounts };
        return myCards.some((c) => {
          if ((rem[c.code] ?? 0) > 0) {
            rem[c.code] -= 1;
            return false;
          }
          return true;
        });
      })()
  );

  const isStagedOrSettledSplit = Boolean(
    (hand?.phase === 'reveal' || hand?.phase === 'showdown') && hand.current_reveal_stage
  );
  const activeStage = isStagedOrSettledSplit ? hand?.current_reveal_stage : null;
  const stageIdx = hand?.reveal_stage_index ?? (activeStage?.stage_index ?? 0);
  const isHeroStageWinner = Boolean(activeStage?.winners.includes(me.player_id));
  const highlightCodes = new Set(activeStage?.winning_card_codes ?? []);

  const hasPartitionedSplit = Boolean(
    me.tp_hand && me.tp_hand.length > 0 && me.he_hand && me.he_hand.length > 0
  );
  const has321Split = Boolean(me.split_hands && me.split_hands.length === 3);

  let heroPokerCards = myCards;
  let heroUsedCards: typeof myCards = [];
  let heroUsedLabel = 'USED';

  if (isStagedOrSettledSplit && has321Split && me.status !== 'folded') {
    const groups = me.split_hands!;
    const activeIdx = hand?.phase === 'reveal' ? stageIdx : groups.length - 1;
    heroPokerCards = groups[activeIdx] ?? myCards;
    heroUsedCards = groups.slice(0, activeIdx).flat();
  } else if (isStagedOrSettledSplit && hasPartitionedSplit && me.status !== 'folded') {
    if (hand?.phase === 'reveal' && stageIdx === 0) {
      heroPokerCards = me.he_hand!;
      heroUsedCards = [];
    } else {
      heroPokerCards = me.tp_hand!;
      heroUsedCards = me.he_hand!;
      heroUsedLabel = hand?.mode === 'hilo_holdem' ? 'HI' : 'HE';
    }
  } else if (hasPartitionedSplit) {
    heroPokerCards = me.he_hand!;
    heroUsedCards = me.tp_hand!;
    heroUsedLabel =
      hand?.mode === 'five55'
        ? '555'
        : hand?.mode === 'seven77'
          ? '777'
          : hand?.mode === 'nine99'
            ? '999'
            : hand?.mode === 'poker21'
              ? '21'
              : hand?.mode === 'hilo_holdem'
                ? 'LO'
                : hand?.mode === 'seven_card_double'
                  ? '5C'
                  : 'TP';
  }

  const remTeasedSlots = { ...teasedCounts };
  const heroTeasedSlots = heroPokerCards.map((c) => {
    if ((remTeasedSlots[c.code] ?? 0) > 0) {
      remTeasedSlots[c.code] -= 1;
      return true;
    }
    return false;
  });

  const initials = me.display_name
    .split(/\s+/)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isBusted = me.stack <= 0 && !room.is_locked;

  return (
    <div
      className={`absolute ${
        isPickingTray
          ? '-bottom-14 md:-bottom-16'
          : is321
            ? '-bottom-14 md:-bottom-14'
            : '-bottom-12 md:-bottom-11'
      } left-1/2 -translate-x-1/2 flex flex-col items-center z-40`}
    >
      {/* Active Turn Warm Overhead Radial Spotlight */}
      {isMyTurn && (
        <div
          className="absolute -inset-8 rounded-full pointer-events-none z-0 transition-opacity duration-300"
          style={{
            background:
              'radial-gradient(circle, rgba(242,202,80,0.24) 0%, rgba(242,202,80,0.07) 45%, transparent 72%)',
          }}
        />
      )}

      {/* Hero Bet Pill & Dealer Puck above cards */}
      {(me.current_bet > 0 || isDealer) && !isPickingTray && (
        <div className="relative z-10 flex items-center gap-1.5 mb-1">
          {me.current_bet > 0 && (
            <div className="bg-surface-container-lowest/90 px-2.5 py-0.5 rounded-full flex items-center gap-1.5 shadow-md border border-outline-variant/30">
              <span className="w-2 h-2 rounded-full bg-primary" />
              <span className="font-stack-counter text-xs text-primary font-bold">
                {me.current_bet.toLocaleString()}
              </span>
            </div>
          )}
          {isDealer && <DealerButton />}
        </div>
      )}

      {/* Bottom-tray intermediate UIs (non-blocking so table/board/seats remain visible) */}
      {showDiscardTray ? (
        <DiscardTray cards={myCards} />
      ) : showPartitionTray ? (
        is321 ? (
          <Partition321Tray cards={myCards} />
        ) : (
          <PartitionTray cards={myCards} mode={hand?.mode} />
        )
      ) : showDrawTray ? (
        <DrawTray cards={myCards} />
      ) : showBlackjackHitTray && hand?.blackjack_info ? (
        <BlackjackHitTray cards={myCards} info={hand.blackjack_info} />
      ) : showRouletteTray ? (
        <RouletteSuitTray lockedSuit={me.chosen_suit ?? null} />
      ) : (
        <>
          {/* Fanned Poker / Hole Cards above the pillbox */}
          {heroPokerCards.length > 0 && (
            <div
              className={`flex items-center ${heroPokerCards.length > 3 ? '-space-x-4 md:-space-x-3' : '-space-x-3'
                } mb-2 transition-opacity ${me.status === 'folded' ? 'opacity-40 grayscale' : ''
                }`}
            >
              {heroPokerCards.map((card, idx) => {
                const mid = (heroPokerCards.length - 1) / 2;
                const angle = (idx - mid) * 6;
                const isAlreadyTeased = Boolean(heroTeasedSlots[idx]);
                const isSelectedForTease = teasingMode && selectedTeaseSet.has(idx);
                const isDulled = teasingMode && !isAlreadyTeased && !isSelectedForTease;
                const toggleTeaseSelect = () => {
                  if (!teasingMode || isAlreadyTeased) return;
                  setSelectedTeaseIndices((prev) =>
                    prev.includes(idx)
                      ? prev.filter((i) => i !== idx)
                      : [...prev, idx]
                  );
                };
                return (
                  <div
                    key={`${hand?.hand_number}-${idx}-${card.code}`}
                    style={{ transform: `rotate(${angle}deg)` }}
                    className={`origin-bottom transition-all ${
                      teasingMode ? '' : 'hover:-translate-y-2'
                    } ${isDulled ? 'opacity-45 saturate-75 brightness-75' : ''}`}
                  >
                    <PlayingCard
                      card={card}
                      size={heroPokerCards.length >= 5 ? 'md' : 'lg'}
                      index={idx}
                      selected={isSelectedForTease}
                      badge={isAlreadyTeased ? 'Teased' : undefined}
                      onClick={teasingMode && !isAlreadyTeased ? toggleTeaseSelect : undefined}
                      highlighted={isHeroStageWinner && highlightCodes.has(card.code)}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Hand Strength & Optional Tease/Show Cards */}
          <div className="flex items-center gap-2 -mt-2 mb-1.5 z-10">
            {hand?.hero_hint && me.status !== 'folded' && (
              <div className="bg-secondary-container/85 px-space-sm py-0.5 rounded-full shadow-md flex items-center gap-1.5 border border-secondary/30">
                <span className="w-1.5 h-1.5 rounded-full bg-secondary" />
                <span className="font-label-fine text-[10px] text-secondary-fixed uppercase tracking-wider font-semibold">
                  {hand.hero_hint}
                </span>
              </div>
            )}

            {canTeaseCards && (
              <button
                type="button"
                onClick={() => {
                  if (!teasingMode) {
                    setSelectedTeaseIndices([]);
                    setTeasingMode(true);
                    return;
                  }
                  const codesToTease = selectedTeaseIndices
                    .map((i) => heroPokerCards[i]?.code)
                    .filter((c): c is string => Boolean(c));
                  if (codesToTease.length > 0) {
                    teaseCards(codesToTease);
                  }
                  setTeasingMode(false);
                  setSelectedTeaseIndices([]);
                }}
                className={`px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1 border font-label-fine text-[10px] uppercase tracking-wider font-bold transition-colors ${
                  teasingMode
                    ? selectedTeaseIndices.length > 0
                      ? 'bg-primary text-on-primary border-primary-fixed hover:brightness-105'
                      : 'bg-surface-container-high text-on-surface-variant border-outline-variant/60 hover:text-primary'
                    : 'bg-surface-container-lowest/95 hover:bg-primary-container text-primary hover:text-on-primary border-primary/50'
                }`}
              >
                <MaterialIcon name="visibility" className="text-[13px]" />
                <span>
                  {teasingMode
                    ? selectedTeaseIndices.length > 0
                      ? `Confirm Tease (${selectedTeaseIndices.length})`
                      : 'Cancel Tease'
                    : 'Tease Cards'}
                </span>
              </button>
            )}

            {canShowCards && (
              <button
                type="button"
                onClick={showCards}
                className="bg-surface-container-lowest/95 hover:bg-primary-container text-primary hover:text-on-primary px-2.5 py-0.5 rounded-full shadow-md flex items-center gap-1 border border-primary/50 font-label-fine text-[10px] uppercase tracking-wider font-bold transition-colors"
              >
                <MaterialIcon name="visibility" className="text-[13px]" />
                <span>Show Cards</span>
              </button>
            )}
          </div>
        </>
      )}

      {/* Hero Player Profile HUD Badge (click to open Session Ledger) */}
      <div
        role="button"
        tabIndex={0}
        title="Click to view Session Ledger (Buy-in, Stack & Net P&L)"
        onClick={() => setLedgerModalOpen(true)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setLedgerModalOpen(true);
          }
        }}
        data-seat-anchor={me.player_id}
        className={`relative z-10 cursor-pointer bg-surface-container-high/95 hover:bg-surface-bright/95 backdrop-blur-md px-2 md:px-space-md py-1 md:py-1.5 rounded-xl flex items-center gap-2 md:gap-space-md shadow-[0_10px_30px_rgba(0,0,0,0.9)] min-w-[180px] md:min-w-[220px] border transition-all ${
          isUrgentTurn
            ? 'border-error animate-pulse shadow-[0_0_24px_rgba(255,180,171,0.5)]'
            : isMyTurn
              ? 'border-primary shadow-[0_0_20px_rgba(242,202,80,0.25)]'
              : 'border-outline-variant/30 hover:border-primary/50'
        }`}
      >
        {heroActionBadge && !isMyTurn && (
          <span
            className={`absolute -top-2.5 right-2 px-1.5 py-0.5 rounded-full font-label-fine text-[8px] font-bold uppercase tracking-wider shadow border ${
              heroActionBadge.tone === 'gold'
                ? 'bg-primary text-on-primary border-primary-fixed/70'
                : heroActionBadge.tone === 'emerald'
                  ? 'bg-secondary text-on-secondary border-secondary-fixed/60'
                  : heroActionBadge.tone === 'error'
                    ? 'bg-error-container text-on-error-container border-error/60'
                    : 'bg-surface-container-highest text-on-surface-variant border-outline-variant/50'
            }`}
          >
            {heroActionBadge.label}
          </span>
        )}
        {me.chosen_suit && hand?.mode === 'roulette_flop' && (
          <span
            className={`absolute -top-2.5 left-2 px-1.5 py-0.5 rounded-full font-label-fine text-[9px] font-bold shadow border bg-surface-container-lowest border-primary/45 ${
              me.chosen_suit === 'h' || me.chosen_suit === 'd'
                ? 'text-[#ff7878]'
                : me.chosen_suit === 'c'
                  ? 'text-secondary'
                  : 'text-primary'
            }`}
            title="Your Roulette Suit"
          >
            {me.chosen_suit === 's' ? '♠' : me.chosen_suit === 'h' ? '♥' : me.chosen_suit === 'd' ? '♦' : '♣'}
          </span>
        )}
        <div className="relative">
          {isMyTurn ? (
            <TimerRing initials={initials} isTurnActive />
          ) : (
            <div className="w-8 h-8 md:w-10 md:h-10 rounded-full bg-surface-container-lowest flex items-center justify-center font-label-action text-xs md:text-sm font-bold text-primary ring-1 ring-primary/30">
              {initials}
            </div>
          )}
          {me.is_host && (
            <span
              className="absolute -top-1 -right-1 bg-primary text-on-primary rounded-full w-4 h-4 flex items-center justify-center text-[10px] shadow"
              title="Table Host"
            >
              <MaterialIcon name="crown" className="text-[11px]" />
            </span>
          )}
        </div>

        <div className="flex flex-col">
          <span className="font-label-action text-xs text-on-surface font-semibold tracking-wide">
            {me.display_name} (You)
          </span>
          <div className="flex items-baseline gap-1.5">
            <span className="font-label-fine text-[9px] uppercase tracking-wider text-outline">
              Stack
            </span>
            <span className="font-stack-counter text-sm text-primary font-bold tracking-tight">
              {me.stack.toLocaleString()}
            </span>
            {me.pending_stack_delta !== 0 && (
              <span className="font-label-fine text-[9px] text-secondary">
                ({me.pending_stack_delta > 0 ? '+' : ''}
                {me.pending_stack_delta} next)
              </span>
            )}
          </div>
        </div>

        {heroUsedCards.length > 0 && (
          <div
            className={`flex items-center gap-1.5 ml-auto flex-shrink-0 transition-opacity ${me.status === 'folded' ? 'opacity-40 grayscale' : ''
              }`}
            title="Used / Split Cards"
          >
            <span className="font-label-fine text-[8px] uppercase tracking-wider text-primary/70 font-bold">
              {heroUsedLabel}
            </span>
            <div className={`flex ${heroUsedCards.length > 3 ? '-space-x-2.5' : '-space-x-1.5'} flex-shrink-0`}>
              {heroUsedCards.map((card, idx) => (
                <PlayingCard
                  key={`${hand?.hand_number}-used-${idx}-${card.code}`}
                  card={card}
                  size="sm"
                  className="flex-shrink-0 !w-6 !h-9 md:!w-7 md:!h-10"
                />
              ))}
            </div>
          </div>
        )}

        {isBusted && me.pending_rebuy_request === null && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setRebuyModalOpen(true);
            }}
            className={`${heroUsedCards.length > 0 ? 'ml-1' : 'ml-auto'
              } px-2.5 py-1 rounded bg-primary-container hover:bg-primary text-on-primary font-label-action text-[10px] uppercase font-bold tracking-wider transition-colors flex-shrink-0`}
          >
            Rebuy
          </button>
        )}

        {me.pending_rebuy_request !== null && (
          <span
            className={`${heroUsedCards.length > 0 ? 'ml-1' : 'ml-auto'
              } px-2 py-0.5 rounded bg-secondary-container text-secondary-fixed font-label-fine text-[9px] uppercase flex-shrink-0`}
          >
            Rebuy Pending
          </span>
        )}

        {me.stack > 0 && (
          <button
            type="button"
            title={
              me.wants_sit_out
                ? 'Sit back in next hand'
                : me.status === 'sitting_out'
                  ? 'Sitting back in next hand (click to stay sitting out)'
                  : 'Sit out next hand'
            }
            onClick={(e) => {
              e.stopPropagation();
              toggleSitOut(!me.wants_sit_out);
            }}
            className={`${heroUsedCards.length > 0 || isBusted || me.pending_rebuy_request !== null
                ? 'ml-1'
                : 'ml-auto'
              } px-2 py-1 rounded text-[9px] font-label-fine uppercase font-bold tracking-wider transition-colors flex-shrink-0 border ${me.wants_sit_out
                ? 'bg-primary/20 border-primary/50 text-primary'
                : me.status === 'sitting_out'
                  ? 'bg-secondary/20 border-secondary/50 text-secondary'
                  : 'bg-surface-container hover:bg-surface-container-high border-outline-variant/30 text-on-surface-variant'
              }`}
          >
            {me.wants_sit_out ? 'Sitting Out' : me.status === 'sitting_out' ? 'Joining Next' : 'Sit Out'}
          </button>
        )}
      </div>
    </div>
  );
}

