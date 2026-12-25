-- YaadSe COMPLETE Supabase SQL schema (single file, idempotent)
-- Paste into Supabase Dashboard -> SQL Editor -> Run (or use `supabase db push`).
-- Includes all 7 tables: elders, medicines, call_times, calls, health_issues, family, push_subscriptions
-- Includes all indexes, unique deduplication keys, updated_at triggers, strict owner-scoped RLS,
-- and the safe pg_cron + pg_net + Vault scheduler block.

create extension if not exists pgcrypto;

-- 1. Elders (with language, recorded consent, pause state for stop_requested)
create table if not exists public.elders (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  full_name text not null,
  child_name text not null default 'Family',
  phone_e164 text not null check (phone_e164 ~ '^\+91[6-9][0-9]{9}$'),
  preferred_language text not null default 'Hindi',
  timezone text not null default 'Asia/Kolkata',

  -- Explicit recorded consent gate (calls are blocked unless consent_given = true AND consent_recorded_at IS NOT NULL)
  consent_given boolean not null default false,
  consent_recorded_at timestamptz,
  consent_note text,

  -- Stop-requested / pause state (auto-paused when elder asks to stop calls)
  calls_paused boolean not null default false,
  paused_reason text,
  paused_at timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists elders_owner_idx on public.elders (owner_id);

-- 2. Medicines
create table if not exists public.medicines (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  elder_id uuid not null references public.elders(id) on delete cascade,
  medicine_name text not null,
  note text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists medicines_elder_idx on public.medicines (elder_id) where is_active = true;
create index if not exists medicines_owner_idx on public.medicines (owner_id);

-- 3. Call times (IST "HH:MM" slots per medicine)
create table if not exists public.call_times (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  elder_id uuid not null references public.elders(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  time_hhmm text not null check (time_hhmm ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (medicine_id, time_hhmm)
);

create index if not exists call_times_active_hhmm_idx on public.call_times (time_hhmm) where is_active = true;
create index if not exists call_times_owner_idx on public.call_times (owner_id);

-- 4. Calls (history, transcripts, Sarvam 105B / Samvaad outputs, webhook dedup, retry & queue tracking)
create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  elder_id text not null,
  medicine_name text,
  transcript text not null default '',
  language text not null default 'hi-IN',
  called_at timestamptz not null default now(),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  attempts integer not null default 1 check (attempts >= 1),
  medicine_taken text not null default 'unclear' check (medicine_taken in ('yes', 'no', 'unclear')),
  summary text,
  mood text,
  food text,
  problem text,
  urgent boolean not null default false,
  urgent_keyword_hit text,
  review_status text not null default 'ready' check (review_status in ('ready', 'needs_review')),
  raw_model_error text,
  is_test_data boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.calls
  add column if not exists owner_id uuid references auth.users(id) on delete cascade,
  add column if not exists elder_uuid uuid references public.elders(id) on delete cascade,
  add column if not exists medicine_id uuid references public.medicines(id) on delete set null,
  add column if not exists call_time_id uuid references public.call_times(id) on delete set null,
  add column if not exists medicine_note text,
  add column if not exists dose_date date,
  add column if not exists scheduled_time_hhmm text,
  add column if not exists attempt_number integer not null default 1 check (attempt_number in (1, 2)),
  add column if not exists is_retry boolean not null default false,
  add column if not exists retry_of_call_id uuid references public.calls(id) on delete set null,
  add column if not exists retry_scheduled_at timestamptz,
  add column if not exists provider text not null default 'sarvam_samvaad',
  add column if not exists provider_attempt_id text,
  add column if not exists provider_interaction_id text,
  add column if not exists webhook_event_key text,
  add column if not exists call_status text not null default 'completed'
    check (call_status in (
      'queued', 'dialing', 'connected', 'no_answer', 'busy', 'failed',
      'completed', 'skipped_no_consent', 'skipped_paused', 'skipped_test_guard'
    )),
  add column if not exists connectivity_status text,
  add column if not exists stop_requested boolean not null default false,
  add column if not exists last_problem_sent text,
  add column if not exists outputs_source text not null default 'sarvam_105b'
    check (outputs_source in ('samvaad_outputs', 'sarvam_105b', 'hybrid', 'none')),
  add column if not exists raw_webhook_payload jsonb,
  add column if not exists push_sent_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- Ensure duplicate safety for webhooks and cron dose slots
create unique index if not exists calls_provider_attempt_uidx
  on public.calls (provider_attempt_id) where provider_attempt_id is not null;

create unique index if not exists calls_provider_interaction_uidx
  on public.calls (provider_interaction_id) where provider_interaction_id is not null;

create unique index if not exists calls_webhook_event_key_uidx
  on public.calls (webhook_event_key) where webhook_event_key is not null;

create unique index if not exists calls_cron_slot_uidx
  on public.calls (call_time_id, dose_date, attempt_number)
  where call_time_id is not null and dose_date is not null;

create index if not exists calls_elder_called_at_idx
  on public.calls (elder_id, called_at desc);

create index if not exists calls_review_status_idx
  on public.calls (review_status)
  where review_status = 'needs_review';

create index if not exists calls_urgent_idx
  on public.calls (urgent)
  where urgent = true;

create index if not exists calls_owner_called_at_idx
  on public.calls (owner_id, called_at desc);

create index if not exists calls_queue_idx
  on public.calls (call_status, created_at asc)
  where call_status in ('queued', 'dialing');

create index if not exists calls_retry_idx
  on public.calls (call_status, retry_scheduled_at asc)
  where call_status in ('no_answer', 'busy') and attempt_number = 1;

-- 5. Health issues (follow-up memory across calls; close when resolved)
create table if not exists public.health_issues (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  elder_id uuid not null references public.elders(id) on delete cascade,
  source_call_id uuid references public.calls(id) on delete set null,
  resolved_call_id uuid references public.calls(id) on delete set null,
  summary text not null,
  severity text not null default 'problem' check (severity in ('problem', 'urgent')),
  status text not null default 'open' check (status in ('open', 'resolved')),
  reported_at timestamptz not null default now(),
  resolved_at timestamptz,
  resolution_note text,
  created_at timestamptz not null default now()
);

create index if not exists health_issues_open_idx
  on public.health_issues (elder_id, reported_at desc) where status = 'open';
create index if not exists health_issues_owner_idx on public.health_issues (owner_id);

-- 6. Family contacts & alert preferences
create table if not exists public.family (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  elder_id uuid not null references public.elders(id) on delete cascade,
  full_name text not null,
  relation text not null default 'Family',
  phone_e164 text not null check (phone_e164 ~ '^\+91[6-9][0-9]{9}$'),
  problem_alerts_enabled boolean not null default true,
  no_answer_alerts_enabled boolean not null default true,
  notification_status text not null default 'pending'
    check (notification_status in ('enabled', 'pending', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists family_elder_idx on public.family (elder_id);
create index if not exists family_owner_idx on public.family (owner_id);

-- 7. Web Push subscriptions (for urgent, problem, and no_answer alerts)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  elder_id uuid references public.elders(id) on delete cascade,
  family_member_id uuid references public.family(id) on delete set null,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  is_active boolean not null default true,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id, endpoint)
);

create index if not exists push_subs_owner_active_idx
  on public.push_subscriptions (owner_id) where is_active = true;

-- 8. Updated-at trigger helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists elders_set_updated_at on public.elders;
create trigger elders_set_updated_at before update on public.elders
  for each row execute function public.set_updated_at();

drop trigger if exists medicines_set_updated_at on public.medicines;
create trigger medicines_set_updated_at before update on public.medicines
  for each row execute function public.set_updated_at();

drop trigger if exists calls_set_updated_at on public.calls;
create trigger calls_set_updated_at before update on public.calls
  for each row execute function public.set_updated_at();

drop trigger if exists family_set_updated_at on public.family;
create trigger family_set_updated_at before update on public.family
  for each row execute function public.set_updated_at();

drop trigger if exists push_subscriptions_set_updated_at on public.push_subscriptions;
create trigger push_subscriptions_set_updated_at before update on public.push_subscriptions
  for each row execute function public.set_updated_at();

-- 9. Strict Row Level Security on ALL tables (owner-scoped)
alter table public.elders enable row level security;
alter table public.medicines enable row level security;
alter table public.call_times enable row level security;
alter table public.calls enable row level security;
alter table public.health_issues enable row level security;
alter table public.family enable row level security;
alter table public.push_subscriptions enable row level security;

-- Elders
drop policy if exists "elders_owner_all" on public.elders;
create policy "elders_owner_all" on public.elders
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Medicines
drop policy if exists "medicines_owner_all" on public.medicines;
create policy "medicines_owner_all" on public.medicines
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Call times
drop policy if exists "call_times_owner_all" on public.call_times;
create policy "call_times_owner_all" on public.call_times
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Calls (remove old temporary broad read policy)
drop policy if exists "Authenticated family members can read calls" on public.calls;
drop policy if exists "calls_owner_select" on public.calls;
create policy "calls_owner_select" on public.calls
  for select to authenticated
  using (owner_id = auth.uid());

drop policy if exists "calls_owner_update" on public.calls;
create policy "calls_owner_update" on public.calls
  for update to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Health issues (family can read and resolve/update their own issues)
drop policy if exists "health_issues_owner_all" on public.health_issues;
create policy "health_issues_owner_all" on public.health_issues
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Family
drop policy if exists "family_owner_all" on public.family;
create policy "family_owner_all" on public.family
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- Push subscriptions
drop policy if exists "push_subscriptions_owner_all" on public.push_subscriptions;
create policy "push_subscriptions_owner_all" on public.push_subscriptions
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

-- 10. Optional every-minute IST cron scheduler (safe: skips cleanly until Vault secrets exist)
-- To activate later, run ONCE in SQL Editor (replace placeholders):
--   create extension if not exists pg_cron;
--   create extension if not exists pg_net;
--   select vault.create_secret('https://<PROJECT_REF>.supabase.co', 'yaadse_project_url');
--   select vault.create_secret('<YOUR_CRON_SHARED_SECRET>', 'yaadse_cron_secret');
-- Then re-run the DO block below (matching CRON_SECRET in Edge Function secrets).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron')
     and exists (select 1 from pg_extension where extname = 'pg_net')
     and to_regclass('vault.decrypted_secrets') is not null
  then
    if exists (select 1 from vault.decrypted_secrets where name = 'yaadse_project_url')
       and exists (select 1 from vault.decrypted_secrets where name = 'yaadse_cron_secret')
    then
      perform cron.unschedule('yaadse-cron-dispatch')
      where exists (select 1 from cron.job where jobname = 'yaadse-cron-dispatch');

      perform cron.schedule(
        'yaadse-cron-dispatch',
        '* * * * *',
        $cron$
        select
          net.http_post(
            url := (select decrypted_secret from vault.decrypted_secrets where name = 'yaadse_project_url')
                   || '/functions/v1/cron-dispatch',
            headers := jsonb_build_object(
              'Content-Type', 'application/json',
              'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'yaadse_cron_secret')
            ),
            body := '{"source":"pg_cron"}'::jsonb
          );
        $cron$
      );
    else
      raise notice 'Skipping yaadse-cron-dispatch schedule: add vault secrets (yaadse_project_url, yaadse_cron_secret), then re-run this block.';
    end if;
  else
    raise notice 'Skipping yaadse-cron-dispatch schedule: enable pg_cron + pg_net and Vault, then re-run this block.';
  end if;
end
$$;
