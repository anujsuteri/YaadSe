import type { TriageLevel, TriageSource } from '@/lib/sarvamExtras';

interface TriageBadgeProps {
  level: TriageLevel;
  confidence?: number | null;
  source?: TriageSource | null;
  showDetails?: boolean;
}

const LABELS: Record<TriageLevel, string> = {
  normal: 'Normal',
  'follow-up': 'Follow-up',
  urgent: 'Urgent',
};

const STYLES: Record<TriageLevel, string> = {
  normal: 'bg-[#ECE9E1] text-[#35332E]',
  'follow-up': 'bg-[#CFBD3D]/40 text-[#141413]',
  urgent: 'bg-[#FF7850] text-[#141413]',
};

export function TriageBadge({
  level,
  confidence,
  source,
  showDetails = false,
}: TriageBadgeProps) {
  const pct =
    showDetails && typeof confidence === 'number' && Number.isFinite(confidence)
      ? `${Math.round(confidence * 100)}%`
      : null;

  const sourceHint =
    showDetails && source === 'keyword_backup'
      ? 'safety backup'
      : showDetails && source === 'hybrid'
        ? 'Prism + backup'
        : showDetails && source === 'prism'
          ? 'Prism'
          : null;

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium whitespace-nowrap ${STYLES[level]}`}
      title={sourceHint ? `Call triage (${sourceHint})` : 'Call triage'}
    >
      <span>{LABELS[level]}</span>
      {pct ? <span className="opacity-75 tabular-nums">{pct}</span> : null}
      {!pct && sourceHint && source !== 'none' ? (
        <span className="opacity-75">{sourceHint}</span>
      ) : null}
    </span>
  );
}
