import { ReactNode } from 'react';
import { CommunityBoard } from './CommunityBoard';
import { ShowdownBanner } from '../overlays/ShowdownBanner';

interface OvalTableProps {
  children?: ReactNode; // SeatLayout + felt overlays
}

export function OvalTable({ children }: OvalTableProps) {
  return (
    <div className="relative w-full max-w-[340px] md:max-w-[1140px] h-full min-h-[420px] md:min-h-[280px] max-h-[520px] rounded-[60px] md:rounded-[240px] aspect-[3/4] md:aspect-auto bg-surface-container-high p-[10px] md:p-[18px] shadow-[0_25px_60px_rgba(0,0,0,0.85)] flex items-center justify-center transition-all">
      {/* Dark Charcoal Padded Armrest Rail */}
      <div className="w-full h-full rounded-[50px] md:rounded-[222px] bg-surface-container-low p-[8px] md:p-[12px] flex items-center justify-center relative shadow-[inset_0_2px_8px_rgba(0,0,0,0.9)]">
        {/* Gold Hairline Rail Inlay Track */}
        <div className="w-full h-full rounded-[42px] md:rounded-[210px] bg-secondary-container/20 p-[6px] md:p-[10px] flex items-center justify-center relative border border-primary/15">
          {/* MATTE DEEP EMERALD FELT SURFACE */}
          <div className="w-full h-full rounded-[36px] md:rounded-[200px] bg-gradient-to-b from-[#163f31] via-[#103427] to-[#0c281e] relative overflow-hidden flex flex-col items-center justify-center shadow-[inset_0_12px_36px_rgba(0,0,0,0.75)]">
            {/* Felt Texture Dot Grid */}
            <div className="absolute inset-0 opacity-[0.035] bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />

            {/* Antehaus Watermarked Center Emblem */}
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-[0.045]">
              <svg className="text-primary w-[120px] h-[120px] md:w-[220px] md:h-[220px]" fill="currentColor" viewBox="0 0 100 100">
                <path d="M50 5 C45 25, 20 40, 20 62 C20 74, 29 82, 40 82 C46 82, 48 78, 50 73 C52 78, 54 82, 60 82 C71 82, 80 74, 80 62 C80 40, 55 25, 50 5 Z" />
                <path d="M48 73 L42 95 L58 95 L52 73 Z" />
              </svg>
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

