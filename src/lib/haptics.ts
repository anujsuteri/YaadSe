// Premium tactile haptic feedback engine powered by web-haptics.
// - Lazy singleton instance (SSR-safe, graceful no-op when unsupported).
// - Respects user preference in localStorage ('yaadse_haptics_enabled').
// - Subtle cooldown throttle prevents muddy double-buzzing on rapid taps.

import { WebHaptics, defaultPatterns, type HapticInput, type HapticPreset } from 'web-haptics';

const STORAGE_KEY = 'yaadse_haptics_enabled';
const MIN_TAP_INTERVAL_MS = 28;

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

// Bespoke multi-beat signatures tailored to YaadSe's warm medicine-reminder moments.
const CUSTOM_PATTERNS: Record<'callConnected' | 'doseConfirmed' | 'deleteConfirmed', HapticPreset> = {
  callConnected: {
    pattern: [
      { duration: 22, intensity: 0.45 },
      { delay: 90, duration: 36, intensity: 0.85 },
    ],
  },
  doseConfirmed: {
    pattern: [
      { duration: 18, intensity: 0.55 },
      { delay: 55, duration: 32, intensity: 0.95 },
    ],
  },
  deleteConfirmed: {
    pattern: [
      { duration: 28, intensity: 0.85 },
      { delay: 50, duration: 48, intensity: 0.4 },
    ],
  },
};

let instance: WebHaptics | null = null;
let lastTriggerAt = 0;

function getInstance(): WebHaptics | null {
  if (typeof window === 'undefined') return null;
  if (!instance) {
    try {
      instance = new WebHaptics();
    } catch {
      return null;
    }
  }
  return instance;
}

export function isHapticsSupported(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return WebHaptics.isSupported;
  } catch {
    return false;
  }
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
    fire(defaultPatterns.selection, { force: true });
  }
}

function fire(input?: HapticInput, opts?: { force?: boolean }): void {
  if (typeof window === 'undefined') return;
  if (!isHapticsEnabled()) return;

  const now = performance.now();
  if (!opts?.force && now - lastTriggerAt < MIN_TAP_INTERVAL_MS) return;
  lastTriggerAt = now;

  const engine = getInstance();
  if (!engine) return;
  try {
    void engine.trigger(input);
  } catch {
    // Never let haptics interrupt UI actions
  }
}

export const haptic = {
  /** Micro tick for tabs, nav items, dropdowns, accordion headers, and filter chips. */
  selection: () => fire(defaultPatterns.selection),
  /** Soft tap for secondary buttons, links, and opening sheets. */
  light: () => fire(defaultPatterns.light),
  /** Crisp press for primary CTAs and form submissions. */
  medium: () => fire(defaultPatterns.medium),
  /** Strong emphasis tap for decisive actions. */
  heavy: () => fire(defaultPatterns.heavy),
  /** Gentle swell for audio preview start, pause, and switch-off. */
  soft: () => fire(defaultPatterns.soft),
  /** Tight mechanical snap for switch-on, copy, and reset. */
  rigid: () => fire(defaultPatterns.rigid),
  /** Rising double confirmation for saves, completions, and enabled states. */
  success: (force = true) => fire(defaultPatterns.success, { force }),
  /** Caution double pulse for confirmations, pauses, and offline warnings. */
  warning: (force = true) => fire(defaultPatterns.warning, { force }),
  /** Firm triple buzz for validation or network errors. */
  error: (force = true) => fire(defaultPatterns.error, { force }),
  /** Subtle attention nudge. */
  nudge: () => fire(defaultPatterns.nudge),
  /** Physical toggle switch feel (crisp snap on, gentle soften off). */
  toggle: (nextChecked: boolean) =>
    fire(nextChecked ? defaultPatterns.rigid : defaultPatterns.soft, { force: true }),
  /** Bespoke gentle two-beat pulse when starting a live or demo call. */
  callConnected: () => fire(CUSTOM_PATTERNS.callConnected, { force: true }),
  /** Bespoke bright double-tick when a medicine dose is confirmed taken. */
  doseConfirmed: () => fire(CUSTOM_PATTERNS.doseConfirmed, { force: true }),
  /** Bespoke weighty descending pulse on destructive deletion. */
  deleteConfirmed: () => fire(CUSTOM_PATTERNS.deleteConfirmed, { force: true }),
  /** Dispatch a semantic haptic kind (used by global pointer delegation). */
  byKind: (kind: HapticKind) => {
    switch (kind) {
      case 'off':
        return;
      case 'selection':
        fire(defaultPatterns.selection);
        break;
      case 'light':
        fire(defaultPatterns.light);
        break;
      case 'medium':
        fire(defaultPatterns.medium);
        break;
      case 'heavy':
        fire(defaultPatterns.heavy);
        break;
      case 'soft':
        fire(defaultPatterns.soft);
        break;
      case 'rigid':
        fire(defaultPatterns.rigid);
        break;
      case 'success':
        fire(defaultPatterns.success);
        break;
      case 'warning':
        fire(defaultPatterns.warning);
        break;
      case 'error':
        fire(defaultPatterns.error);
        break;
      case 'nudge':
        fire(defaultPatterns.nudge);
        break;
    }
  },
  cancel: () => {
    try {
      instance?.cancel();
    } catch {
      // ignore
    }
  },
};
