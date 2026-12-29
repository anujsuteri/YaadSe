<div align="center">

<img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />

<h1>YaadSe</h1>

<p><strong>Timely calls. Peace of mind.</strong></p>

<p>
  Automated phone reminders for elderly parents in their own language — confirming medicines, checking how they feel, and telling families when to call back.
</p>

<p>
  <strong>Live app:</strong> <a href="https://yaadse.vercel.app/">https://yaadse.vercel.app/</a>
</p>

<p>
  <a href="#the-problem--our-solution">Problem &amp; Solution</a> •
  <a href="#features">Features</a> •
  <a href="#sarvam-ai-usage">Sarvam AI Usage</a> •
  <a href="#tech-stack--architecture">Architecture</a> •
  <a href="#run-locally">Run Locally</a> •
  <a href="#team">Team</a>
</p>

</div>

---

## The Problem &amp; Our Solution

**The problem:** Adult children living away from aging parents often worry about missed medicines, yet phone notifications and apps are hard for many older adults to use consistently. Parents do better with a familiar phone call in their own language.

**Our solution:** **YaadSe** calls a parent's mobile or landline at scheduled medicine times (`Asia/Kolkata`) in their preferred language (12 supported languages). During the call it checks if the dose was taken, asks how they feel, and stores a simple summary in the family dashboard. When something looks concerning or unanswered, YaadSe highlights it and sends a browser Web Push alert so the family knows to call right away.

> **Important safety note:** YaadSe is a reminder and check-in helper — it does **not** diagnose medical conditions, prescribe medicines, or replace emergency services. In a medical emergency in India, call **112**.

---

## Features

### Working today (implemented in code)

- **Accounts &amp; multi-parent workspace** — Email/password signup, login, magic link, email verification resend, password reset, profile updates, password change, and account deletion via Supabase Auth (`server/routes/auth.ts`). Each user manages their own parent profiles, medicines, call times, family contacts, and call history (`server/routes/workspace.ts`, RLS policies in `Supabase.sql`).
- **Medicine schedule &amp; call safety gates** — Add, edit, and remove parents, medicines, meal notes, and `HH:MM` IST call slots (`src/pages/SchedulePage.tsx`, `server/dispatch.ts`). Outbound calls require recorded elder consent, respect pause status (including voice *"stop calling"* requests), enforce an `ALLOWED_TEST_PHONE_NUMBER` safety lock until `ALLOW_ALL_PHONE_NUMBERS=true`, cap concurrency (`SARVAM_MAX_CONCURRENT_CALLS`), and deduplicate slots atomically in PostgreSQL.
- **Voice &amp; photo medicine entry** — Add medicine names by speaking (`POST /api/sarvam/stt-medicine` via `saaras:v4`) or scanning a JPG/PNG medicine label up to 5 MB (`POST /api/sarvam/scan-medicine` via Sarvam Vision Document AI).
- **Real outbound phone calls &amp; retries** — Places outbound calls through Sarvam Samvaad (`server/sarvam/samvaad.ts`), retries unanswered/busy calls once after 15 minutes (`server/webhookHandler.ts`, `server/dispatch.ts`), verifies incoming webhooks by token and/or raw-body HMAC-SHA256 (`server/webhookVerify.ts`), and reconciles stuck in-flight calls via Samvaad Analytics polling (`server/reconcile.ts`).
- **Call summarization &amp; triage** — Extracts structured outcomes (`medicine_taken`, `summary`, `mood`, `food`, `problem`, `urgent`, `stop_requested`, `problem_resolved`) using `sarvam-105b` (`server/sarvam/sarvam105b.ts`), then runs `sarvam-prism` triage (`normal`, `follow-up`, `urgent`) backed by English/Hindi/Hinglish urgent and stop-request keyword checks (`server/sarvam/prism.ts`, `server/sarvam/languages.ts`).
- **Open health-issue memory** — Logs reported problems in `health_issues`, injects the latest open issue into subsequent outbound calls, and marks issues resolved when the elder confirms feeling better or a family member resolves them.
- **Cross-lingual history search &amp; recurring problem notices** — Stores 768-dimension L2-normalized vectors in `call_vectors` (SHA-256 deduplicated, no `pgvector` extension required) using `embeddinggemma-2` to power Hindi/English semantic search (`POST /api/calls/search`, threshold `0.72`) and factual *"came up N times"* problem notices (`GET /api/calls/recurrence`, threshold `0.87`) inside `src/pages/HistoryPage.tsx`.
- **Summary translation &amp; voice previews** — Translates call summaries across 12 supported languages (`POST /api/sarvam/translate-summary` via `sarvam-translate:v1`) and plays voice previews across 9 `bulbul:v4-flash` speakers (`POST /api/sarvam/tts-preview`, default `kavya_hi_conversational`).
- **Family contacts &amp; Web Push alerts** — Manage family members and alert toggles (`src/pages/FamilyPage.tsx`) and send encrypted RFC 8291 (`aes128gcm`) ES256 VAPID Web Push alerts (`server/push.ts`) for urgent phrases, reported problems, final no-answer events, and test pushes. VAPID keys auto-generate and persist in `app_config` if omitted from env.
- **Installable PWA &amp; tactile haptics** — Custom service worker (`src/sw.ts`) with offline app-shell caching, push notification handlers, connectivity toast (`OfflineIndicator.tsx`), install prompt (`PWAInstallButton.tsx`), and optional `web-haptics` feedback (`src/lib/haptics.ts`).
- **Admin diagnostics (optional `ADMIN_EMAIL`)** — Verifies Sarvam/Samvaad connectivity (`POST /api/sarvam/verify`), manages `samvaad_scope` overrides (`PUT|DELETE /api/sarvam/scope`), inspects call diagnostics (`GET /api/calls/diagnostics`), and triggers manual reconciliation (`POST /api/calls/reconcile`).
- **Scheduled calling runner** — Standalone Node server runs `node-cron` (`* * * * * Asia/Kolkata` + 20s sweep) in `server/cron.ts`. On Vercel serverless (`server/vercel.ts`), `DISABLE_CRON=true` is set automatically and `POST /api/cron/tick` (protected by `CRON_SECRET`) is called by an external scheduler such as the `pg_cron` + `pg_net` snippet in `Supabase.sql`.

### Simulated / preview / fallback

- **Interactive browser Live Demo modal** (`src/components/LiveDemoModal.tsx`, `server/sarvam/demoCall.ts`, `POST /api/sarvam/demo-turn`, `POST /api/sarvam/demo-stt`) — This is an **in-browser simulated phone call**; it does **not** dial a real phone number. Greetings are deterministic for fast startup, replies use `sarvam-105b`, voice audio uses `bulbul:v4-flash`, and mic recording fallback uses `saaras:v4`. If `SARVAM_API_KEY` is missing or fails, it falls back to deterministic scripted replies and browser `speechSynthesis`.
- **Walkthrough video page (`/demo`)** — `src/pages/DemoPage.tsx` plays a pre-recorded 59-second video (`public/assets/yaadse-demo.mp4`).
- **Landing-page preview data** — Static sample records in `src/data/dashboard.ts` and `src/data/family.ts` exist for UI previews only.

### Planned / not yet implemented

- **SMS &amp; WhatsApp family alerts** — Not implemented. Saving a family member's phone number does **not** send SMS or WhatsApp messages; real alerts are currently **Web Push only**.
- **Per-call voice override on live PSTN calls** — Outbound Samvaad calls pass `preferred_voice` in metadata, but live call speech follows the speaker configured inside the deployed Sarvam Samvaad agent.
- **Distributed rate limiting** — Rate limiters in `server/app.ts` are in-memory per instance (best-effort on serverless deployments).
- **Payments / subscriptions** — Not implemented.
- **Final legal pages** — `src/pages/PrivacyPage.tsx` and `src/pages/TermsPage.tsx` are drafts with bracketed operator placeholders.

---

## Sarvam AI Usage

All Sarvam API requests run strictly on the server inside `server/sarvam/`. No Sarvam API key is ever exposed to the browser bundle.

| Product / Model | Endpoint | Purpose | Where Used in Code |
| :--- | :--- | :--- | :--- |
| **Sarvam Samvaad** | `https://apps.sarvam.ai` (`/api/outbounds/v1/...`, `/api/analytics/v1/...`, `/api/scheduling/v1/...`, `/api/app-authoring/v1/...`) | Places real outbound phone calls, fetches call transcripts &amp; interactions for reconciliation, lists webhooks, and checks agent voice config | `server/sarvam/samvaad.ts`, `server/sarvam/client.ts`, `server/dispatch.ts`, `server/reconcile.ts`, `server/webhookHandler.ts` |
| **Sarvam 105B** (`sarvam-105b`) | `POST https://api.sarvam.ai/v2/chat/completions` | Structured JSON call summarization (`yaadse_call_summary` schema) + compact 3-line conversational replies in the browser Live Demo modal | `server/sarvam/sarvam105b.ts`, `server/sarvam/demoCall.ts`, `server/webhookHandler.ts`, `server/routes/calls.ts` |
| **Sarvam Prism** (`sarvam-prism`) | `POST https://api.sarvam.ai/v2/systemone` | Classifies connected calls as `normal`, `follow-up`, or `urgent` with confidence/probabilities, combined with safety keyword rules | `server/sarvam/prism.ts`, `server/sarvam/languages.ts`, `server/webhookHandler.ts`, `server/routes/calls.ts` |
| **Saaras v4** (`saaras:v4`) | `POST https://api.sarvam.ai/speech-to-text` | Transcribes spoken medicine names and recorded mic audio in the browser Live Demo modal | `server/sarvam/stt.ts`, `server/routes/sarvam.ts` (`/stt-medicine`, `/demo-stt`) |
| **Bulbul v4 Flash** (`bulbul:v4-flash`) | `POST https://api.sarvam.ai/text-to-speech` | Generates `audio/wav` voice previews across 9 speakers (default `kavya_hi_conversational`) and Live Demo call audio | `server/sarvam/tts.ts`, `server/sarvam/demoCall.ts`, `server/routes/sarvam.ts` (`/tts-preview`, `/demo-turn`) |
| **Sarvam Translate** (`sarvam-translate:v1`) | `POST https://api.sarvam.ai/translate` | Translates call summaries across supported languages (with Unicode-script auto-detection) and verifies `SARVAM_API_KEY` | `server/sarvam/translate.ts`, `server/sarvam/client.ts`, `server/routes/sarvam.ts` (`/translate-summary`) |
| **Sarvam Vision (Document AI)** | `POST https://api.sarvam.ai/doc-ai/v1/job/extract` (+ `/status`, `/results`) | Async OCR extraction of printed `medicine_name` from uploaded JPG/PNG photos (max 5 MB) | `server/sarvam/vision.ts`, `server/routes/sarvam.ts` (`/scan-medicine`) |
| **EmbeddingGemma 2** (`embeddinggemma-2`) | `POST https://api.sarvam.ai/v2/embeddings` | Generates L2-normalized vectors for cross-lingual Hindi/English History search and recurring problem similarity | `server/sarvam/embeddings.ts`, `server/sarvam/vectorStore.ts`, `server/routes/calls.ts` (`/calls/search`, `/calls/recurrence`), `server/webhookHandler.ts` |

### Supported languages (12)

Configured in `server/sarvam/languages.ts`:

`en-IN` (English), `hi-IN` (Hindi), `bn-IN` (Bengali), `ta-IN` (Tamil), `te-IN` (Telugu), `mr-IN` (Marathi), `gu-IN` (Gujarati), `kn-IN` (Kannada), `ml-IN` (Malayalam), `pa-IN` (Punjabi), `od-IN` (Odia, aliases `or-in` / `oriya`), `as-IN` (Assamese).

---

## Tech Stack &amp; Architecture

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), React Router 7, Motion, Hugeicons, Recharts, `vite-plugin-pwa` (Workbox service worker), `web-haptics`.
- **Backend:** Express 4, TypeScript (`tsx` in dev, `esbuild` bundle for production and Vercel serverless via `server/vercel.ts`), `multer` (in-memory uploads), `node-cron` (standalone IST scheduler), built-in Node `crypto` (HMAC-SHA256 webhook verification + RFC 8291 ES256 VAPID Web Push).
- **Database &amp; Auth:** Supabase Auth + PostgreSQL (`Supabase.sql` tables: `elders`, `medicines`, `call_times`, `calls`, `health_issues`, `family_members`, `push_subscriptions`, `call_vectors`, `app_config`, plus Row Level Security policies).
- **Hosting:** Deployed on Vercel (`vercel.json` builds static `dist/` with SEO prerendering and routes `/api/*` to `api/index.mjs`).

```mermaid
flowchart TB
    Browser["React 19 PWA + Service Worker<br/>(Dashboard, Schedule, History, Live Demo Modal)"]
    Cron["Scheduler<br/>node-cron (Node) or Supabase pg_cron -> POST /api/cron/tick (Vercel)"]
    API["Express API Server<br/>server/app.ts (Node or Vercel Serverless)"]
    DB["Supabase Auth + PostgreSQL<br/>elders, medicines, call_times, calls,<br/>health_issues, family_members,<br/>push_subscriptions, call_vectors, app_config"]
    Samvaad["Sarvam Samvaad<br/>Outbound Calls + Analytics + Webhooks"]
    Core["Sarvam Core APIs<br/>sarvam-105b · sarvam-prism · saaras:v4<br/>bulbul:v4-flash · sarvam-translate:v1<br/>Document AI · embeddinggemma-2"]
    Push["Browser Push Service<br/>(RFC 8291 aes128gcm / VAPID)"]

    Browser -->|HTTPS + Bearer JWT| API
    Cron -->|Bearer CRON_SECRET| API
    API <--> DB
    API -->|Outbound call + Analytics poll| Samvaad
    Samvaad -->|POST /api/webhooks/samvaad<br/>Token / HMAC-SHA256| API
    API <--> Core
    API -->|Web Push alerts| Push
    Push --> Browser
```

---

## Run Locally

### Prerequisites

- **Node.js** 20+ and **npm**
- A **Supabase** project (URL, `anon` key, and `service_role` key)
- A **Sarvam AI** API key (`SARVAM_API_KEY`)
- For real outbound calls: a published **Sarvam Samvaad** agent, workspace IDs, telephony connection ID, caller number, and a public HTTPS tunnel (e.g., `cloudflared`) for webhooks

### 1. Install dependencies

```bash
npm install
```

### 2. Set up Supabase

1. Open your Supabase project's **SQL Editor**.
2. Paste and run [`Supabase.sql`](./Supabase.sql) (idempotent — safe to re-run).
3. *(Optional, for Vercel/serverless every-minute calling)* Replace `YOUR_APP_DOMAIN` and `YOUR_CRON_SECRET` at the bottom of `Supabase.sql` and re-run to activate the `pg_cron` + `pg_net` job.

### 3. Configure environment variables

```bash
cp .env.example server/.env
```

Fill in placeholder values inside `server/.env` (never commit `server/.env`, and never prefix secrets with `VITE_`). See [`.env.example`](./.env.example) for the complete list:

- **Core server:** `PORT`, `DISABLE_CRON`, `CRON_SECRET`, `APP_URL`, `PUBLIC_APP_URL`
- **Database &amp; auth:** `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `ADMIN_EMAIL`
- **Sarvam AI core:** `SARVAM_API_KEY`, `SARVAM_TTS_MODEL`, `SARVAM_TTS_SPEAKER`, `SARVAM_EMBEDDINGS_MODEL`
- **Sarvam Samvaad calling:** `SARVAM_SAMVAAD_API_KEY`, `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_AGENT_APP_ID`, `SARVAM_AGENT_APP_VERSION`, `SARVAM_CONNECTION_ID`, `SARVAM_AGENT_PHONE_NUMBER`, `SARVAM_WEBHOOK_ID`, `SARVAM_WEBHOOK_URL`, `SARVAM_VARS_TARGET`, `SARVAM_MAX_CONCURRENT_CALLS`
- **Webhook &amp; call safety:** `WEBHOOK_SECRET_TOKEN`, `SARVAM_WEBHOOK_SECRET`, `ALLOWED_TEST_PHONE_NUMBER`, `ALLOW_ALL_PHONE_NUMBERS`
- **Web Push (optional):** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`

### 4. Commands

```bash
npm run dev       # Start Express API + Vite frontend + IST node-cron on http://localhost:3000
npm run lint      # TypeScript type-check (tsc --noEmit)
npm run build     # Build client (dist/), prerender SEO pages, bundle server & Vercel handler
npm start         # Serve production build from dist/
```

Run tests directly with `tsx`:

```bash
npx tsx tests/callSummary.test.ts
npx tsx tests/endToEndLogic.test.ts
npx tsx tests/scaleAndSecurity.test.ts
```

For local webhook testing against a live Samvaad call:

```bash
cloudflared tunnel --url http://localhost:3000
```

Set the resulting `https://...trycloudflare.com/api/webhooks/samvaad` URL in your Samvaad webhook settings (or `SARVAM_WEBHOOK_URL`), along with `WEBHOOK_SECRET_TOKEN` and/or `SARVAM_WEBHOOK_SECRET`.

---

## Hackathon Track

- **Track:** `[Hackathon Track Name]`

---

## Team

| Name | Role | Email |
| :--- | :--- | :--- |
| `[Team Member 1]` | `[Role]` | `[member1@example.com]` |
| `[Team Member 2]` | `[Role]` | `[member2@example.com]` |
| `[Team Member 3]` | `[Role]` | `[member3@example.com]` |

---

## License

`[Add License Here — e.g. MIT]`
