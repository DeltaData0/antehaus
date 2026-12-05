/** Engraved brass casino Dealer puck with beveled rim and inset inner ring. */
export function DealerButton() {
  return (
    <div
      title="Dealer Button"
      className="relative w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 select-none shadow-[0_3px_10px_rgba(0,0,0,0.85),inset_0_1px_1px_rgba(255,250,210,0.7)] border border-[#a87e1b]"
      style={{
        background:
          'radial-gradient(circle at 32% 28%, #fff1b8 0%, #f2ca50 28%, #c99724 70%, #7d590d 100%)',
      }}
    >
      <span className="absolute inset-[2.5px] rounded-full border border-dashed border-[#4d3500]/55 pointer-events-none" />
      <span className="font-headline-md text-[11px] font-black leading-none text-[#2c1d00] drop-shadow-[0_1px_0_rgba(255,244,185,0.6)]">
        D
      </span>
    </div>
  );
}
