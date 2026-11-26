interface AntehausLogoProps {
  className?: string;
}

/**
 * Antehaus geometric house-spade gold line-art emblem.
 */
export function AntehausLogo({ className = 'w-5 h-5' }: AntehausLogoProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 100 100"
      fill="none"
      stroke="currentColor"
      strokeWidth="4.2"
      strokeLinejoin="miter"
      strokeLinecap="butt"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Outer pitched roof chevron */}
      <path d="M 10 47 L 50 8 L 90 47" />
      {/* Inner spade + flared base */}
      <path d="M 50 20 L 21 49 C 11 60, 14 77, 29 80 C 39 82, 46 76, 50 67 C 47 77, 42 86, 37 92 L 63 92 C 58 86, 53 77, 50 67 C 54 76, 61 82, 71 80 C 86 77, 89 60, 79 49 Z" />
      {/* Inner 4-point concave diamond */}
      <path d="M 50 43 Q 51.5 49.5 56 52 Q 51.5 54.5 50 61 Q 48.5 54.5 44 52 Q 48.5 49.5 50 43 Z" />
    </svg>
  );
}

