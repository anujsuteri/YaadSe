import type { DeviceNotificationState } from '@/data/family';
import { apiRequestJson } from './apiClient';

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const buf = new ArrayBuffer(raw.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < raw.length; i++) {
    out[i] = raw.charCodeAt(i);
  }
  return out;
}

function arrayBufferToBase64Url(buf: ArrayBuffer | null): string {
  if (!buf) return '';
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

export function getDevicePushState(): DeviceNotificationState {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'allowed';
  if (Notification.permission === 'denied') return 'blocked';
  return 'default';
}

export async function subscribeDeviceForPush(params: {
  elderId?: string | null;
  vapidPublicKey: string | null;
}): Promise<{ ok: boolean; state: DeviceNotificationState; error?: string }> {
  const state = getDevicePushState();
  if (state === 'unsupported') {
    return {
      ok: false,
      state: 'unsupported',
      error: 'This browser does not support Web Push notifications.',
    };
  }

  const vapidPublicKey = params.vapidPublicKey?.trim();
  if (!vapidPublicKey) {
    return {
      ok: false,
      state,
      error: 'Push alerts are not available on this server right now. Please try again in a moment.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission === 'denied') {
    return { ok: false, state: 'blocked', error: 'Notifications were blocked in browser settings.' };
  }
  if (permission !== 'granted') {
    return { ok: false, state: 'default', error: 'Permission was not granted.' };
  }

  let registration = await navigator.serviceWorker.getRegistration();
  if (!registration) {
    registration = await navigator.serviceWorker.register('/sw.js');
  }
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const p256dh = arrayBufferToBase64Url(subscription.getKey('p256dh'));
  const auth = arrayBufferToBase64Url(subscription.getKey('auth'));
  if (!subscription.endpoint || !p256dh || !auth) {
    return { ok: false, state: 'default', error: 'Browser did not return valid push keys.' };
  }

  try {
    await apiRequestJson('/api/push/subscribe', {
      method: 'POST',
      body: JSON.stringify({
        elderId: params.elderId ?? null,
        endpoint: subscription.endpoint,
        p256dh,
        auth,
        userAgent: navigator.userAgent.slice(0, 200),
      }),
    });
    return { ok: true, state: 'allowed' };
  } catch (err) {
    return {
      ok: false,
      state: 'allowed',
      error: err instanceof Error ? err.message : 'Could not save push subscription.',
    };
  }
}

export async function unsubscribeDeviceFromPush(): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe().catch(() => undefined);

  await apiRequestJson('/api/push/unsubscribe', {
    method: 'POST',
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
}
