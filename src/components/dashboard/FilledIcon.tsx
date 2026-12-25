import { useId } from 'react';
import {
  Home01Icon,
  Calendar03Icon,
  Clock01Icon,
  UserGroupIcon,
  Call02Icon,
  BellIcon,
  NotificationOff01Icon,
  CheckmarkCircle02Icon,
  CancelCircleIcon,
  Alert02Icon,
  CallMissed02Icon,
  CallRinging02Icon,
  MedicineBottle01Icon,
  SmileIcon,
  Sad01Icon,
  UserIcon,
  TelephoneIcon,
  SmartPhone01Icon,
  FilterIcon,
  Chat01Icon,
  HeartIcon,
  Delete02Icon,
  Edit02Icon,
  Restaurant01Icon,
} from '@hugeicons/core-free-icons';
import type { IconSvgElement } from '@hugeicons/react';

export type FilledIconName =
  | 'home'
  | 'calendar'
  | 'history'
  | 'family'
  | 'call'
  | 'bell'
  | 'bellOff'
  | 'checkCircle'
  | 'cancelCircle'
  | 'alert'
  | 'callMissed'
  | 'callRinging'
  | 'medicine'
  | 'smile'
  | 'sad'
  | 'food'
  | 'clock'
  | 'user'
  | 'phone'
  | 'smartphone'
  | 'filter'
  | 'chat'
  | 'heart'
  | 'delete'
  | 'edit';

interface IconSpec {
  icon: IconSvgElement;
  /** Indices of silhouette paths that receive solid fill */
  solidIndices: number[];
  /** Indices of open silhouette paths that should be closed with Z before filling */
  closeBeforeFill?: number[];
  /** Indices of stroke paths kept as visible solid outer accents */
  strokeIndices?: number[];
  /** Optional stroke width for accent strokes */
  strokeWidth?: number;
  /** Indices of interior detail paths punched out cleanly via SVG mask */
  cutIndices?: number[];
  /** Optional stroke width for cutout lines */
  cutWidth?: number;
}

/**
 * Renders @hugeicons/core-free-icons paths as crisp, solid-filled icons with
 * transparent inner cutouts via SVG <mask>. Zero background boxes, works on
 * any surface (cream, white, colored badges, or dark #141413 nav pills).
 */
const FILLED_SPECS: Record<FilledIconName, IconSpec> = {
  home: { icon: Home01Icon, solidIndices: [0] },
  calendar: {
    icon: Calendar03Icon,
    solidIndices: [1],
    strokeIndices: [0],
    strokeWidth: 2.2,
    cutIndices: [2, 3],
    cutWidth: 2,
  },
  history: {
    icon: Clock01Icon,
    solidIndices: [0],
    cutIndices: [1],
    cutWidth: 2.3,
  },
  family: {
    icon: UserGroupIcon,
    solidIndices: [0, 1],
    closeBeforeFill: [0],
    strokeIndices: [2, 3, 4, 5],
    strokeWidth: 2,
  },
  call: { icon: Call02Icon, solidIndices: [0] },
  bell: {
    icon: BellIcon,
    solidIndices: [0, 1],
    closeBeforeFill: [0],
  },
  bellOff: {
    icon: NotificationOff01Icon,
    solidIndices: [0, 2],
    closeBeforeFill: [0],
    strokeIndices: [1],
    strokeWidth: 2.1,
  },
  checkCircle: {
    icon: CheckmarkCircle02Icon,
    solidIndices: [0],
    cutIndices: [1],
    cutWidth: 2.4,
  },
  cancelCircle: {
    icon: CancelCircleIcon,
    solidIndices: [0],
    cutIndices: [1],
    cutWidth: 2.3,
  },
  alert: {
    icon: Alert02Icon,
    solidIndices: [0],
    cutIndices: [1, 2],
    cutWidth: 2.2,
  },
  callMissed: {
    icon: CallMissed02Icon,
    solidIndices: [0],
    strokeIndices: [1],
    strokeWidth: 2.2,
  },
  callRinging: {
    icon: CallRinging02Icon,
    solidIndices: [0],
    strokeIndices: [1],
    strokeWidth: 2.1,
  },
  medicine: {
    icon: MedicineBottle01Icon,
    solidIndices: [0, 1],
    closeBeforeFill: [1],
    cutIndices: [2],
    cutWidth: 2.3,
  },
  smile: {
    icon: SmileIcon,
    solidIndices: [0],
    cutIndices: [1, 2],
    cutWidth: 2.1,
  },
  sad: {
    icon: Sad01Icon,
    solidIndices: [0],
    cutIndices: [1, 2],
    cutWidth: 2.1,
  },
  food: {
    icon: Restaurant01Icon,
    solidIndices: [3],
    strokeIndices: [0, 1, 2],
    strokeWidth: 2.1,
  },
  clock: {
    icon: Clock01Icon,
    solidIndices: [0],
    cutIndices: [1],
    cutWidth: 2.3,
  },
  user: {
    icon: UserIcon,
    solidIndices: [0, 1],
    closeBeforeFill: [0],
  },
  phone: {
    icon: TelephoneIcon,
    solidIndices: [0, 2],
    cutIndices: [1],
    cutWidth: 2.2,
  },
  smartphone: {
    icon: SmartPhone01Icon,
    solidIndices: [0],
    cutIndices: [1],
    cutWidth: 2.6,
  },
  filter: { icon: FilterIcon, solidIndices: [0] },
  chat: {
    icon: Chat01Icon,
    solidIndices: [1],
    cutIndices: [0],
    cutWidth: 2.1,
  },
  heart: { icon: HeartIcon, solidIndices: [0] },
  delete: {
    icon: Delete02Icon,
    solidIndices: [0],
    strokeIndices: [1],
    strokeWidth: 2.1,
    cutIndices: [2],
    cutWidth: 2.1,
  },
  edit: {
    icon: Edit02Icon,
    solidIndices: [0],
    strokeIndices: [2],
    strokeWidth: 2.1,
    cutIndices: [1],
    cutWidth: 1.9,
  },
};

function renderPrimitive(
  entry: IconSvgElement[number],
  props: React.SVGProps<SVGPathElement & SVGCircleElement>,
  key: string,
  closePath = false
) {
  const [tag, attrs] = entry;
  if (tag === 'circle') {
    return (
      <circle
        key={key}
        cx={attrs.cx as string | number}
        cy={attrs.cy as string | number}
        r={attrs.r as string | number}
        {...props}
      />
    );
  }
  const rawD = (attrs.d as string) ?? '';
  const d = closePath && !rawD.trim().endsWith('Z') ? `${rawD} Z` : rawD;
  return (
    <path
      key={key}
      d={d}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    />
  );
}

interface FilledIconProps {
  name: FilledIconName;
  size?: number;
  className?: string;
  'aria-hidden'?: boolean;
}

export function FilledIcon({
  name,
  size = 15,
  className = '',
  'aria-hidden': ariaHidden = true,
}: FilledIconProps) {
  const rawId = useId();
  const maskId = `fi-mask-${rawId.replace(/:/g, '')}`;
  const spec = FILLED_SPECS[name];
  const hasCuts = Boolean(spec.cutIndices && spec.cutIndices.length > 0);
  const closeSet = new Set(spec.closeBeforeFill ?? []);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`shrink-0 ${className}`}
      aria-hidden={ariaHidden}
    >
      {hasCuts ? (
        <defs>
          <mask id={maskId}>
            <rect x="0" y="0" width="24" height="24" fill="white" />
            {spec.cutIndices!.map((idx) => {
              const entry = spec.icon[idx];
              if (!entry) return null;
              return renderPrimitive(
                entry,
                {
                  fill: 'none',
                  stroke: 'black',
                  strokeWidth: spec.cutWidth ?? 2.2,
                },
                `cut-${idx}`
              );
            })}
          </mask>
        </defs>
      ) : null}

      <g mask={hasCuts ? `url(#${maskId})` : undefined}>
        {spec.solidIndices.map((idx) => {
          const entry = spec.icon[idx];
          if (!entry) return null;
          return renderPrimitive(
            entry,
            { fill: 'currentColor', stroke: 'none' },
            `solid-${idx}`,
            closeSet.has(idx)
          );
        })}
        {spec.strokeIndices?.map((idx) => {
          const entry = spec.icon[idx];
          if (!entry) return null;
          return renderPrimitive(
            entry,
            {
              fill: 'none',
              stroke: 'currentColor',
              strokeWidth: spec.strokeWidth ?? 2,
            },
            `stroke-${idx}`
          );
        })}
      </g>
    </svg>
  );
}
