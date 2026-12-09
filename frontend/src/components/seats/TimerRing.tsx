import { useTimer } from '../../hooks/useTimer';

interface TimerRingProps {
  initials: string;
  isTurnActive: boolean;
}

export function TimerRing({ initials, isTurnActive }: TimerRingProps) {
  const { progress, secondsLeft, isPaused } = useTimer();

  const dashOffset = isTurnActive ? (1 - progress) * 100 : 100;
  const isUrgent = isTurnActive && !isPaused && secondsLeft > 0 && secondsLeft <= 5;

  return (
    <div
      className={`relative w-9 h-9 flex items-center justify-center flex-shrink-0 rounded-full ${
        isUrgent ? 'animate-pulse shadow-[0_0_16px_rgba(242,202,80,0.6)]' : ''
      }`}
    >
      <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 36 36">
        <path
          className="text-surface-container-high"
          d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
        />
        {isTurnActive && (
          <path
            className={`transition-colors duration-200 ${
              isPaused ? 'text-tertiary' : isUrgent || progress < 0.25 ? 'text-error' : 'text-primary'
            }`}
            strokeDasharray="100"
            strokeDashoffset={dashOffset}
            d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="2.5"
          />
        )}
      </svg>

      <div className="w-7 h-7 rounded-full bg-surface-container-lowest flex items-center justify-center text-[10px] font-label-action text-primary font-bold">
        {initials}
      </div>

      {isTurnActive && (
        <span
          className={`absolute -bottom-1 -right-1 font-label-fine text-[9px] font-bold px-1 rounded-full leading-tight ${
            isPaused
              ? 'bg-tertiary text-on-tertiary'
              : isUrgent
                ? 'bg-error text-on-error animate-pulse'
                : 'bg-primary text-on-primary'
          }`}
        >
          {isPaused ? 'PAUSE' : `${secondsLeft}s`}
        </span>
      )}
    </div>
  );
}

