import { HugeiconsIcon } from '@hugeicons/react';
import {
  CheckmarkCircle02Icon,
  CancelCircleIcon,
  CallMissed01Icon,
  Clock01Icon,
  CallRinging02Icon,
} from '@hugeicons/core-free-icons';
import type { DoseStatus } from '../data/content';

interface StatusBadgeProps {
  status: DoseStatus;
  size?: 'sm' | 'md';
  className?: string;
}

const STATUS_META: Record<
  DoseStatus,
  {
    label: string;
    icon: typeof CheckmarkCircle02Icon;
    classes: string;
  }
> = {
  taken: {
    label: 'Taken',
    icon: CheckmarkCircle02Icon,
    classes: 'bg-[#83BEF8]/32 text-[#141413] border-[#83BEF8]/75',
  },
  not_taken: {
    label: 'Not taken',
    icon: CancelCircleIcon,
    classes: 'bg-[#FF7850]/24 text-[#141413] border-[#FF7850]/75',
  },
  no_answer: {
    label: 'No answer',
    icon: CallMissed01Icon,
    classes: 'bg-[#FFAA55]/28 text-[#141413] border-[#FFAA55]/80',
  },
  upcoming: {
    label: 'Upcoming',
    icon: Clock01Icon,
    classes: 'bg-[#E8E5DC] text-[#141413] border-[#141413]/14',
  },
  scheduled: {
    label: 'Scheduled',
    icon: Clock01Icon,
    classes: 'bg-[#E8E5DC] text-[#141413] border-[#141413]/14',
  },
  calling: {
    label: 'On call',
    icon: CallRinging02Icon,
    classes: 'bg-[#CFBD3D]/35 text-[#141413] border-[#CFBD3D]',
  },
};

export function StatusBadge({ status, size = 'sm', className = '' }: StatusBadgeProps) {
  const meta = STATUS_META[status];
  const sizeClasses =
    size === 'md'
      ? 'px-3 py-1 text-[13px] gap-1.5'
      : 'px-2.5 py-0.5 text-[11.5px] gap-1';

  return (
    <span
      className={`inline-flex items-center font-medium border rounded-full whitespace-nowrap shrink-0 leading-tight ${meta.classes} ${sizeClasses} ${className}`}
    >
      <HugeiconsIcon
        icon={meta.icon}
        size={size === 'md' ? 14 : 12}
        strokeWidth={1.9}
        aria-hidden="true"
      />
      <span>{meta.label}</span>
    </span>
  );
}
