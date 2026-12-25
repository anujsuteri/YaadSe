interface YaadSeLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  tone?: 'ink' | 'warm';
  className?: string;
}

const MARK_SIZES = {
  sm: 24,
  md: 28,
  lg: 36,
} as const;

const WORDMARK_CLASSES = {
  sm: 'text-[14px]',
  md: 'text-[15.5px]',
  lg: 'text-[19px]',
} as const;

export function YaadSeLogo({
  size = 'md',
  showWordmark = true,
  tone = 'ink',
  className = '',
}: YaadSeLogoProps) {
  const px = MARK_SIZES[size];
  const isWarm = tone === 'warm';

  return (
    <span className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={px}
        height={px}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_2px_5px_rgba(20,20,19,0.18)]"
      >
        {/* Squircle base */}
        <rect
          x="1"
          y="1"
          width="30"
          height="30"
          rx="9.5"
          fill={isWarm ? '#FF7850' : '#141413'}
        />
        <rect
          x="1.5"
          y="1.5"
          width="29"
          height="29"
          rx="9"
          stroke={isWarm ? '#FFFFFF' : '#FFFFFF'}
          strokeOpacity={isWarm ? 0.34 : 0.14}
        />

        {/* Two gentle interlocking voice curves forming a calm "Y" connection */}
        <path
          d="M8.75 11.25C10.5 11.25 12.6 12.6 14.3 15.2C15.1 16.4 16 17.9 16 20.1V23.1"
          stroke={isWarm ? '#141413' : '#FF865E'}
          strokeWidth="3.1"
          strokeLinecap="round"
        />
        <path
          d="M23.25 11.25C21.5 11.25 19.4 12.6 17.7 15.2C16.9 16.4 16 17.9 16 20.1V23.1"
          stroke={isWarm ? '#FAF6EE' : '#83BEF8'}
          strokeWidth="3.1"
          strokeLinecap="round"
        />

        {/* Soft chime dot — the timely reminder pulse */}
        <circle
          cx="16"
          cy="9.25"
          r="2.2"
          fill={isWarm ? '#FAF6EE' : '#F3F1EB'}
        />
      </svg>

      {showWordmark ? (
        <span
          className={`${WORDMARK_CLASSES[size]} font-medium tracking-[-0.025em] leading-none text-[#141413]`}
        >
          YaadSe
        </span>
      ) : null}
    </span>
  );
}
