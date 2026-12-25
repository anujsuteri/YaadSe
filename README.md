<div align="center">

<img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />

<h1>YaadSe</h1>

<p><strong>Timely calls. Peace of mind.</strong></p>

<p>
  YaadSe calls elderly parents at medicine time in their language, checks how they're feeling,
  and tells their children when to call. Built with Sarvam AI.
</p>

<p>
  <a href="https://yaadse.vercel.app"><img src="https://img.shields.io/badge/Live-yaadse.vercel.app-111111?style=flat-square&labelColor=EEEBE3" alt="Live site" /></a>
  <img src="https://img.shields.io/badge/Track-TBD-83BEF8?style=flat-square&labelColor=111111" alt="Track: TBD" />
  <img src="https://img.shields.io/badge/Sarvam_Hackathon-Dec_2026-FF7850?style=flat-square&labelColor=111111" alt="Sarvam Year-End Hackathon" />
  <img src="https://img.shields.io/badge/Stage-Full--Stack_Code_%2B_Live_Test_Pending-FFAA55?style=flat-square&labelColor=111111" alt="Stage: Full-Stack Code and Live Test Pending" />
</p>

<p>
  <a href="https://yaadse.vercel.app"><strong>Live Site</strong></a> ·
  <strong>Demo Video:</strong> <em>TODO</em> ·
  <a href="https://yaadse.vercel.app/features"><strong>Features</strong></a> ·
  <a href="https://yaadse.vercel.app/dashboard"><strong>Dashboard</strong></a> ·
  <a href="https://yaadse.vercel.app/how-it-works"><strong>How It Works</strong></a>
</p>

</div>

---

## Overview

**Problem.** Adult children living away often miss the right moment to call their parents. App notifications rarely stick for older adults, and automated bots should never replace real family phone calls.

**Solution.** YaadSe reminds parents by medicine name on any mobile or landline in their language, checks how they feel, summarizes the call, and surfaces a clear **"Call Amma"** prompt with the exact reason so family knows when and why to pick up the phone.

---

## Features

| Feature | Status | Details & Location |
| --- | --- | --- |
| Landing page & interactive call transcript demo | **Implemented (UI)** | Sample call playback flipping dose status to `Taken` (`src/App.tsx`, `src/components/CallDemoCard.tsx`, `src/data/content.ts`) |
| 10-language greeting preview | **Implemented (UI)** | English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Punjabi, Spanish (`src/components/LanguagesSection.tsx`) |
| Interactive EvilCharts weekly bar chart | **Implemented (UI)** | Stacked bars, clickable metrics & day selector, tooltips (`src/components/DashboardPreview.tsx`, `src/components/evilcharts/`) |
| Today dashboard (`/dashboard`) | **Implemented (UI + DB)** | Uses Supabase when configured/signed in (sample data fallback otherwise); `"Call Amma"` `tel:` card, Urgent / Needs review / Test data / Paused badges, test call trigger (`src/pages/DashboardPage.tsx`, `src/lib/yaadseDb.ts`) |
| Schedule builder (`/dashboard/schedule`) | **Implemented (UI + DB)** | Supabase CRUD for elder profile, recorded consent, pause/resume, `+91` validation, multi-time medicines (`src/pages/SchedulePage.tsx`, `src/lib/yaadseDb.ts`, `src/data/schedule.ts`) |
| Call history (`/dashboard/history`) | **Implemented (UI + DB)** | Grouped by IST date, `All` / `Missed` / `Problems` filters, transcript side panel / bottom sheet, Load more (`src/pages/HistoryPage.tsx`, `src/lib/callsApi.ts`) |
| Family & alert preferences (`/dashboard/family`) | **Implemented (UI + DB)** | Supabase CRUD for family contacts, per-member alert toggles, Web Push subscribe/unsubscribe & test alert button (`src/pages/FamilyPage.tsx`, `src/lib/webPushClient.ts`) |
| Email Auth & owner-scoped RLS | **Implemented (live test pending)** | Supabase email sign-in gate (`src/components/auth/AuthContext.tsx`, `src/components/auth/AuthGate.tsx`) + strict `owner_id = auth.uid()` RLS across all 7 tables (`supabase/migrations/20261226_yaadse_full_schema.sql`) |
| Medicine-pack scan (**Sarvam Vision**) | **Implemented (live test pending)** | Requires signed-in JWT; extracts only printed medicine name and requires confirm/edit before saving (`supabase/functions/scan-medicine/index.ts`, `src/lib/scanMedicine.ts`, `src/components/dashboard/MedicineScanBox.tsx`) |
| Call summaries (**Sarvam 105B**) & validation | **Tested locally (live test pending)** | Strict JSON schema, retry, `needs_review` fallback, Hindi/Hinglish/English urgent & `stop_requested` keyword backups (`supabase/functions/_shared/sarvam105b.ts`, `supabase/functions/summarize-call/index.ts`, `src/lib/callSummaryLogic.ts`, `tests/callSummary.test.ts` — 10/10 passing) |
| Outbound reminder calls (**Sarvam Samvaad**) | **Implemented (live test pending)** | Reuses existing published `"YaadSe"` agent and connected number; consent gate, pause gate, test-number guard, concurrency queue (`supabase/functions/start-call/index.ts`, `supabase/functions/_shared/samvaad.ts`, `supabase/functions/_shared/samvaadPayload.ts`, `supabase/functions/_shared/dispatch.ts`) |
| Webhook, Analytics transcript fetch & memory | **Implemented (live test pending)** | HMAC-SHA256 verification (`Sarvam-Signature` + `Sarvam-Timestamp`), duplicate-safe event keys, fallback fetch from Analytics API via `interaction_id`, `stop_requested` auto-pause, `health_issues` open/resolve memory (`supabase/functions/samvaad-webhook/index.ts`, `supabase/functions/_shared/webhookVerify.ts`) |
| Every-minute IST scheduler & single retry | **Implemented (live test pending)** | `pg_cron` + `pg_net` + Vault triggers `cron-dispatch` in IST (`Asia/Kolkata`); drains queued calls, retries unanswered/busy once after 15 min, prevents duplicate slots (`supabase/functions/cron-dispatch/index.ts`, `supabase/migrations/20261226_yaadse_full_schema.sql`) |
| Web Push alerts (VAPID `aes128gcm`) | **Implemented (live test pending)** | Native WebCrypto encryption + service worker (`public/sw.js`, `supabase/functions/_shared/push.ts`, `supabase/functions/send-push/index.ts`) |
| Public info & legal pages | **Implemented (UI)** | `/features`, `/how-it-works`, `/privacy`, `/terms` (`/tos` redirects to `/terms`) (`src/pages/`) |

---

## Sarvam Products Used

| Product | Purpose | Real File Paths |
| --- | --- | --- |
| **Sarvam 105B** | Summarizes transcripts via `POST https://api.sarvam.ai/v2/chat/completions` (`model: "sarvam-105b"`, `json_schema` strict output) into `{ medicine_taken, summary, mood, food, problem, urgent, stop_requested, problem_resolved }` with retry, `needs_review` fallback, and keyword backups | `supabase/functions/_shared/sarvam105b.ts`, `supabase/functions/summarize-call/index.ts`, `supabase/functions/samvaad-webhook/index.ts`, `src/lib/callSummaryLogic.ts`, `tests/callSummary.test.ts` |
| **Sarvam Vision** | Reads only the printed medicine name from a JPG/PNG pack photo via `POST https://api.sarvam.ai/doc-ai/v1/job/extract` (no dosage or medical advice); requires user confirm/edit before saving | `supabase/functions/scan-medicine/index.ts`, `src/lib/scanMedicine.ts`, `src/components/dashboard/MedicineScanBox.tsx`, `src/pages/SchedulePage.tsx` |
| **Sarvam Samvaad** | Places outbound calls via `POST .../outbounds/v1/.../outbounds` reusing existing published `"YaadSe"` agent; fetches missing transcripts via `GET .../analytics/v1/.../transcripts/:interaction_id` | `supabase/functions/_shared/samvaad.ts`, `supabase/functions/_shared/samvaadPayload.ts`, `supabase/functions/_shared/dispatch.ts`, `supabase/functions/start-call/index.ts`, `supabase/functions/samvaad-webhook/index.ts` |

*Brand attribution:* Official "Supported by sarvam" wordmark rendered on the landing page (`src/App.tsx`, `public/assets/sarvam-wordmark-dark.png`).

---

## Supported Languages

| Language | Native Name | BCP-47 Tag | UI Preview & Schedule | Medicine Scan (Vision) | Urgent / Stop Keyword Backup |
| --- | --- | --- | --- | --- | --- |
| English | English | `en-IN` | Yes | Yes | Yes |
| Hindi | हिन्दी | `hi-IN` | Yes | Yes | Yes *(Hindi + Hinglish)* |
| Bengali | বাংলা | `bn-IN` | Yes | Yes | Model only (`sarvam-105b`) |
| Tamil | தமிழ் | `ta-IN` | Yes | Yes | Model only (`sarvam-105b`) |
| Telugu | తెలుగు | `te-IN` | Yes | Yes | Model only (`sarvam-105b`) |
| Marathi | मराठी | `mr-IN` | Yes | Yes | Model only (`sarvam-105b`) |
| Gujarati | ગુજરાતી | `gu-IN` | Yes | Yes | Model only (`sarvam-105b`) |
| Kannada | ಕನ್ನಡ | `kn-IN` | Yes | Yes | Model only (`sarvam-105b`) |
| Punjabi | ਪੰਜਾਬੀ | `pa-IN` | Yes | Yes | Model only (`sarvam-105b`) |
| Spanish | Español | `es-ES` | Yes | Falls back to `en-IN` | Model only (`sarvam-105b`) |

*Sources:* `src/data/content.ts`, `supabase/functions/_shared/dispatch.ts`, `src/lib/scanMedicine.ts`, `supabase/functions/scan-medicine/index.ts`, and `supabase/functions/_shared/sarvam105b.ts`.

*Note on live calls:* YaadSe passes `preferred_language` to your already published Samvaad `"YaadSe"` agent. Actual spoken language support on live calls depends on the voice/language settings enabled in that agent.

---

## Architecture

```mermaid
flowchart LR
    F[Family Browser] -->|Auth + CRUD via RLS| DB[(Supabase Postgres)]
    F -->|JPG/PNG + JWT| VFN[Edge Fn: scan-medicine]
    VFN -->|POST /doc-ai/v1/job/extract| SV[Sarvam Vision]

    CRON[pg_cron IST every min] -->|x-cron-secret| CD[Edge Fn: cron-dispatch]
    F -->|Test call + JWT| SC[Edge Fn: start-call]
    CD --> DB
    SC --> DB
    CD -->|outbounds/v1| SA[Sarvam Samvaad - YaadSe Agent]
    SC -->|outbounds/v1| SA
    SA -->|Reminder call| P[Elderly Parent]
    SA -->|Signed HMAC webhook| WH[Edge Fn: samvaad-webhook]
    WH -.->|If transcript missing| AN[Sarvam Analytics API]
    WH -.->|If outputs missing| S105[Sarvam 105B v2]
    WH --> DB
    WH -->|Urgent / problem / final no_answer| PUSH[Web Push VAPID]
    PUSH --> F
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript 7, React Router 7 |
| Styling & Motion | Tailwind CSS v4, Cabinet Grotesk / Inter, Motion (`motion/react`) |
| Charts & Icons | Recharts 3 + EvilCharts (`src/components/evilcharts/`), Hugeicons |
| Backend & Database | Supabase Postgres (7 tables, strict RLS), Supabase Auth (email), Deno Edge Functions (6), `pg_cron` + `pg_net` + Vault |
| Notifications | Browser Web Push API (`public/sw.js`) + RFC 8291 `aes128gcm` / RFC 8292 VAPID ES256 via WebCrypto |
| AI / Voice | Sarvam 105B, Sarvam Vision, Sarvam Samvaad |

---

## Database Setup (Supabase)

One consolidated, idempotent SQL file creates everything:

- **`supabase/migrations/20261226_yaadse_full_schema.sql`**
  - **7 tables:** `elders`, `medicines`, `call_times`, `calls`, `health_issues`, `family`, `push_subscriptions`
  - **Storage buckets:** None required (medicine pack photos are forwarded directly to Sarvam Vision and not stored).
  - **Safety & uniqueness:** Consent & pause columns on `elders`, unique indexes for webhook deduplication (`provider_attempt_id`, `provider_interaction_id`, `webhook_event_key`) and cron dose slots (`call_time_id, dose_date, attempt_number`).
  - **Triggers & RLS:** `set_updated_at()` triggers + strict `owner_id = auth.uid()` RLS policies on all 7 tables.
  - **Optional cron block:** Safely skipped until `pg_cron`, `pg_net`, and Vault secrets (`yaadse_project_url`, `yaadse_cron_secret`) are enabled.

Apply via **Supabase Dashboard → SQL Editor → New query → Run** (make sure the final `$$;` line is included), or run `supabase db push` locally.

---

## Environment Variables (Names Only)

Never commit real values or prefix server secrets with `VITE_`. Full template lives in `.env.example`.

### Vercel / local `.env` (public browser values only)
- `APP_URL` *(optional reference base URL)*
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_VAPID_PUBLIC_KEY`

### Supabase Edge Function secrets (`Supabase Dashboard → Edge Functions → Secrets`)
- **Core / AI:** `SARVAM_API_KEY`, `ALLOWED_ORIGINS` *(include your deployed Vercel URL)*
  *(Note: `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are auto-provided by Supabase to Edge Functions.)*
- **Sarvam Samvaad (existing `"YaadSe"` agent):**
  `SARVAM_SAMVAAD_API_KEY`, `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_AGENT_APP_ID`, `SARVAM_AGENT_APP_VERSION`, `SARVAM_CONNECTION_ID`, `SARVAM_AGENT_PHONE_NUMBER`, `SARVAM_WEBHOOK_ID` *(recommended for HMAC signing)*, `SARVAM_WEBHOOK_SECRET`, `SARVAM_WEBHOOK_URL` *(unsigned fallback only)*, `SARVAM_VARS_TARGET` *(default: `metadata_only`; opt-in: `initial_agent_variables` | `app_config` | `user_config`)*, `SARVAM_MAX_CONCURRENT_CALLS`
- **Safety guard:** `ALLOWED_TEST_PHONE_NUMBER`, `ALLOW_ALL_PHONE_NUMBERS` *(keep unset/`false` until live calling is approved)*
- **Scheduler (Stage B):** `CRON_SECRET` *(must match Vault secret `yaadse_cron_secret`)*
- **Web Push (Stage C):** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

---

## Local Run & Deployment

### Local checks
```bash
npm install
cp .env.example .env
npm run dev                 # http://localhost:3000
npm run lint                # tsc --noEmit
npm run build               # Production build (dist/)
npx tsx tests/callSummary.test.ts
npx tsx tests/endToEndLogic.test.ts
```

### Deploy Supabase Edge Functions
```bash
npm install -g supabase
supabase login
supabase link --project-ref <YOUR_SUPABASE_PROJECT_REF>
supabase db push

supabase functions deploy start-call
supabase functions deploy summarize-call
supabase functions deploy scan-medicine
supabase functions deploy send-push
supabase functions deploy samvaad-webhook --no-verify-jwt
supabase functions deploy cron-dispatch --no-verify-jwt
```

### Sarvam Samvaad Webhook URL
Create a **Webhook Config** in Sarvam Samvaad pointing to:
```text
https://<YOUR_SUPABASE_PROJECT_REF>.supabase.co/functions/v1/samvaad-webhook
```
Save the returned `webhook_id` as `SARVAM_WEBHOOK_ID` and the one-time `signing_secret` as `SARVAM_WEBHOOK_SECRET` in Supabase Edge Function secrets.

### Deploy frontend (Vercel)
Push the repo to Vercel, add the 3 `VITE_*` environment variables above, and redeploy. Add your Vercel domain to `ALLOWED_ORIGINS` in Supabase secrets.

---

## Troubleshooting

- **SQL Editor `unterminated dollar-quoted string at or near "$$"`:** Ensure your pasted SQL ends with `$$;` on the last line after `end` (or remove the optional `do $$ ... $$;` cron block until `pg_cron` is ready).
- **Dashboard shows sample data:** Confirm `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set in Vercel / `.env`, rebuild/redeploy, and sign in via email auth.
- **`start-call` returns `403`:** Check that the elder has `consent_given = true` and `consent_recorded_at` set, `calls_paused = false`, and `phone_e164` matches `ALLOWED_TEST_PHONE_NUMBER` (unless `ALLOW_ALL_PHONE_NUMBERS=true`).
- **`start-call` returns `422` from Samvaad:** Keep `SARVAM_VARS_TARGET=metadata_only` first; only change to `initial_agent_variables` if your published `"YaadSe"` agent defines those exact input variables.
- **`samvaad-webhook` returns `401`:** Verify it was deployed with `--no-verify-jwt`, the call uses `SARVAM_WEBHOOK_ID` (signed deliveries), and `SARVAM_WEBHOOK_SECRET` matches the Webhook Config's `signing_secret`.
- **Empty summary / `needs_review`:** Check `samvaad-webhook` logs for Analytics transcript fetch status (requires `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_AGENT_APP_ID`, and API key) and `SARVAM_API_KEY` for Sarvam 105B.
- **CORS blocked on Edge Functions:** Add your exact frontend origin (no trailing slash) to `ALLOWED_ORIGINS` in Supabase secrets.

---

## Screenshots

> `TODO:` Add real screenshots under `docs/screenshots/` and replace the placeholders below.

| Landing Page & Call Demo | Today Dashboard (`/dashboard`) |
| --- | --- |
| `TODO: docs/screenshots/landing.png` | `TODO: docs/screenshots/dashboard.png` |

| Schedule & Medicine Scan (`/dashboard/schedule`) | History & Family (`/dashboard/history`, `/dashboard/family`) |
| --- | --- |
| `TODO: docs/screenshots/schedule.png` | `TODO: docs/screenshots/history-family.png` |

---

## Privacy & Safety

- **Consent first:** Calls are blocked unless recorded consent exists (`consent_given = true` and `consent_recorded_at` set); `stop_requested` pauses future calls automatically.
- **Test-number lock:** Calls stay locked to `ALLOWED_TEST_PHONE_NUMBER` until `ALLOW_ALL_PHONE_NUMBERS=true`.
- **No diagnosis or dosage advice:** Medicine scan extracts only the printed name; call summaries only reflect what the elder said.
- **Not an emergency service:** In an emergency, call **112** (India). Legal pages: [`/privacy`](https://yaadse.vercel.app/privacy) · [`/terms`](https://yaadse.vercel.app/terms).

---

## Team

**Anuj Suteri** — [GitHub](https://github.com/anujsuteri) · [X](https://x.com/anujsuteri)
