// Tactile haptic feedback engine tuned for Android Chrome (Vibration API) & iOS Safari (switch Taptic fallback).
// - Uses perceptible solid pulse durations (>= 14ms) instead of sub-threshold PWM slices.
// - Triggers synchronously inside user-activation callbacks (touchend / click).
// - Respects user preference in localStorage ('yaadse_haptics_enabled').

const STORAGE_KEY = 'yaadse_haptics_enabled';
const MIN_TAP_INTERVAL_MS = 32;

export type HapticKind =
  | 'off'
  | 'selection'
  | 'light'
  | 'medium'
  | 'heavy'
  | 'soft'
  | 'rigid'
  | 'success'
  | 'warning'
  | 'error'
  | 'nudge';

// Solid vibration durations in ms (alternating [vibrate, pause, vibrate, ...])
// Kept >= 14ms per active pulse so real Android ERM/LRA motors spin up perceptibly.
const VIBRATE_PATTERNS = {
  selection: 14,
  light: 18,
  medium: 26,
  heavy: 38,
  soft: 22,
  rigid: 16,
  nudge: [30, 55, 22],
  success: [20, 55, 34],
  warning: [30, 75, 24],
  error: [32, 42, 32, 42, 32],
  callConnected: [18, 85, 32],
  doseConfirmed: [18, 52, 32],
  deleteConfirmed: [26, 48, 42],
} as const satisfies Record<Exclude<HapticKind, 'off'> | 'callConnected' | 'doseConfirmed' | 'deleteConfirmed', number | number[]>;

type PatternKey = keyof typeof VIBRATE_PATTERNS;

let lastTriggerAt = 0;
let iosSwitchLabel: HTMLLabelElement | null = null;
let pendingIosTimers: number[] = [];

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

function isIosTouchDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  // iPadOS desktop-mode Safari reports MacIntel with touch points
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
}

function ensureIosSwitchLabel(): HTMLLabelElement | null {
  if (typeof document === 'undefined' || !document.body) return null;
  if (iosSwitchLabel && iosSwitchLabel.isConnected) return iosSwitchLabel;

  const id = 'yaadse-haptic-switch';
  const existing = document.getElementById(id) as HTMLInputElement | null;
  if (existing && existing.parentElement instanceof HTMLLabelElement) {
    iosSwitchLabel = existing.parentElement;
    return iosSwitchLabel;
  }

  const label = document.createElement('label');
  label.setAttribute('for', id);
  label.setAttribute('aria-hidden', 'true');
  // Rendered off-screen at 0.001 opacity (NOT display:none) so iOS WebKit fires Taptic feedback on .click().
  label.style.position = 'fixed';
  label.style.top = '-2px';
  label.style.left = '-2px';
  label.style.width = '1px';
  label.style.height = '1px';
  label.style.opacity = '0.001';
  label.style.pointerEvents = 'none';
  label.style.overflow = 'hidden';
  label.style.margin = '0';
  label.style.padding = '0';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.id = id;
  input.tabIndex = -1;
  input.setAttribute('switch', '');
  input.setAttribute('aria-hidden', 'true');

  label.appendChild(input);
  document.body.appendChild(label);
  iosSwitchLabel = label;
  return label;
}

function clearPendingIosTimers(): void {
  for (const timer of pendingIosTimers) {
    window.clearTimeout(timer);
  }
  pendingIosTimers = [];
}

function triggerIosSwitchPulse(pattern: number | number[]): void {
  const label = ensureIosSwitchLabel();
  if (!label) return;

  clearPendingIosTimers();
  try {
    label.click();
  } catch {
    return;
  }

  if (Array.isArray(pattern) && pattern.length > 2) {
    let offsetMs = 0;
    for (let i = 0; i < pattern.length - 1; i += 2) {
      offsetMs += pattern[i] + (pattern[i + 1] ?? 0);
      const timer = window.setTimeout(() => {
        try {
          iosSwitchLabel?.click();
        } catch {
          // ignore
        }
      }, offsetMs);
      pendingIosTimers.push(timer);
    }
  }
}

export function isHapticsSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return canVibrate() || isIosTouchDevice();
}

export function isHapticsEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // Ignore storage errors
  }
  return true;
}

export function setHapticsEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
  if (enabled) {
    fire('rigid', { force: true });
  } else {
    haptic.cancel();
  }
}

function fire(key: PatternKey, opts?: { force?: boolean }): void {
  if (typeof window === 'undefined') return;
  if (!isHapticsEnabled()) return;

  const now = performance.now();
  if (!opts?.force && now - lastTriggerAt < MIN_TAP_INTERVAL_MS) return;
  lastTriggerAt = now;

  const pattern = VIBRATE_PATTERNS[key];

  if (canVibrate()) {
    try {
      const ok = navigator.vibrate(Array.isArray(pattern) ? [...pattern] : pattern);
      if (ok) return;
    } catch {
      // Fall through to iOS switch fallback if needed
    }
  }

  if (isIosTouchDevice()) {
    triggerIosSwitchPulse(Array.isArray(pattern) ? [...pattern] : pattern);
  }
}

export const haptic = {
  /** Micro tick for tabs, nav items, dropdowns, accordion headers, and filter chips. */
  selection: () => fire('selection'),
  /** Soft tap for secondary buttons, links, and opening sheets. */
  light: () => fire('light'),
  /** Crisp press for primary CTAs and form submissions. */
  medium: () => fire('medium'),
  /** Strong emphasis tap for decisive actions. */
  heavy: () => fire('heavy'),
  /** Gentle swell for audio preview start, pause, and switch-off. */
  soft: () => fire('soft'),
  /** Tight mechanical snap for switch-on, copy, and reset. */
  rigid: () => fire('rigid'),
  /** Rising double confirmation for saves, completions, and enabled states. */
  success: (force = true) => fire('success', { force }),
  /** Caution double pulse for confirmations, pauses, and offline warnings. */
  warning: (force = true) => fire('warning', { force }),
  /** Firm triple buzz for validation or network errors. */
  error: (force = true) => fire('error', { force }),
  /** Subtle attention nudge. */
  nudge: () => fire('nudge'),
  /** Physical toggle switch feel (crisp snap on, gentle soften off). */
  toggle: (nextChecked: boolean) => fire(nextChecked ? 'rigid' : 'soft', { force: true }),
  /** Bespoke gentle two-beat pulse when starting a live or demo call. */
  callConnected: () => fire('callConnected', { force: true }),
  /** Bespoke bright double-tick when a medicine dose is confirmed taken. */
  doseConfirmed: () => fire('doseConfirmed', { force: true }),
  /** Bespoke weighty descending pulse on destructive deletion. */
  deleteConfirmed: () => fire('deleteConfirmed', { force: true }),
  /** Dispatch a semantic haptic kind (used by global tap delegation). */
  byKind: (kind: HapticKind) => {
    if (kind === 'off') return;
    fire(kind);
  },
  cancel: () => {
    clearPendingIosTimers();
    if (canVibrate()) {
      try {
        navigator.vibrate(0);
      } catch {
        // ignore
      }
    }
  },
};
