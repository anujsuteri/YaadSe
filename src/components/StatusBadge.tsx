import type { DoseStatus } from '../data/content';
import { FilledIcon, type FilledIconName } from './dashboard/FilledIcon';

interface StatusBadgeProps {
  status: DoseStatus;
  size?: 'sm' | 'md';
  className?: string;
}

const STATUS_META: Record<
  DoseStatus,
  {
    label: string;
    icon: FilledIconName;
    iconColor: string;
    classes: string;
  }
> = {
  taken: {
    label: 'Taken',
    icon: 'checkCircle',
    iconColor: 'text-[#1E5C99]',
    classes: 'bg-[#83BEF8]/28 text-[#141413] border-[#83BEF8]/65',
  },
  not_taken: {
    label: 'Not taken',
    icon: 'cancelCircle',
    iconColor: 'text-[#B93A18]',
    classes: 'bg-[#FF7850]/22 text-[#141413] border-[#FF7850]/65',
  },
  no_answer: {
    label: 'No answer',
    icon: 'callMissed',
    iconColor: 'text-[#A95308]',
    classes: 'bg-[#FFAA55]/26 text-[#141413] border-[#FFAA55]/75',
  },
  upcoming: {
    label: 'Upcoming',
    icon: 'clock',
    iconColor: 'text-[#5E5B54]',
    classes: 'bg-[#ECE9E1] text-[#141413] border-[#141413]/12',
  },
  scheduled: {
    label: 'Scheduled',
    icon: 'clock',
    iconColor: 'text-[#5E5B54]',
    classes: 'bg-[#ECE9E1] text-[#141413] border-[#141413]/12',
  },
  calling: {
    label: 'On call',
    icon: 'callRinging',
    iconColor: 'text-[#6E5F04]',
    classes: 'bg-[#CFBD3D]/32 text-[#141413] border-[#CFBD3D]/90',
  },
};

export function StatusBadge({ status, size = 'sm', className = '' }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  const sizeClasses =
    size === 'md'
      ? 'px-2.5 py-0.5 text-[11.5px] gap-1.5'
      : 'px-2 py-0.5 text-[11px] gap-1';

  return (
    <span
      className={`inline-flex items-center font-medium border rounded-full whitespace-nowrap shrink-0 leading-tight shadow-[inset_0_1px_0_rgba(255,255,255,0.45)] ${meta.classes} ${sizeClasses} ${className}`}
    >
      <FilledIcon
        name={meta.icon}
        size={size === 'md' ? 12 : 11}
        className={meta.iconColor}
      />
      <span>{meta.label}</span>
    </span>
  );
}
