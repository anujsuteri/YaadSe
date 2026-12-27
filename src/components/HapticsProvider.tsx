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
  '[data-haptic]:not([data-haptic="off"])',
].join(',');

const TOUCH_SCROLL_SLOP_PX = 12;
const TOUCH_CLICK_DEDUPE_MS = 500;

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
 * Global subtle tactile feedback via user-activation events (touchend without scroll, plus click fallback).
 * Firing on touchend / click guarantees browser user-activation permission for navigator.vibrate and iOS switch Taptic feedback.
 * Elements with `data-haptic="off"` opt out so custom multi-beat patterns run solely from their handler.
 */
export function HapticsProvider() {
  useEffect(() => {
    let touchStartX = 0;
    let touchStartY = 0;
    let touchActive = false;
    let lastTouchHapticAt = 0;

    const triggerForTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof Element) || typeof target.closest !== 'function') return false;
      const interactive = target.closest(INTERACTIVE_SELECTOR);
      if (!interactive) return false;

      const kind = resolveHapticKind(interactive);
      if (kind === 'off') return false;

      haptic.byKind(kind);
      return true;
    };

    const onTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) {
        touchActive = false;
        return;
      }
      const touch = event.touches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchActive = true;
    };

    const onTouchEnd = (event: TouchEvent) => {
      if (!touchActive) return;
      touchActive = false;

      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = Math.abs(touch.clientX - touchStartX);
      const dy = Math.abs(touch.clientY - touchStartY);
      if (dx > TOUCH_SCROLL_SLOP_PX || dy > TOUCH_SCROLL_SLOP_PX) return;

      if (triggerForTarget(event.target)) {
        lastTouchHapticAt = performance.now();
      }
    };

    const onTouchCancel = () => {
      touchActive = false;
    };

    const onClick = (event: MouseEvent) => {
      if (event.button > 0) return;
      // Avoid double-buzzing if touchend already triggered feedback for this tap
      if (performance.now() - lastTouchHapticAt < TOUCH_CLICK_DEDUPE_MS) {
        return;
      }
      triggerForTarget(event.target);
    };

    document.addEventListener('touchstart', onTouchStart, { passive: true, capture: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true, capture: true });
    document.addEventListener('touchcancel', onTouchCancel, { passive: true, capture: true });
    document.addEventListener('click', onClick, { passive: true, capture: true });

    return () => {
      document.removeEventListener('touchstart', onTouchStart, { capture: true });
      document.removeEventListener('touchend', onTouchEnd, { capture: true });
      document.removeEventListener('touchcancel', onTouchCancel, { capture: true });
      document.removeEventListener('click', onClick, { capture: true });
    };
  }, []);

  return null;
}
