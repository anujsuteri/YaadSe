-- YaadSe calls table for Sarvam 105B call summaries
-- Run via Supabase SQL editor or `supabase db push`.

create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  elder_id text not null,
  medicine_name text,
  transcript text not null,
  language text not null default 'hi-IN',
  called_at timestamptz not null default now(),
  duration_seconds integer check (duration_seconds is null or duration_seconds >= 0),
  attempts integer not null default 1 check (attempts >= 1),

  -- Sarvam 105B structured summary fields
  medicine_taken text not null default 'unclear'
    check (medicine_taken in ('yes', 'no', 'unclear')),
  summary text,
  mood text,
  food text,
  problem text,
  urgent boolean not null default false,
  urgent_keyword_hit text,

  -- Processing & audit state
  review_status text not null default 'ready'
    check (review_status in ('ready', 'needs_review')),
  raw_model_error text,
  is_test_data boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists calls_elder_called_at_idx
  on public.calls (elder_id, called_at desc);

create index if not exists calls_review_status_idx
  on public.calls (review_status)
  where review_status = 'needs_review';

create index if not exists calls_urgent_idx
  on public.calls (urgent)
  where urgent = true;

alter table public.calls enable row level security;

-- Lock down direct anonymous writes; Edge Functions insert using the service role key.
-- Family read access policy should be scoped to authenticated family members via
-- elder ownership once Supabase Auth is enabled.
drop policy if exists "Authenticated family members can read calls" on public.calls;
create policy "Authenticated family members can read calls"
  on public.calls
  for select
  to authenticated
  using (true);
