// Standalone CLI script for ensuring the single real Demo Account exists in Supabase Auth.
// Creates ONLY the empty non-admin account — no fake sample data, no password required, real calls enabled.
//
// Usage:
//   npm run seed:demo
//
// Required environment variables (read from process.env, .env, or server/.env):
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
// Optional:
//   DEMO_USER_EMAIL      (defaults to "demo@yaadse.app")
//   DEMO_USER_NAME       (defaults to "Demo User")

import dotenv from 'dotenv';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { getSupabaseClient, getSupabaseConfig } from '../server/supabase.ts';
import { isAdminEmail } from '../server/auth.ts';
import { getDemoUserEmail, getDemoUserName } from '../server/demoAccount.ts';

for (const candidate of [resolve(process.cwd(), 'server/.env'), resolve(process.cwd(), '.env')]) {
  if (existsSync(candidate)) {
    dotenv.config({ path: candidate, override: false });
  }
}

async function main(): Promise<void> {
  const email = getDemoUserEmail();
  const fullName = getDemoUserName();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    console.error('Error: Demo email address is invalid.');
    process.exit(1);
  }
  if (isAdminEmail(email)) {
    console.error('Error: Demo email must not match ADMIN_EMAIL.');
    process.exit(1);
  }

  const cfg = getSupabaseConfig();
  if (!cfg.configured) {
    console.error(`Error: Supabase is not configured. Missing: ${cfg.missing.join(', ')}`);
    process.exit(1);
  }

  const admin = getSupabaseClient();
  const { data: linkData, error: linkErr } = await admin.auth.admin.generateLink({
    type: 'magiclink',
    email,
  });
  if (linkErr || !linkData?.user) {
    throw new Error(`Could not create or load demo account: ${linkErr?.message ?? 'unknown error'}`);
  }

  const meta = (linkData.user.user_metadata ?? {}) as Record<string, unknown>;
  const { error: updErr } = await admin.auth.admin.updateUserById(linkData.user.id, {
    email_confirm: true,
    user_metadata: {
      ...meta,
      full_name: fullName,
      preferred_language: 'Hindi',
      timezone: 'Asia/Kolkata',
      is_demo: true,
      accepted_terms_at:
        typeof meta.accepted_terms_at === 'string'
          ? meta.accepted_terms_at
          : new Date().toISOString(),
    },
  });
  if (updErr) {
    throw new Error(`Could not update demo account metadata: ${updErr.message}`);
  }

  console.log(`Ready: real demo account (${email}). No sample data seeded.`);
  console.log('Demo account flags: isDemo=true, isAdmin=false, real outbound calls enabled.');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : 'Demo account setup failed.');
  process.exit(1);
});
