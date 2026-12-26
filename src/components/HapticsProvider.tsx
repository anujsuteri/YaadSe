import { useEffect } from 'react';
import { haptic, type HapticKind } from '@/lib/haptics';

const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  'select',
  'input[type="checkbox"]',
  'input[type="radio"]',
  '[role="button"]',
  '[role="switch"]',
  '[role="tab"]',
  'summary',
].join(',');

function resolveHapticKind(el: Element): HapticKind {
  const explicit = el.getAttribute('data-haptic') as HapticKind | null;
  if (explicit) return explicit;

  if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') {
    return 'off';
  }

  const tag = el.tagName.toLowerCase();
  const role = el.getAttribute('role');

  if (tag === 'input' || tag === 'select' || role === 'switch' || role === 'tab') {
    return 'selection';
  }

  if (el.closest('nav')) {
    return 'selection';
  }

  if (
    el.classList.contains('yaadse-btn-dark') ||
    el.getAttribute('type') === 'submit'
  ) {
    return 'medium';
  }

  if (tag === 'a') {
    return 'selection';
  }

  return 'light';
}

/**
 * Global subtle tactile feedback via single delegated pointerdown listener.
 * Elements with `data-haptic="off"` opt out so custom multi-beat patterns never double-fire.
 */
export function HapticsProvider() {
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (event.button > 0) return; // Ignore right/middle clicks
      const target = event.target as Element | null;
      if (!target || typeof target.closest !== 'function') return;

      const interactive = target.closest(INTERACTIVE_SELECTOR);
      if (!interactive) return;

      const kind = resolveHapticKind(interactive);
      haptic.byKind(kind);
    };

    document.addEventListener('pointerdown', onPointerDown, { passive: true, capture: true });
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, []);

  return null;
}
