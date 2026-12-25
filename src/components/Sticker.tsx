import { HugeiconsIcon } from '@hugeicons/react';
import type { IconSvgElement } from '@hugeicons/react';

interface StickerProps {
  label: string;
  tone?: 'mustard' | 'coral' | 'sky' | 'tangerine' | 'candy';
  rotation?: 'left' | 'right';
  icon?: IconSvgElement;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<StickerProps['tone']>, string> = {
  mustard: 'bg-[#CFBD3D] text-[#141413]',
  coral: 'bg-[#FF7850] text-[#141413]',
  sky: 'bg-[#83BEF8] text-[#141413]',
  tangerine: 'bg-[#FFAA55] text-[#141413]',
  candy: 'bg-[#E994B0] text-[#141413]',
};

const ROTATE_CLASSES: Record<NonNullable<StickerProps['rotation']>, string> = {
  left: '-rotate-6',
  right: 'rotate-6',
};

export function Sticker({
  label,
  tone = 'mustard',
  rotation = 'left',
  icon,
  className = '',
}: StickerProps) {
  return (
    <div
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-medium tracking-tight shadow-[0_8px_20px_rgba(20,20,19,0.12)] select-none whitespace-nowrap ${TONE_CLASSES[tone]} ${ROTATE_CLASSES[rotation]} ${className}`}
    >
      {icon ? (
        <HugeiconsIcon icon={icon} size={13} strokeWidth={1.9} aria-hidden="true" />
      ) : null}
      <span>{label}</span>
    </div>
  );
}
