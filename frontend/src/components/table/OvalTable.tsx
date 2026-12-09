import { ReactNode } from 'react';
import { CommunityBoard } from './CommunityBoard';
import { ShowdownBanner } from '../overlays/ShowdownBanner';
import { AntehausLogo } from '../shared/AntehausLogo';
import { useGameStore } from '../../store/useGameStore';
import { useTableTension } from '../../hooks/useTableTension';

interface OvalTableProps {
  children?: ReactNode; // SeatLayout + felt overlays
}

const FELT_GRADIENTS: Record<'emerald' | 'obsidian' | 'burgundy', string> = {
  emerald: 'from-[#163f31] via-[#103427] to-[#0c281e]',
  obsidian: 'from-[#232732] via-[#171a22] to-[#0e1016]',
  burgundy: 'from-[#4d1a24] via-[#341018] to-[#20080d]',
};

export function OvalTable({ children }: OvalTableProps) {
  const hand = useGameStore((s) => s.room?.hand);
  const roomMode = useGameStore((s) => s.room?.game_mode);
  const feltTheme = useGameStore((s) => s.feltTheme);
  const tension = useTableTension();
  const mode = hand?.mode ?? roomMode;
  const isThreeBoards =
    mode === 'three_two_one' || mode === 'tictactoe' || (hand?.community_boards?.length ?? 0) >= 3;
  const isPickingPhase =
    hand?.phase === 'partition' ||
    hand?.phase === 'discard' ||
    hand?.phase === 'draw' ||
    hand?.phase === 'blackjack_hit';

  // On desktop horizontal ovals, anchor 3-board / picking phases cleanly at the top while reserving bottom space for Hero's hole cards;
  // on tall mobile portrait ovals, center with generous bottom clearance so boards never sit behind Hero's hole cards.
  const feltAlignClass =
    isThreeBoards || isPickingPhase
      ? 'justify-center pt-2 pb-20 md:justify-start md:pt-3 md:pb-24'
      : 'justify-center pb-10 md:pb-16';

  const spotlightBackground =
    tension === 'intense'
      ? 'radial-gradient(ellipse at 50% 42%, rgba(242,202,80,0.30) 0%, rgba(217,95,38,0.09) 45%, transparent 74%)'
      : tension === 'warm'
        ? 'radial-gradient(ellipse at 50% 42%, rgba(242,202,80,0.23) 0%, rgba(242,202,80,0.06) 44%, transparent 73%)'
        : 'radial-gradient(ellipse at 50% 42%, rgba(242,202,80,0.16) 0%, rgba(242,202,80,0.04) 42%, transparent 72%)';

  const inlayBorderClass =
    tension === 'intense'
      ? 'border-primary/50 shadow-[inset_0_0_24px_rgba(242,202,80,0.14)]'
      : tension === 'warm'
        ? 'border-primary/32 shadow-[inset_0_0_16px_rgba(242,202,80,0.07)]'
        : 'border-primary/15';

  const traceBorderClass =
    tension === 'intense'
      ? 'border-primary/35'
      : tension === 'warm'
        ? 'border-primary/20'
        : 'border-primary/10';

  return (
    <div className="relative w-full max-w-[340px] md:max-w-[1140px] h-full min-h-[320px] md:min-h-[280px] max-h-none md:max-h-[520px] rounded-[60px] md:rounded-[240px] bg-surface-container-high p-[10px] md:p-[18px] shadow-[0_25px_60px_rgba(0,0,0,0.85)] flex items-center justify-center transition-all">
      {/* Dark Charcoal Padded Armrest Rail */}
      <div className="w-full h-full rounded-[50px] md:rounded-[222px] bg-surface-container-low p-[8px] md:p-[12px] flex items-center justify-center relative shadow-[inset_0_2px_8px_rgba(0,0,0,0.9)]">
        {/* Gold Hairline Rail Inlay Track */}
        <div
          className={`w-full h-full rounded-[42px] md:rounded-[210px] bg-secondary-container/20 p-[6px] md:p-[10px] flex items-center justify-center relative border transition-all duration-700 ${inlayBorderClass}`}
        >
          {/* FELT SURFACE WITH OVERHEAD RADIAL SPOTLIGHT */}
          <div
            className={`w-full h-full rounded-[36px] md:rounded-[200px] bg-gradient-to-b ${FELT_GRADIENTS[feltTheme]} relative overflow-hidden flex flex-col items-center ${feltAlignClass} shadow-[inset_0_12px_36px_rgba(0,0,0,0.75)] transition-colors duration-300`}
          >
            {/* Reactive Overhead Community Board Spotlight */}
            <div
              className="absolute inset-0 pointer-events-none transition-all duration-700"
              style={{ background: spotlightBackground }}
            />

            {/* Felt Texture Dot Grid */}
            <div className="absolute inset-0 opacity-[0.035] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

            {/* Antehaus Watermarked Center Emblem */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.06]">
              <AntehausLogo className="text-primary w-[120px] h-[120px] md:w-[220px] md:h-[220px]" />
            </div>

            {/* Oval Betting Line Trace */}
            <div
              className={`absolute inset-x-[10%] inset-y-[10%] rounded-[36px] md:rounded-[150px] border pointer-events-none transition-colors duration-700 ${traceBorderClass}`}
            />

            <ShowdownBanner />
            <CommunityBoard />
          </div>
        </div>
      </div>

      {/* Radial Seats */}
      {children}
    </div>
  );
}

