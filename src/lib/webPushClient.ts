import { getSupabaseClient } from './supabaseClient';
import type { DeviceNotificationState } from '@/data/family';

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

export function isVapidConfigured(): boolean {
  return Boolean(import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim());
}

export async function subscribeDeviceForPush(params: {
  ownerId: string;
  elderId?: string | null;
}): Promise<{ ok: boolean; state: DeviceNotificationState; error?: string }> {
  const state = getDevicePushState();
  if (state === 'unsupported') {
    return {
      ok: false,
      state: 'unsupported',
      error: 'This browser does not support Web Push notifications.',
    };
  }

  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY?.trim();
  if (!vapidPublicKey) {
    return {
      ok: false,
      state,
      error: 'VITE_VAPID_PUBLIC_KEY is not configured yet.',
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, state, error: 'Supabase is not configured.' };
  }

  const permission = await Notification.requestPermission();
  if (permission === 'denied') {
    return { ok: false, state: 'blocked', error: 'Notifications were blocked in browser settings.' };
  }
  if (permission !== 'granted') {
    return { ok: false, state: 'default', error: 'Permission was not granted.' };
  }

  const registration = await navigator.serviceWorker.register('/sw.js');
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

  const { error } = await client.from('push_subscriptions').upsert(
    {
      owner_id: params.ownerId,
      elder_id: params.elderId ?? null,
      endpoint: subscription.endpoint,
      p256dh,
      auth,
      user_agent: navigator.userAgent.slice(0, 200),
      is_active: true,
      last_error: null,
    },
    { onConflict: 'owner_id,endpoint' }
  );
  if (error) {
    return { ok: false, state: 'allowed', error: error.message };
  }

  return { ok: true, state: 'allowed' };
}

export async function unsubscribeDeviceFromPush(ownerId: string): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration('/sw.js');
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe().catch(() => undefined);

  const client = getSupabaseClient();
  if (!client) return;
  await client
    .from('push_subscriptions')
    .delete()
    .eq('owner_id', ownerId)
    .eq('endpoint', endpoint);
}
