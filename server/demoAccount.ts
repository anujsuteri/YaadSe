// Real demo account identity helpers.
//
// Design:
//   - Works out of the box with zero extra env vars using DEFAULT_DEMO_EMAIL (`demo@yaadse.app`).
//   - Optionally override email/name with DEMO_USER_EMAIL / DEMO_USER_NAME.
//   - No passwords, API keys, fake sample data, or simulated calls live here.
//   - Demo accounts are NEVER granted admin privileges (enforced in server/auth.ts).
//   - All records and outbound calls for the demo account go through the exact same
//     real Supabase database and real Sarvam Samvaad calling pipeline as any other account.

import type { User } from '@supabase/supabase-js';

export const DEFAULT_DEMO_EMAIL = 'demo@yaadse.app';

function cleanEnv(name: string): string {
  const raw = process.env[name]?.trim() || '';
  return raw.replace(/^['"]|['"]$/g, '').trim();
}

export function getDemoUserEmail(): string {
  return cleanEnv('DEMO_USER_EMAIL').toLowerCase() || DEFAULT_DEMO_EMAIL;
}

export function getDemoUserName(): string {
  return cleanEnv('DEMO_USER_NAME').slice(0, 100) || 'Demo User';
}

export function isDemoEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return false;
  return normalized === getDemoUserEmail();
}

export function isDemoUser(
  user: Pick<User, 'email' | 'user_metadata'> | null | undefined
): boolean {
  if (!user) return false;
  const email = (user.email ?? '').trim().toLowerCase();
  if (email && isDemoEmail(email)) return true;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  return meta.is_demo === true;
}
