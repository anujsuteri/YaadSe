-- YaadSe production database schema (PostgreSQL / Supabase)
-- Run once in the Supabase SQL Editor. Safe to re-run (idempotent).
-- Designed for 1,000+ concurrent families with atomic slot deduplication,
-- indexed minute-level IST scheduling, and strict Row Level Security (RLS).

-- -----------------------------------------------------------------------------
-- Extensions & helper trigger
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE OR REPLACE FUNCTION public.yaadse_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = timezone('utc', now());
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Elders
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.elders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  display_name TEXT NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 80),
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 120),
  child_name TEXT NOT NULL DEFAULT 'Family' CHECK (char_length(child_name) BETWEEN 1 AND 80),
  phone_e164 TEXT NOT NULL CHECK (phone_e164 ~ '^\+91[6-9][0-9]{9}$'),
  preferred_language TEXT NOT NULL DEFAULT 'Hindi' CHECK (char_length(preferred_language) BETWEEN 1 AND 40),
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata' CHECK (char_length(timezone) BETWEEN 1 AND 64),
  consent_given BOOLEAN NOT NULL DEFAULT FALSE,
  consent_recorded_at TIMESTAMPTZ NULL,
  consent_note TEXT NULL CHECK (consent_note IS NULL OR char_length(consent_note) <= 300),
  calls_paused BOOLEAN NOT NULL DEFAULT FALSE,
  paused_reason TEXT NULL CHECK (paused_reason IS NULL OR char_length(paused_reason) <= 200),
  paused_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_elders_owner_created
  ON public.elders (owner_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_elders_callable
  ON public.elders (id)
  WHERE consent_given = TRUE AND consent_recorded_at IS NOT NULL AND calls_paused = FALSE;

DROP TRIGGER IF EXISTS trg_elders_updated_at ON public.elders;
CREATE TRIGGER trg_elders_updated_at
  BEFORE UPDATE ON public.elders
  FOR EACH ROW EXECUTE FUNCTION public.yaadse_set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. Medicines
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  elder_id UUID NOT NULL REFERENCES public.elders (id) ON DELETE CASCADE,
  medicine_name TEXT NOT NULL CHECK (char_length(medicine_name) BETWEEN 1 AND 120),
  note TEXT NOT NULL DEFAULT '' CHECK (char_length(note) <= 200),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_medicines_elder_active
  ON public.medicines (elder_id, created_at ASC)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_medicines_owner
  ON public.medicines (owner_id);

DROP TRIGGER IF EXISTS trg_medicines_updated_at ON public.medicines;
CREATE TRIGGER trg_medicines_updated_at
  BEFORE UPDATE ON public.medicines
  FOR EACH ROW EXECUTE FUNCTION public.yaadse_set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. Call Times (IST HH:MM slots)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.call_times (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  elder_id UUID NOT NULL REFERENCES public.elders (id) ON DELETE CASCADE,
  medicine_id UUID NOT NULL REFERENCES public.medicines (id) ON DELETE CASCADE,
  time_hhmm TEXT NOT NULL CHECK (time_hhmm ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Critical index for 1,000+ user scheduler ticks: fetches only slots due right now.
CREATE INDEX IF NOT EXISTS idx_call_times_due_lookup
  ON public.call_times (time_hhmm, created_at ASC)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_call_times_medicine_active
  ON public.call_times (medicine_id, time_hhmm ASC)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_call_times_elder_active
  ON public.call_times (elder_id)
  WHERE is_active = TRUE;

-- -----------------------------------------------------------------------------
-- 4. Calls & Outcomes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  elder_id TEXT NOT NULL,
  elder_uuid UUID NULL REFERENCES public.elders (id) ON DELETE SET NULL,
  medicine_id UUID NULL REFERENCES public.medicines (id) ON DELETE SET NULL,
  call_time_id UUID NULL REFERENCES public.call_times (id) ON DELETE SET NULL,
  medicine_name TEXT NULL CHECK (medicine_name IS NULL OR char_length(medicine_name) <= 120),
  medicine_note TEXT NULL CHECK (medicine_note IS NULL OR char_length(medicine_note) <= 200),
  transcript TEXT NOT NULL DEFAULT '',
  language TEXT NOT NULL DEFAULT 'hi-IN' CHECK (char_length(language) BETWEEN 1 AND 40),
  called_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  dose_date TEXT NULL CHECK (dose_date IS NULL OR dose_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  scheduled_time_hhmm TEXT NULL CHECK (
    scheduled_time_hhmm IS NULL OR scheduled_time_hhmm ~ '^(?:[01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  duration_seconds INTEGER NULL CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  attempts SMALLINT NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  attempt_number SMALLINT NOT NULL DEFAULT 1 CHECK (attempt_number IN (1, 2)),
  is_retry BOOLEAN NOT NULL DEFAULT FALSE,
  retry_of_call_id UUID NULL REFERENCES public.calls (id) ON DELETE SET NULL,
  retry_scheduled_at TIMESTAMPTZ NULL,
  call_status TEXT NOT NULL DEFAULT 'queued',
  connectivity_status TEXT NULL,
  provider_attempt_id TEXT NULL,
  provider_interaction_id TEXT NULL,
  webhook_event_key TEXT NULL,
  medicine_taken TEXT NOT NULL DEFAULT 'unclear' CHECK (medicine_taken IN ('yes', 'no', 'unclear')),
  summary TEXT NULL,
  mood TEXT NULL,
  food TEXT NULL,
  problem TEXT NULL,
  urgent BOOLEAN NOT NULL DEFAULT FALSE,
  urgent_keyword_hit TEXT NULL,
  triage_level TEXT NULL CHECK (triage_level IS NULL OR triage_level IN ('normal', 'follow-up', 'urgent')),
  triage_confidence DOUBLE PRECISION NULL,
  triage_probabilities JSONB NULL,
  triage_source TEXT NULL CHECK (triage_source IS NULL OR triage_source IN ('prism', 'keyword_backup', 'hybrid', 'none')),
  stop_requested BOOLEAN NOT NULL DEFAULT FALSE,
  review_status TEXT NOT NULL DEFAULT 'ready' CHECK (review_status IN ('ready', 'needs_review')),
  outputs_source TEXT NOT NULL DEFAULT 'none',
  raw_model_error TEXT NULL,
  last_problem_sent TEXT NULL,
  push_sent_at TIMESTAMPTZ NULL,
  raw_webhook_payload JSONB NULL,
  is_test_data BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- Atomic double-call protection across multiple server instances
CREATE UNIQUE INDEX IF NOT EXISTS uq_calls_dose_slot
  ON public.calls (call_time_id, dose_date, attempt_number)
  WHERE call_time_id IS NOT NULL AND dose_date IS NOT NULL;

-- Atomic webhook replay protection
CREATE UNIQUE INDEX IF NOT EXISTS uq_calls_webhook_event_key
  ON public.calls (webhook_event_key)
  WHERE webhook_event_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calls_owner_called_at
  ON public.calls (owner_id, called_at DESC);

CREATE INDEX IF NOT EXISTS idx_calls_queued_oldest
  ON public.calls (created_at ASC)
  WHERE call_status = 'queued';

CREATE INDEX IF NOT EXISTS idx_calls_active_dialing
  ON public.calls (called_at ASC)
  WHERE call_status IN ('dialing', 'connected');

CREATE INDEX IF NOT EXISTS idx_calls_due_retries
  ON public.calls (retry_scheduled_at ASC)
  WHERE call_status IN ('no_answer', 'busy')
    AND attempt_number = 1
    AND retry_scheduled_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calls_provider_attempt
  ON public.calls (provider_attempt_id)
  WHERE provider_attempt_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_calls_provider_interaction
  ON public.calls (provider_interaction_id)
  WHERE provider_interaction_id IS NOT NULL;

DROP TRIGGER IF EXISTS trg_calls_updated_at ON public.calls;
CREATE TRIGGER trg_calls_updated_at
  BEFORE UPDATE ON public.calls
  FOR EACH ROW EXECUTE FUNCTION public.yaadse_set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Health Issues (Open / Resolved memory across calls)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.health_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  elder_id UUID NOT NULL REFERENCES public.elders (id) ON DELETE CASCADE,
  source_call_id UUID NULL REFERENCES public.calls (id) ON DELETE SET NULL,
  resolved_call_id UUID NULL REFERENCES public.calls (id) ON DELETE SET NULL,
  summary TEXT NOT NULL CHECK (char_length(summary) BETWEEN 1 AND 400),
  severity TEXT NOT NULL DEFAULT 'problem' CHECK (severity IN ('problem', 'urgent')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  reported_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  resolved_at TIMESTAMPTZ NULL,
  resolution_note TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_health_issues_elder_open
  ON public.health_issues (elder_id, reported_at DESC)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_health_issues_owner_reported
  ON public.health_issues (owner_id, reported_at DESC);

-- -----------------------------------------------------------------------------
-- 6. Family Members
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  elder_id UUID NOT NULL REFERENCES public.elders (id) ON DELETE CASCADE,
  full_name TEXT NOT NULL CHECK (char_length(full_name) BETWEEN 1 AND 100),
  relation TEXT NOT NULL CHECK (char_length(relation) BETWEEN 1 AND 60),
  phone_e164 TEXT NOT NULL CHECK (phone_e164 ~ '^\+91[6-9][0-9]{9}$'),
  problem_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  no_answer_alerts_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  notification_status TEXT NOT NULL DEFAULT 'pending' CHECK (notification_status IN ('enabled', 'pending', 'blocked')),
  preferred_summary_language TEXT NOT NULL DEFAULT 'English' CHECK (char_length(preferred_summary_language) BETWEEN 1 AND 40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_family_members_elder
  ON public.family_members (elder_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_family_members_owner
  ON public.family_members (owner_id);

DROP TRIGGER IF EXISTS trg_family_members_updated_at ON public.family_members;
CREATE TRIGGER trg_family_members_updated_at
  BEFORE UPDATE ON public.family_members
  FOR EACH ROW EXECUTE FUNCTION public.yaadse_set_updated_at();

-- -----------------------------------------------------------------------------
-- 7. Web Push Subscriptions
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id TEXT NOT NULL,
  elder_id UUID NULL REFERENCES public.elders (id) ON DELETE CASCADE,
  endpoint TEXT NOT NULL UNIQUE CHECK (char_length(endpoint) BETWEEN 1 AND 2048),
  p256dh TEXT NOT NULL CHECK (char_length(p256dh) BETWEEN 1 AND 256),
  auth TEXT NOT NULL CHECK (char_length(auth) BETWEEN 1 AND 128),
  user_agent TEXT NOT NULL DEFAULT '' CHECK (char_length(user_agent) <= 200),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active_elder
  ON public.push_subscriptions (elder_id)
  WHERE is_active = TRUE;

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_owner
  ON public.push_subscriptions (owner_id);

-- -----------------------------------------------------------------------------
-- 8. Call Semantic Vectors (No extra vector extension required)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.call_vectors (
  call_id UUID PRIMARY KEY REFERENCES public.calls (id) ON DELETE CASCADE,
  owner_id TEXT NOT NULL,
  elder_id TEXT NOT NULL,
  model TEXT NOT NULL,
  doc_hash TEXT NOT NULL,
  doc_vector DOUBLE PRECISION[] NOT NULL,
  problem_text TEXT NULL,
  problem_hash TEXT NULL,
  problem_vector DOUBLE PRECISION[] NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_call_vectors_owner_elder
  ON public.call_vectors (owner_id, elder_id);

-- -----------------------------------------------------------------------------
-- 9. Server-managed App Configuration (service_role only)
-- Stores non-secret voice workspace scope IDs & auto-generated Web Push keys.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.app_config (
  key TEXT PRIMARY KEY CHECK (char_length(key) BETWEEN 1 AND 100),
  value JSONB NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

DROP TRIGGER IF EXISTS trg_app_config_updated_at ON public.app_config;
CREATE TRIGGER trg_app_config_updated_at
  BEFORE UPDATE ON public.app_config
  FOR EACH ROW EXECUTE FUNCTION public.yaadse_set_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- Server uses SUPABASE_SERVICE_ROLE_KEY (bypasses RLS safely for cron/webhooks).
-- Direct browser/anon access is denied unless authenticated and matching owner_id.
-- -----------------------------------------------------------------------------
ALTER TABLE public.elders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_times ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_vectors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'elders',
    'medicines',
    'call_times',
    'calls',
    'health_issues',
    'family_members',
    'push_subscriptions',
    'call_vectors'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', tbl || '_owner_all', tbl);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING ((SELECT auth.uid()::text) = owner_id) WITH CHECK ((SELECT auth.uid()::text) = owner_id)',
      tbl || '_owner_all',
      tbl
    );
  END LOOP;
END;
$$;

-- app_config intentionally has NO anon/authenticated policies (service_role only).

-- -----------------------------------------------------------------------------
-- Free Every-Minute Scheduler via pg_cron + pg_net (Supabase Free Tier)
-- Includes daily log cleanup so cron.job_run_details never fills the 500 MB limit.
--
-- HOW TO ACTIVATE (1-time setup in Supabase SQL Editor):
--   1. Replace v_tick_url below with your live app URL + /api/cron/tick
--   2. Replace v_cron_secret below with the EXACT same CRON_SECRET from server Secrets
--   3. Run this script in Supabase SQL Editor (safe to re-run anytime).
-- -----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

DO $$
DECLARE
  v_tick_url CONSTANT TEXT := 'https://YOUR_APP_DOMAIN/api/cron/tick';
  v_cron_secret CONSTANT TEXT := 'YOUR_CRON_SECRET';
  v_http_cmd TEXT;
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'yaadse-due-calls-tick') THEN
    PERFORM cron.unschedule('yaadse-due-calls-tick');
  END IF;

  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'yaadse-cron-log-cleanup') THEN
    PERFORM cron.unschedule('yaadse-cron-log-cleanup');
  END IF;

  -- Keep only the last 24 hours of cron logs to stay well inside Free Tier storage (500 MB).
  PERFORM cron.schedule(
    'yaadse-cron-log-cleanup',
    '15 3 * * *',
    $cleanup$
      DELETE FROM cron.job_run_details
      WHERE end_time < timezone('utc', now()) - INTERVAL '24 hours';
    $cleanup$
  );

  -- Only activate the HTTP tick once real URL and CRON_SECRET are filled in.
  IF v_tick_url NOT LIKE '%YOUR_APP_DOMAIN%'
     AND v_cron_secret <> 'YOUR_CRON_SECRET'
     AND length(trim(v_cron_secret)) >= 16 THEN
    v_http_cmd := format(
      $cmd$
        SELECT net.http_post(
          url := %L,
          headers := jsonb_build_object(
            'Authorization', %L,
            'Content-Type', 'application/json'
          ),
          body := '{}'::jsonb,
          timeout_milliseconds := 10000
        );
      $cmd$,
      v_tick_url,
      'Bearer ' || v_cron_secret
    );

    PERFORM cron.schedule('yaadse-due-calls-tick', '* * * * *', v_http_cmd);
    RAISE NOTICE 'YaadSe every-minute scheduler activated for %', v_tick_url;
  ELSE
    RAISE NOTICE 'Schema ready. Replace v_tick_url and v_cron_secret (16+ chars) at the bottom of Supabase.sql and re-run to activate every-minute calling.';
  END IF;
END;
$$;

