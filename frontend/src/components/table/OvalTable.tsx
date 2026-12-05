import { ReactNode } from 'react';
import { CommunityBoard } from './CommunityBoard';
import { ShowdownBanner } from '../overlays/ShowdownBanner';
import { AntehausLogo } from '../shared/AntehausLogo';
import { useGameStore } from '../../store/useGameStore';

interface OvalTableProps {
  children?: ReactNode; // SeatLayout + felt overlays
}

export function OvalTable({ children }: OvalTableProps) {
  const hand = useGameStore((s) => s.room?.hand);
  const roomMode = useGameStore((s) => s.room?.game_mode);
  const mode = hand?.mode ?? roomMode;
  const isThreeBoards = mode === 'three_two_one' || (hand?.community_boards?.length ?? 0) >= 3;
  const isPickingPhase =
    hand?.phase === 'partition' ||
    hand?.phase === 'discard' ||
    hand?.phase === 'draw' ||
    hand?.phase === 'blackjack_hit';

  // On desktop horizontal ovals, anchor 3-board / picking phases near the top of the felt;
  // on tall mobile portrait ovals, keep centered with bottom clearance so boards don't hug the top rail.
  const feltAlignClass =
    isThreeBoards || isPickingPhase
      ? 'justify-center pb-16 md:justify-start md:pt-4 md:pb-24'
      : 'justify-center pb-10 md:pb-16';

  return (
    <div className="relative w-full max-w-[340px] md:max-w-[1140px] h-full min-h-[420px] md:min-h-[280px] max-h-[520px] rounded-[60px] md:rounded-[240px] aspect-[3/4] md:aspect-auto bg-surface-container-high p-[10px] md:p-[18px] shadow-[0_25px_60px_rgba(0,0,0,0.85)] flex items-center justify-center transition-all">
      {/* Dark Charcoal Padded Armrest Rail */}
      <div className="w-full h-full rounded-[50px] md:rounded-[222px] bg-surface-container-low p-[8px] md:p-[12px] flex items-center justify-center relative shadow-[inset_0_2px_8px_rgba(0,0,0,0.9)]">
        {/* Gold Hairline Rail Inlay Track */}
        <div className="w-full h-full rounded-[42px] md:rounded-[210px] bg-secondary-container/20 p-[6px] md:p-[10px] flex items-center justify-center relative border border-primary/15">
          {/* MATTE DEEP EMERALD FELT SURFACE */}
          <div
            className={`w-full h-full rounded-[36px] md:rounded-[200px] bg-gradient-to-b from-[#163f31] via-[#103427] to-[#0c281e] relative overflow-hidden flex flex-col items-center ${feltAlignClass} shadow-[inset_0_12px_36px_rgba(0,0,0,0.75)]`}
          >
            {/* Felt Texture Dot Grid */}
            <div className="absolute inset-0 opacity-[0.035] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

            {/* Antehaus Watermarked Center Emblem */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.06]">
              <AntehausLogo className="text-primary w-[120px] h-[120px] md:w-[220px] md:h-[220px]" />
            </div>

            {/* Oval Betting Line Trace */}
            <div className="absolute inset-x-[10%] inset-y-[10%] rounded-[36px] md:rounded-[150px] border border-primary/10 pointer-events-none" />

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

