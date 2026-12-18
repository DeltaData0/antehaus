import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useGameStore } from '../../store/useGameStore';
import { CategoryMeta, GameModeName, ModeMeta } from '../../store/types';
import { MaterialIcon } from '../shared/MaterialIcon';
import { overlayFadeVariants } from '../../animations/presets';

type SegmentTone = 'gold' | 'emerald' | 'amber' | 'sky';

interface PotSplitSegment {
  label: string;
  shareLabel: string;
  weight: number;
  cardsLabel: string;
  tone: SegmentTone;
}

interface HoleRequirementSpec {
  mandatory: boolean;
  badge: string;
  detail: string;
}

interface ModeRuleSpec {
  holeRequirement: HoleRequirementSpec;
  potSplits: PotSplitSegment[];
  deal: string;
  flow: string;
  showdown: string;
}

const MODE_RULES: Record<GameModeName, ModeRuleSpec> = {
  holdem: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Hole',
      detail: 'No mandatory hole count — form your best 5-card hand using 0, 1, or both hole cards with the 5-card board.',
    },
    potSplits: [
      {
        label: "Texas Hold'em",
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
    ],
    deal: 'Each seated player receives 2 private hole cards alongside 5 shared community cards.',
    flow: 'Four betting rounds: Preflop -> Flop (3 board cards) -> Turn (4th card) -> River (5th card).',
    showdown: 'Best 5-card poker hand wins 100% of the pot (ties split evenly; odd chip goes left of Dealer).',
  },
  tictactoe: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory • Exact 2 Hole + 3 Line',
      detail: 'You MUST use both of your 2 hole cards combined with 3 community cards from a single straight Tic-Tac-Toe line.',
    },
    potSplits: [
      {
        label: '3x3 Grid Line',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: 'Exact 2 Hole + 3 Line',
        tone: 'gold',
      },
    ],
    deal: 'Each player receives 2 private hole cards; the board is a 3x3 grid (9 community cards total).',
    flow: 'Preflop Bet -> Flop reveals 4 corners -> Turn reveals 4 middle edges (hollow square) -> River reveals the center card.',
    showdown: 'Best 5-card hand using exact 2 hole cards + 3 cards along any row, column, or main diagonal wins 100% of the pot.',
  },
  double_pot: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Hole / Board',
      detail: 'No mandatory hole count — each board independently allows 0, 1, or 2 of your hole cards to make a 5-card hand.',
    },
    potSplits: [
      {
        label: 'Board 1',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: 'Board 2',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'emerald',
      },
    ],
    deal: 'Each player receives 2 private hole cards played across 2 separate 5-card community boards.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting; both boards deal Flop, Turn, and River together.',
    showdown: 'Pot splits 50/50: Board 1 winner claims 50% and Board 2 winner claims 50% in turnwise 5s reveals.',
  },
  three_two_one: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • Exact 3 / 2 / 1',
      detail: 'Mandatory partition after River into 3 cards (must use exact 3+2 on B1), 2 cards (exact 2+3 on B2), and 1 card (exact 1+4 on B3).',
    },
    potSplits: [
      {
        label: 'Board 1 (3+2)',
        shareLabel: '33.3%',
        weight: 1,
        cardsLabel: '3 Hole • Exact 3+2',
        tone: 'gold',
      },
      {
        label: 'Board 2 (2+3)',
        shareLabel: '33.3%',
        weight: 1,
        cardsLabel: '2 Hole • Exact 2+3',
        tone: 'emerald',
      },
      {
        label: 'Board 3 (1+4)',
        shareLabel: '33.3%',
        weight: 1,
        cardsLabel: '1 Hole • Exact 1+4',
        tone: 'amber',
      },
    ],
    deal: 'Each player receives 6 hole cards and plays across 3 simultaneous 5-card community boards (Max 6 players).',
    flow: 'Preflop -> Flop -> Turn -> River betting, followed by a mandatory 3 + 2 + 1 hole-card partition.',
    showdown: 'Three equal 1/3 pots revealed top-down (5s each): B1 uses exact 3 hole + 2 board, B2 exact 2+3, B3 exact 1+4.',
  },
  seven_card_double: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • 2 Hold’em + 5 In-Hand',
      detail: 'Mandatory partition into a 2-card Hold’em hand (0–2 usable with board) and a 5-card In-Hand poker hand (all 5 used, no board).',
    },
    potSplits: [
      {
        label: "Hold'em",
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: '5-Card In-Hand',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '5 Hole (All 5)',
        tone: 'emerald',
      },
    ],
    deal: 'Each player receives 7 hole cards alongside 1 shared 5-card community board (Max 6 players).',
    flow: 'Preflop -> Flop -> Turn -> River betting, then partition your 7 cards into 2 Hold’em + 5 In-Hand Poker.',
    showdown: 'Pot splits 50/50 in turnwise 5s reveals: best 5-card In-Hand poker hand wins 50%; best Hold’em hand wins 50%.',
  },
  hilo_holdem: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • 2 High + 2 Low',
      detail: 'Mandatory 2+2 partition after River; each split plays standard Hold’em (0, 1, or 2 of its 2 assigned hole cards usable).',
    },
    potSplits: [
      {
        label: 'High Hold’em',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: '2-7 Low Hold’em',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'sky',
      },
    ],
    deal: 'Each player receives 4 hole cards alongside 5 shared community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then partition your 4 cards into 2 High + 2 Low.',
    showdown: 'Pot splits 50/50 (5s staged reveal): best High hand wins 50%; worst 2-7 Low hand (Aces high, straights/flushes hurt) wins 50%.',
  },
  omaha: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory • Exact 2 Hole + 3 Board',
      detail: 'You MUST combine exactly 2 of your 4 hole cards with exactly 3 of the 5 community cards — never 1 or 3 hole cards.',
    },
    potSplits: [
      {
        label: 'Omaha Pot',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: 'Exact 2 of 4 + 3 Board',
        tone: 'gold',
      },
    ],
    deal: 'Each player receives 4 private hole cards alongside 5 shared community cards.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting.',
    showdown: 'Highest 5-card poker hand formed strictly with exact 2 hole + 3 board cards wins 100% of the pot.',
  },
  pineapple: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory • Discard 1 + Exact 2+3',
      detail: 'Discard 1 card after the Flop, then at Showdown you MUST use both remaining hole cards + exact 3 board cards.',
    },
    potSplits: [
      {
        label: 'Crazy Pineapple',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: 'Exact 2 Remaining + 3 Board',
        tone: 'gold',
      },
    ],
    deal: 'Each player receives 3 private hole cards alongside 5 shared community cards.',
    flow: 'Preflop Bet -> Flop Bet -> Mandatory Discard (drop 1 hole card before Turn) -> Turn Bet -> River Bet.',
    showdown: 'Highest 5-card hand made with exact 2 remaining hole cards + 3 board cards wins 100% of the pot.',
  },
  hilo_omaha: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory • Exact 2+3 (Both Sides)',
      detail: 'You MUST use exact 2 of your 4 hole cards + exact 3 board cards for BOTH High and 2-7 Low (different pairs of hole cards allowed).',
    },
    potSplits: [
      {
        label: 'High Omaha',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: 'Exact 2 of 4 + 3 Board',
        tone: 'gold',
      },
      {
        label: '2-7 Low Omaha',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: 'Exact 2 of 4 + 3 Board',
        tone: 'sky',
      },
    ],
    deal: 'Each player receives 4 private hole cards alongside 5 shared community cards.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting (no post-river partition needed).',
    showdown: 'Pot splits 50/50 (5s staged reveal): High (exact 2+3) wins 50%; 2-7 No-Qualifier Worst Hand (exact 2+3, Ace high) wins 50%.',
  },
  joker_holdem: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Hole',
      detail: 'No mandatory hole count — form your best 5-card hand using 0, 1, or 2 hole cards; any Joker acts as any card.',
    },
    potSplits: [
      {
        label: 'Wild Hold’em',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
    ],
    deal: 'Standard 2 hole cards + 5 community cards from a deck seeded with 1–4 Wild Jokers.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting.',
    showdown: 'Best 5-card hand wins 100% of the pot; Jokers substitute for any card, making Five of a Kind the top rank.',
  },
  pokerpatti: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • 2 Hold’em + 3 Teen Patti',
      detail: 'Mandatory partition after River into 3 Teen Patti cards (all 3 used, no board) + 2 Hold’em cards (0–2 usable with board).',
    },
    potSplits: [
      {
        label: "Hold'em",
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: 'Teen Patti (3-Card)',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '3 Hole (All 3)',
        tone: 'emerald',
      },
    ],
    deal: 'Each player receives 5 private hole cards alongside 5 shared community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then partition your 5 hole cards into 3 Teen Patti + 2 Hold’em.',
    showdown: 'Pot splits 50/50 (5s staged reveal): Teen Patti (Trail > Pure Seq > Seq > Color > Pair > High) wins 50%; Hold’em wins 50%.',
  },
  poker21: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • 2 Hold’em + 2 Blackjack',
      detail: 'Mandatory partition into 2 Blackjack cards (both count toward <= 21, A+A = 12) + 2 Hold’em cards (0–2 usable with board).',
    },
    potSplits: [
      {
        label: "Hold'em",
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: 'Blackjack <= 21',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (Both)',
        tone: 'amber',
      },
    ],
    deal: 'Each player receives 4 private hole cards alongside 5 shared community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then partition into 2 Hold’em + 2 Blackjack cards.',
    showdown: 'Pot splits 50/50 (5s staged reveal): closest Blackjack total <= 21 (A=1/11, A+A=12) wins 50%; Hold’em wins 50%.',
  },
  five55: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • 2 Hold’em + 3 Target-555',
      detail: 'Mandatory partition into 3 Target-555 cards (all 3 form your 3-digit score) + 2 Hold’em cards (0–2 usable with board).',
    },
    potSplits: [
      {
        label: "Hold'em",
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: 'Target 555',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '3 Hole (All 3)',
        tone: 'amber',
      },
    ],
    deal: 'Each player receives 5 private hole cards alongside 5 shared community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then partition 3 Target-555 cards + 2 Hold’em cards.',
    showdown: 'Pot splits 50/50 (5s staged reveal): 3-digit number closest to 555 (A=1, 10/J/Q/K=0) wins 50%; Hold’em wins 50%.',
  },
  seven77: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • 2 Hold’em + 3 Target-777',
      detail: 'Mandatory partition into 3 Target-777 cards (all 3 form your 3-digit score) + 2 Hold’em cards (0–2 usable with board).',
    },
    potSplits: [
      {
        label: "Hold'em",
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: 'Target 777',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '3 Hole (All 3)',
        tone: 'amber',
      },
    ],
    deal: 'Each player receives 5 private hole cards alongside 5 shared community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then partition 3 Target-777 cards + 2 Hold’em cards.',
    showdown: 'Pot splits 50/50 (5s staged reveal): 3-digit number closest to 777 (A=1, 10/J/Q/K=0) wins 50%; Hold’em wins 50%.',
  },
  nine99: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory Split • 2 Hold’em + 3 Target-999',
      detail: 'Mandatory partition into 3 Target-999 cards (all 3 form your 3-digit score) + 2 Hold’em cards (0–2 usable with board).',
    },
    potSplits: [
      {
        label: "Hold'em",
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
      {
        label: 'Target 999',
        shareLabel: '50%',
        weight: 1,
        cardsLabel: '3 Hole (All 3)',
        tone: 'amber',
      },
    ],
    deal: 'Each player receives 5 private hole cards alongside 5 shared community cards.',
    flow: 'Preflop -> Flop -> Turn -> River betting, then partition 3 Target-999 cards + 2 Hold’em cards.',
    showdown: 'Pot splits 50/50 (5s staged reveal): 3-digit number closest to 999 (A=1, 10/J/Q/K=0) wins 50%; Hold’em wins 50%.',
  },
  five_card_draw: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory • All 5 In-Hand Cards',
      detail: 'There are 0 community cards — your final 5 in-hand cards directly form your complete poker hand.',
    },
    potSplits: [
      {
        label: '5-Card Draw',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: 'All 5 Hole (0 Board)',
        tone: 'gold',
      },
    ],
    deal: 'Each player receives 5 private hole cards with no community board (Max 5 players).',
    flow: 'Pre-Draw Bet -> Discard & Draw 0–5 replacement cards -> Post-Draw Final Bet.',
    showdown: 'Best 5-card in-hand poker hand wins 100% of the pot.',
  },
  blackjack_mayhem: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory • Exact 2 Hole + 3 Board',
      detail: 'Even if you hit extra cards during Blackjack, Showdown MUST use exact 2 of your hole cards + exact 3 board cards.',
    },
    potSplits: [
      {
        label: 'Blackjack Mayhem',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: 'Exact 2 Hole + 3 Board',
        tone: 'gold',
      },
    ],
    deal: 'Each player receives 2 initial hole cards alongside 5 community cards (Max 6 players).',
    flow: 'Preflop Bet -> Blackjack Hit/Stand (>21 busts & folds; hitting 21 or Natural 21 collects 1 BB bounty/player) -> Flop -> Turn -> River.',
    showdown: 'Best 5-card hand using exact 2 of your hole cards + 3 board cards wins 100% of the main pot.',
  },
  roulette_flop: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Hole',
      detail: 'No mandatory hole count — once past the Roulette Flop, showdown uses standard Hold’em (0, 1, or 2 hole cards).',
    },
    potSplits: [
      {
        label: 'Roulette Hold’em',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
    ],
    deal: 'Each player receives 2 private hole cards alongside 5 community cards (Max 8 players).',
    flow: 'Preflop Bet -> Blind 4-Suit Vote -> Reveal suits + 1 Flop card/1.5s (0 match = pay 1 BB & fold; 1 = safe; 2 = +1 BB bounty/picker; 3 = win pot now!) -> Turn -> River.',
    showdown: 'If no 3-suit Flop flush ended the hand early, best 5-card Hold’em hand wins 100% of the pot.',
  },
  kill_card: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Hole',
      detail: 'No mandatory hole count (standard 0–2 hole cards usable), though holding the Dealer’s Kill Rank triggers a 1 BB bounty on any win.',
    },
    potSplits: [
      {
        label: 'Kill Card Hold’em',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
    ],
    deal: 'Dealer picks 1 of 13 Kill Ranks (2–A) before 2 hole cards + 5 community cards are dealt (Max 8 players).',
    flow: 'Standard Preflop -> Flop -> Turn -> River Hold’em betting.',
    showdown: 'Best 5-card hand wins 100% of the pot. Any pot winner (showdown or fold-out) holding the Kill Rank collects +1 BB from every dealt player.',
  },
  elevator: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Hole',
      detail: 'No mandatory hole count — make your best 5-card hand from your 2 hole cards and the finished 5-card Elevator board.',
    },
    potSplits: [
      {
        label: 'Elevator Hold’em',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Hole (0–2 usable)',
        tone: 'gold',
      },
    ],
    deal: '2 private hole cards + 5 community board slots (with lowest-card elevator replacements on Flop, Turn, and River).',
    flow: 'Preflop Bet -> Flop (3 dealt, lowest replaced; new card stays even if lower) -> Bet -> Turn (+1, lowest on board replaced) -> Bet -> River (+1, lowest on board replaced) -> Bet. Aces high; suit tie-break: ♣ < ♦ < ♥ < ♠.',
    showdown: 'Best 5-card poker hand from your 2 hole cards and finished 5-card board wins 100% of the pot.',
  },
  haunted_holdem: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Hole',
      detail: 'No mandatory hole count — use 0, 1, or 2 of your hole cards combined with the main board AND every face-up Haunted folded card.',
    },
    potSplits: [
      {
        label: 'Haunted Hold’em',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Hole + Haunted Pool',
        tone: 'gold',
      },
    ],
    deal: '2 private hole cards + 5 community cards + 2 face-up Haunted cards added every time any opponent folds.',
    flow: 'Standard Preflop -> Flop -> Turn -> River betting. Whenever a player folds (even preflop), their 2 cards join the middle face-up immediately.',
    showdown: 'Best 5-card poker hand from your 2 hole cards + 5 board cards + all Haunted folded cards wins 100% of the pot.',
  },
  good_bad_ugly: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Live Hole',
      detail: 'No mandatory hole count, but dead cards matching The Bad cannot be played and holding The Ugly eliminates you on the River (unless everyone holds it).',
    },
    potSplits: [
      {
        label: 'Good, Bad, Ugly',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Hole (Live Cards)',
        tone: 'gold',
      },
    ],
    deal: '3 hidden fate cards (Good, Bad, Ugly) placed face-down in the middle + 2 private hole cards + 5 board cards.',
    flow: 'Preflop Bet -> Flop + Good flips (rank is WILD everywhere) -> Bet -> Turn + Bad flips (rank is DEAD everywhere) -> Bet -> River + Ugly flips (holders knocked out at once unless all would fold) -> River Bet.',
    showdown: 'Best 5-card hand from surviving live cards (with Good wild & Bad dead) wins 100% of the pot.',
  },
  deuce_wild_draw: {
    holeRequirement: {
      mandatory: true,
      badge: 'Mandatory • All 5 In-Hand (2s Wild)',
      detail: '0 community cards — all 5 cards in your hand form your poker hand, and every 2 (Deuce) acts as any wild card.',
    },
    potSplits: [
      {
        label: 'Deuce Wild Draw',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: 'All 5 Hole (2s Wild)',
        tone: 'gold',
      },
    ],
    deal: 'Each player receives 5 private hole cards with no community board (Max 5 players).',
    flow: 'Pre-Draw Bet -> Discard & Draw 0–5 replacement cards -> Post-Draw Final Bet.',
    showdown: 'Best 5-card hand wins 100% of the pot; every 2 substitutes for any card (Five of a Kind is the top rank).',
  },
  mega_draft: {
    holeRequirement: {
      mandatory: false,
      badge: 'Flexible • 0, 1, or 2 Drafted Hole',
      detail: 'You draft your 2 hole cards one by one across two private draft rounds (1.5x players rounded up); at Showdown use 0, 1, or 2 drafted hole cards.',
    },
    potSplits: [
      {
        label: 'Mega Draft Hold’em',
        shareLabel: '100%',
        weight: 1,
        cardsLabel: '2 Drafted (0–2 usable)',
        tone: 'gold',
      },
    ],
    deal: 'Pre-hand Sealed Auction (min 1 BB): 1st & 2nd (and any tied 2nd-place players) pay their bids, which split evenly among 3rd–Nth players (who also keep their own bids back). Ties for 1st trigger blind re-bids adding onto prior bids. In 2P or if everyone else ties for 2nd, all bids go into the pot.',
    flow: 'Sealed Auction + Leaderboard -> Draft Round 1 (1.5x players rounded up, e.g. 3P=5, 4P=6, 5P=8 cards face-down, visible only during your 8s turn) -> Reshuffle leftover -> Draft Round 2 -> Flop opens immediately (no Preflop bet) -> Flop -> Turn -> River.',
    showdown: 'Best 5-card Hold’em hand from your 2 drafted hole cards + 5 community cards wins 100% of the pot.',
  },
};

const TONE_CLASSES: Record<
  SegmentTone,
  { card: string; bar: string; badge: string; text: string }
> = {
  gold: {
    card: 'bg-[#f2ca50]/10 border-[#f2ca50]/40',
    bar: 'bg-gradient-to-r from-[#f2ca50] to-[#ffe088] shadow-[0_0_10px_rgba(242,202,80,0.45)]',
    badge: 'bg-[#f2ca50]/20 text-primary border-[#f2ca50]/40',
    text: 'text-primary',
  },
  emerald: {
    card: 'bg-[#a6d0bd]/10 border-[#a6d0bd]/40',
    bar: 'bg-gradient-to-r from-[#a6d0bd] to-[#c1ecd9] shadow-[0_0_10px_rgba(166,208,189,0.4)]',
    badge: 'bg-[#a6d0bd]/20 text-secondary border-[#a6d0bd]/40',
    text: 'text-secondary',
  },
  amber: {
    card: 'bg-amber-500/10 border-amber-400/40',
    bar: 'bg-gradient-to-r from-amber-400 to-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.4)]',
    badge: 'bg-amber-500/20 text-amber-300 border-amber-400/40',
    text: 'text-amber-300',
  },
  sky: {
    card: 'bg-sky-500/10 border-sky-400/40',
    bar: 'bg-gradient-to-r from-sky-400 to-cyan-300 shadow-[0_0_10px_rgba(56,189,248,0.4)]',
    badge: 'bg-sky-500/20 text-sky-300 border-sky-400/40',
    text: 'text-sky-300',
  },
};

function PotSplitLine({ potSplits }: { potSplits: PotSplitSegment[] }) {
  const isSplit = potSplits.length > 1;
  const splitSummary = isSplit
    ? `${potSplits.length}-Way Split (${potSplits.map((s) => s.shareLabel).join(' / ')})`
    : 'Single Pot (100%)';

  return (
    <div className="bg-surface-container-lowest/90 p-3.5 rounded-xl border border-outline-variant/35 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <MaterialIcon name="call_split" className="text-primary text-[15px]" />
          <span className="font-label-fine text-[10px] uppercase tracking-wider text-primary font-bold">
            Pot Split Line
          </span>
        </div>
        <span className="font-label-fine text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface-container border border-outline-variant/40 text-on-surface-variant font-bold">
          {splitSummary}
        </span>
      </div>

      {/* Labeled Mode + Card-Count Columns Proportional to Split */}
      <div className="flex items-stretch gap-1.5 w-full">
        {potSplits.map((seg) => {
          const styles = TONE_CLASSES[seg.tone];
          return (
            <div
              key={`${seg.label}-${seg.shareLabel}`}
              style={{ flexGrow: seg.weight, flexBasis: 0 }}
              className={`min-w-0 rounded-lg border px-2.5 py-2 flex flex-col justify-between gap-1 ${styles.card}`}
            >
              <div className="flex items-center justify-between gap-1 flex-wrap">
                <span className={`font-label-action text-[11px] font-bold truncate ${styles.text}`}>
                  {seg.label}
                </span>
                <span className="font-pot-display text-[11px] font-bold text-on-surface">
                  {seg.shareLabel}
                </span>
              </div>
              <span
                className={`self-start font-label-fine text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded border font-bold ${styles.badge}`}
              >
                {seg.cardsLabel}
              </span>
            </div>
          );
        })}
      </div>

      {/* Proportional Pot Line Track */}
      <div className="flex items-center gap-1.5 w-full h-2.5 rounded-full bg-surface-container p-0.5 border border-outline-variant/30">
        {potSplits.map((seg) => {
          const styles = TONE_CLASSES[seg.tone];
          return (
            <div
              key={`line-${seg.label}`}
              style={{ flexGrow: seg.weight, flexBasis: 0 }}
              className={`h-full rounded-full ${styles.bar}`}
              title={`${seg.label} (${seg.shareLabel}) • ${seg.cardsLabel}`}
            />
          );
        })}
      </div>
    </div>
  );
}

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
  const activeMode = useMemo(
    () => (room ? modes.find((m) => m.name === room.game_mode) ?? null : null),
    [modes, room]
  );

  const gridModes = useMemo(
    () =>
      modes.filter(
        (m) => m.name !== room?.game_mode && (catFilter === 'all' || m.category === catFilter)
      ),
    [modes, catFilter, room?.game_mode]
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
  const effSettings = room.pending_settings ?? room.settings;
  const activeSpecials: Array<{ label: string; rule: string }> = [];
  if (effSettings.bounty_72o_enabled) {
    const bb = effSettings.bounty_72o_bb ?? 2;
    activeSpecials.push({
      label: `72o Bounty (${bb} BB)`,
      rule: `Any pot winner (showdown or fold-out) holding strictly 2 cards — 7 and 2 offsuit — collects ${bb} BB from every dealt player.`,
    });
  }
  if (effSettings.duplicate_card_enabled) {
    activeSpecials.push({
      label: 'Duplicate Card (5-of-a-Kind)',
      rule: 'One random standard card is duplicated in the deck before wilds/jokers; Five of a Kind becomes the top poker rank.',
    });
  }
  if (effSettings.wild_ace_enabled) {
    activeSpecials.push({
      label: 'Wild Ace (Any Suit)',
      rule: 'An extra Wild Ace (Aw) is added to the deck and acts as an Ace of any suit (cannot be duplicated).',
    });
  }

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
              className="w-full max-w-2xl bg-surface-container-low border border-primary/35 rounded-2xl shadow-[0_24px_70px_rgba(0,0,0,0.92)] overflow-hidden flex flex-col max-h-[85vh]"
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
                    <div className="flex items-center gap-2">
                      <h2 className="font-headline-md text-lg text-on-surface leading-tight">
                        {selectedMode ? selectedMode.label : 'Game Modes & Rules'}
                      </h2>
                      {selectedMode && selectedMode.name === room.game_mode && (
                        <span className="font-label-fine text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary/20 border border-primary/50 text-primary font-bold">
                          Active
                        </span>
                      )}
                    </div>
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
                <div className="p-5 overflow-y-auto space-y-3.5">
                  <p className="font-body-md text-xs md:text-sm text-on-surface-variant leading-relaxed">
                    {selectedMode.description}
                  </p>

                  {activeSpec && (
                    <>
                      {/* 1. Proportional Pot Split Line */}
                      <PotSplitLine potSplits={activeSpec.potSplits} />

                      {/* 2. Mandatory vs. Flexible Hole-Card Rule Callout */}
                      <div
                        className={`p-3.5 rounded-xl border flex flex-col gap-1.5 ${
                          activeSpec.holeRequirement.mandatory
                            ? 'bg-[#f2ca50]/10 border-[#f2ca50]/45'
                            : 'bg-[#a6d0bd]/10 border-[#a6d0bd]/35'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            <MaterialIcon
                              name={activeSpec.holeRequirement.mandatory ? 'lock' : 'tune'}
                              className={`text-[15px] ${
                                activeSpec.holeRequirement.mandatory ? 'text-primary' : 'text-secondary'
                              }`}
                            />
                            <span
                              className={`font-label-fine text-[10px] uppercase tracking-wider font-bold ${
                                activeSpec.holeRequirement.mandatory ? 'text-primary' : 'text-secondary'
                              }`}
                            >
                              {activeSpec.holeRequirement.mandatory
                                ? 'Mandatory Hole-Card Rule'
                                : 'Flexible Hole-Card Rule'}
                            </span>
                          </div>
                          <span
                            className={`font-label-fine text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full border font-bold ${
                              activeSpec.holeRequirement.mandatory
                                ? 'bg-[#f2ca50]/20 text-primary border-[#f2ca50]/45'
                                : 'bg-[#a6d0bd]/20 text-secondary border-[#a6d0bd]/40'
                            }`}
                          >
                            {activeSpec.holeRequirement.badge}
                          </span>
                        </div>
                        <p className="text-xs text-on-surface leading-relaxed">
                          {activeSpec.holeRequirement.detail}
                        </p>
                      </div>

                      {/* 3. Uniform 3-Step Rule Breakdown */}
                      <div className="grid grid-cols-1 gap-2.5">
                        <div className="bg-surface-container p-3.5 rounded-xl border border-outline-variant/25">
                          <span className="font-label-fine text-[10px] uppercase tracking-wider text-primary font-bold block mb-1">
                            01 • Deal &amp; Board
                          </span>
                          <p className="text-xs text-on-surface leading-relaxed">{activeSpec.deal}</p>
                        </div>
                        <div className="bg-surface-container p-3.5 rounded-xl border border-outline-variant/25">
                          <span className="font-label-fine text-[10px] uppercase tracking-wider text-secondary font-bold block mb-1">
                            02 • Streets &amp; Action
                          </span>
                          <p className="text-xs text-on-surface leading-relaxed">{activeSpec.flow}</p>
                        </div>
                        <div className="bg-surface-container p-3.5 rounded-xl border border-outline-variant/25">
                          <span className="font-label-fine text-[10px] uppercase tracking-wider text-primary font-bold block mb-1">
                            03 • Showdown &amp; Payout
                          </span>
                          <p className="text-xs text-on-surface leading-relaxed">{activeSpec.showdown}</p>
                        </div>
                      </div>
                    </>
                  )}

                  {/* 4. Seat Constraints & Active Special Settings Modifiers */}
                  {activeSpecials.length > 0 && (
                    <div className="p-3.5 rounded-xl bg-surface-container-lowest/90 border border-primary/35 space-y-2">
                      <span className="font-label-fine text-[10px] uppercase tracking-wider text-primary font-bold block">
                        Active Table Special Settings
                      </span>
                      <div className="space-y-1.5">
                        {activeSpecials.map((sp) => (
                          <div key={sp.label} className="text-xs text-on-surface-variant leading-relaxed">
                            <span className="text-primary font-bold">{sp.label}:</span> {sp.rule}
                          </div>
                        ))}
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
                <div className="p-4 flex flex-col gap-3 overflow-y-auto">
                  {activeSpecials.length > 0 && (
                    <div className="px-3 py-2 rounded-xl bg-primary/10 border border-primary/35 flex flex-wrap items-center gap-1.5">
                      <span className="font-label-fine text-[9px] uppercase tracking-wider text-primary font-bold mr-1">
                        Active Special Settings:
                      </span>
                      {activeSpecials.map((sp) => (
                        <span
                          key={sp.label}
                          className="px-2 py-0.5 rounded-full bg-surface-container-lowest border border-primary/40 font-label-fine text-[9px] text-primary font-bold"
                        >
                          {sp.label}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Pinned Active Gamemode Card on Top with Glowing Boundary */}
                  {activeMode && (() => {
                    const spec = MODE_RULES[activeMode.name];
                    const isSplit = spec.potSplits.length > 1;
                    return (
                      <button
                        type="button"
                        onClick={() => setSelectedMode(activeMode)}
                        className="w-full text-left p-3.5 rounded-xl border-2 border-[#f2ca50]/85 bg-gradient-to-r from-[#f2ca50]/15 via-surface-container to-[#f2ca50]/10 shadow-[0_0_24px_rgba(242,202,80,0.28)] ring-1 ring-[#f2ca50]/40 hover:shadow-[0_0_30px_rgba(242,202,80,0.42)] transition-all flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 w-full">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="w-2 h-2 rounded-full bg-primary animate-pulse shrink-0" />
                            <span className="font-label-action text-sm md:text-base text-on-surface font-bold truncate">
                              {activeMode.label}
                            </span>
                            <span className="font-label-fine text-[9px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary text-on-primary font-bold shrink-0">
                              Active Mode
                            </span>
                          </div>
                          <span className="inline-flex items-center gap-1 font-label-fine text-[10px] uppercase tracking-wider text-primary font-bold shrink-0">
                            Rules
                            <MaterialIcon name="arrow_forward" className="text-[14px]" />
                          </span>
                        </div>

                        <p className="font-body-md text-[11px] text-on-surface-variant line-clamp-2">
                          {activeMode.description}
                        </p>

                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          <span className="font-label-fine text-[9px] uppercase px-2 py-0.5 rounded-full bg-surface-container-lowest/90 border border-[#f2ca50]/40 text-primary font-bold">
                            {isSplit
                              ? `${spec.potSplits.length}-Way Pot Split`
                              : '100% Single Pot'}
                          </span>
                          <span
                            className={`font-label-fine text-[9px] uppercase px-2 py-0.5 rounded-full border font-bold ${
                              spec.holeRequirement.mandatory
                                ? 'bg-[#f2ca50]/15 border-[#f2ca50]/40 text-primary'
                                : 'bg-[#a6d0bd]/15 border-[#a6d0bd]/35 text-secondary'
                            }`}
                          >
                            {spec.holeRequirement.badge}
                          </span>
                        </div>
                      </button>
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

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 overflow-y-auto pr-1 max-h-[44vh]">
                    {gridModes.map((m) => {
                      const spec = MODE_RULES[m.name];
                      const isSplit = spec.potSplits.length > 1;
                      return (
                        <button
                          key={m.name}
                          type="button"
                          onClick={() => setSelectedMode(m)}
                          className="text-left p-3 rounded-xl border bg-surface-container hover:bg-surface-container-high border-outline-variant/25 hover:border-primary/40 transition-all flex flex-col gap-1.5"
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span className="font-label-action text-sm text-on-surface font-bold">
                              {m.label}
                            </span>
                            <span className="font-label-fine text-[9px] uppercase px-2 py-0.5 rounded-full bg-surface-container-lowest text-primary font-bold">
                              {m.tag || m.category}
                            </span>
                          </div>
                          <p className="font-body-md text-[11px] text-on-surface-variant line-clamp-2">
                            {m.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-1 pt-0.5">
                            <span className="font-label-fine text-[9px] uppercase px-1.5 py-0.5 rounded bg-surface-container-lowest border border-outline-variant/30 text-on-surface-variant font-bold">
                              {isSplit ? `${spec.potSplits.length}-Split` : '100% Pot'}
                            </span>
                            <span
                              className={`font-label-fine text-[9px] uppercase px-1.5 py-0.5 rounded border font-bold ${
                                spec.holeRequirement.mandatory
                                  ? 'bg-[#f2ca50]/10 border-[#f2ca50]/35 text-primary'
                                  : 'bg-[#a6d0bd]/10 border-[#a6d0bd]/30 text-secondary'
                              }`}
                            >
                              {spec.holeRequirement.mandatory ? 'Mandatory Hole' : 'Flexible Hole'}
                            </span>
                          </div>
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
