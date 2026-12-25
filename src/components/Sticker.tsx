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
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-medium tracking-tight border border-[#141413]/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_10px_22px_-8px_rgba(20,20,19,0.28)] select-none whitespace-nowrap ${TONE_CLASSES[tone]} ${ROTATE_CLASSES[rotation]} ${className}`}
    >
      {icon ? (
        <HugeiconsIcon icon={icon} size={13} strokeWidth={1.9} aria-hidden="true" />
      ) : null}
      <span>{label}</span>
    </div>
  );
}
