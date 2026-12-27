import { useId } from 'react';

interface YaadSeLogoProps {
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
  tone?: 'color' | 'mono' | 'inverted';
  className?: string;
}

const MARK_SIZES = {
  sm: 28,
  md: 34,
  lg: 44,
} as const;

const WORDMARK_CLASSES = {
  sm: 'text-[16px]',
  md: 'text-[18px]',
  lg: 'text-[22px]',
} as const;

export function YaadSeLogo({
  size = 'md',
  showWordmark = true,
  tone = 'color',
  className = '',
}: YaadSeLogoProps) {
  const uid = useId().replace(/:/g, '');
  const px = MARK_SIZES[size];
  const isMono = tone === 'mono';
  const isInverted = tone === 'inverted';

  const inkColor = isInverted ? '#F3F1EB' : '#141413';
  const leftFill = isMono || isInverted ? inkColor : `url(#${uid}-left)`;
  const rightFill = isMono || isInverted ? inkColor : `url(#${uid}-right)`;

  return (
    <span className={`yaadse-logo-group inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        width={px}
        height={px}
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 overflow-visible"
      >
        {!isMono && !isInverted ? (
          <defs>
            <linearGradient
              id={`${uid}-left`}
              x1="4"
              y1="9"
              x2="16"
              y2="24"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#FF7850" />
              <stop offset="100%" stopColor="#FFAA55" />
            </linearGradient>
            <linearGradient
              id={`${uid}-right`}
              x1="28"
              y1="9"
              x2="16"
              y2="24"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#4A9BF0" />
              <stop offset="100%" stopColor="#83BEF8" />
            </linearGradient>
          </defs>
        ) : null}

        {/* Left sculpted voice-petal curving into the Y */}
        <path
          d="M4.2 10.6C4.2 9.16 5.44 8.08 6.86 8.32C11.52 9.11 14.95 12.66 15.65 17.56C15.72 18.08 15.32 18.55 14.79 18.55C10.17 18.55 4.2 15.68 4.2 10.6Z"
          fill={leftFill}
          className="yaadse-logo-left"
        />

        {/* Right sculpted voice-petal mirroring the Y */}
        <path
          d="M27.8 10.6C27.8 9.16 26.56 8.08 25.14 8.32C20.48 9.11 17.05 12.66 16.35 17.56C16.28 18.08 16.68 18.55 17.21 18.55C21.83 18.55 27.8 15.68 27.8 10.6Z"
          fill={rightFill}
          className="yaadse-logo-right"
        />

        {/* Central grounding stem — steady daily habit */}
        <rect x="13.75" y="17.2" width="4.5" height="11.2" rx="2.25" fill={inkColor} />

        {/* Timely chime node — the gentle call pulse */}
        <circle cx="16" cy="6.6" r="2.8" fill={inkColor} className="yaadse-logo-dot" />
      </svg>

      {showWordmark ? (
        <span
          className={`${WORDMARK_CLASSES[size]} font-medium tracking-[-0.03em] leading-none ${
            isInverted ? 'text-[#F3F1EB]' : 'text-[#141413]'
          }`}
        >
          YaadSe
        </span>
      ) : null}
    </span>
  );
}
