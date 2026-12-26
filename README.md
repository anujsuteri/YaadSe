<div align="center">

<img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />

<h1>YaadSe</h1>

<p><strong>Timely calls. Peace of mind.</strong></p>

<p>
  YaadSe calls elderly parents at medicine time in their language, checks how they're feeling,
  and tells their children when to call. Built with Sarvam AI — running locally with a single Node/Express server and JSON datastore.
</p>

</div>

---

## Overview

**Problem.** Adult children living away often miss the right moment to call their parents. App notifications rarely stick for older adults, and automated bots should never replace real family phone calls.

**Solution.** YaadSe reminds parents by medicine name on any mobile or landline in their language, checks how they feel, summarizes the call, and surfaces a clear **"Call Amma"** prompt with the exact reason so family knows when and why to pick up the phone.

---

## Features & Architecture

- **Modular Express server (`server/index.ts` + `server/routes/*`)**: Serves `/api/*` (`system.ts`, `webhooks.ts`, `workspace.ts`, `calls.ts`, `sarvam.ts`) and mounts the Vite React frontend on `http://localhost:3000`, paired with a unified frontend transport (`src/lib/apiClient.ts`).
- **Unified Sarvam gateway (`server/sarvam/config.ts` + `server/sarvam/client.ts`)**: Cleanly separates `SARVAM_API_KEY` (`api-subscription-key` for `api.sarvam.ai`: TTS, STT, 105B, Prism, Vision, Translate) from `SARVAM_SAMVAAD_API_KEY` (`X-API-Key` for `apps.sarvam.ai`: Samvaad calls, Analytics, Deployments, Webhooks — falls back to `SARVAM_API_KEY` only if unset), with strict UUID validation on `SARVAM_ORG_ID` / `SARVAM_WORKSPACE_ID` and live diagnostics via `POST /api/sarvam/verify`.
- **Local JSON datastore (`server/data/yaadse-db.json`)**: Gitignored, atomic temp-file writes (`server/store.ts`). No external database or login required for local use.
- **Every-minute IST scheduler (`server/cron.ts`)**: `node-cron` (`Asia/Kolkata`) drains queued calls, runs the single +15 min retry after `no_answer`/`busy`, and triggers due `call_times` with duplicate-slot protection.
- **Cloudflared webhook (`POST /api/webhooks/samvaad`)**: Verifies `WEBHOOK_SECRET_TOKEN` (via `?token=`, `X-Webhook-Token`, or `Authorization: Bearer`) and/or optional Sarvam HMAC-SHA256 (`Sarvam-Signature` + `Sarvam-Timestamp`) on the raw request body.
- **Safety guard**: Outbound calls are locked to `ALLOWED_TEST_PHONE_NUMBER` until `ALLOW_ALL_PHONE_NUMBERS=true`, and require recorded consent and `calls_paused = false`.

## Sarvam AI Integrations (All Server-Side in `/server/sarvam/`)

| Product | Purpose | Endpoint & Model | Files |
| --- | --- | --- | --- |
| **Sarvam 105B** | Strict JSON call summaries, retry, `needs_review` fallback, Hindi/Hinglish/English urgent & `stop_requested` keyword backups | `POST /v2/chat/completions` (`sarvam-105b`) | `server/sarvam/sarvam105b.ts` |
| **Prism Decisions** | Calibrated call triage into `normal`, `follow-up`, or `urgent` with confidence & probabilities; always overridden by mandatory emergency keyword check | `POST /v2/systemone` (`sarvam-prism`) | `server/sarvam/prism.ts`, `server/sarvam/languages.ts`, `src/components/dashboard/TriageBadge.tsx` |
| **Bulbul TTS** | Reminder voice preview (`POST /api/sarvam/tts-preview`) generating `audio/wav` (11 languages active; `as-IN` requires Sarvam beta access) before saving or calling | `POST /text-to-speech` (`bulbul:v4-flash`, default persona `shubh_enhi_ads`) | `server/sarvam/tts.ts`, `src/components/dashboard/VoicePreviewButton.tsx` |
| **Saaras STT** | Spoken medicine name transcription (`POST /api/sarvam/stt-medicine`) with 5 MB upload cap & user confirm/edit gate before saving | `POST /speech-to-text` (`saaras:v4`, `mode: "transcribe"`) | `server/sarvam/stt.ts`, `src/components/dashboard/MedicineVoiceBox.tsx` |
| **Sarvam Vision** | Medicine pack photo name extraction + job polling; requires confirm/edit before saving | `POST /doc-ai/v1/job/extract` | `server/sarvam/vision.ts`, `src/components/dashboard/MedicineScanBox.tsx` |
| **Sarvam Samvaad** | Instant outbound calls, Analytics transcripts & interactions, Deployment/Webhook workspace checks | `POST /api/outbounds/v1/orgs/:org_id/workspaces/:workspace_id/outbounds` (`X-API-Key`, nested `app_config.connection_config`) | `server/sarvam/samvaad.ts`, `server/dispatch.ts` |
| **Sarvam Translate** | Translate call summaries into the family member's chosen language | `POST /translate` (`sarvam-translate:v1`) | `server/sarvam/translate.ts`, `src/components/dashboard/SummaryTranslateBar.tsx` |

### Prism Decisions, Bulbul TTS & Saaras STT Details

- **Prism Decisions (`server/sarvam/prism.ts`)**: Runs after `summarizeTranscriptWithSarvam105B` on connected webhook calls (`server/webhookHandler.ts`) and manual summaries (`POST /api/calls/summarize`). Sends `state` (summary, `medicine_taken`, reported problem, and truncated transcript) to `POST https://api.sarvam.ai/v2/systemone` (`model: "sarvam-prism"`, `type: "choice"`) and extracts `top_option` (`normal` | `follow-up` | `urgent`), `confidence`, and `probabilities`. `combineTriageWithKeywordBackup` in `server/sarvam/languages.ts` guarantees any Hindi/Hinglish/English urgent keyword hit escalates triage to `urgent` (`triage_source: "hybrid"` or `"keyword_backup"`), rendered via `TriageBadge.tsx`.
- **Bulbul TTS (`server/sarvam/tts.ts`)**: Exposed via `POST /api/sarvam/tts-preview` and triggered in the Schedule UI by `VoicePreviewButton.tsx`. Accepts up to 500 characters and the 12 supported Samvaad languages (mapped to `en-IN`…`as-IN`, with `or-IN` normalized to `od-IN`), calls `POST https://api.sarvam.ai/text-to-speech` with `model: "bulbul:v4-flash"` (`enable_preprocessing: true`, optional persona override via `SARVAM_TTS_SPEAKER`, defaulting to `shubh_enhi_ads`), and returns base64 `audio/wav` for instant browser playback. *Note:* 11 languages work out of the box on `bulbul:v4-flash`; Assamese (`as-IN`) TTS requires beta access enabled on your Sarvam account.
- **Saaras STT (`server/sarvam/stt.ts`)**: Exposed via `POST /api/sarvam/stt-medicine` (5 MB `multer` memory upload) and triggered in the Add/Edit Medicine form by `MedicineVoiceBox.tsx` (records up to 15 seconds via `MediaRecorder` in `webm`/`m4a`/`ogg`). Validates MIME type/extension (`webm`, `ogg`, `opus`, `wav`, `mp3`, `m4a`, `mp4`, `aac`, `flac`), forwards `file`, `model: "saaras:v4"`, `mode: "transcribe"`, and optional `language_code` to `POST https://api.sarvam.ai/speech-to-text`, and requires family confirmation or edit in `SchedulePage.tsx` before saving.

## Supported Languages (12 — 11 Indian Languages + English)

| Language | BCP-47 Code | Bulbul v4 Flash TTS | Saaras STT | Translate | Samvaad |
| --- | --- | :---: | :---: | :---: | :---: |
| English | `en-IN` | Yes | Yes | Yes | Yes |
| Hindi | `hi-IN` | Yes | Yes | Yes | Yes |
| Bengali | `bn-IN` | Yes | Yes | Yes | Yes |
| Tamil | `ta-IN` | Yes | Yes | Yes | Yes |
| Telugu | `te-IN` | Yes | Yes | Yes | Yes |
| Marathi | `mr-IN` | Yes | Yes | Yes | Yes |
| Gujarati | `gu-IN` | Yes | Yes | Yes | Yes |
| Kannada | `kn-IN` | Yes | Yes | Yes | Yes |
| Malayalam | `ml-IN` | Yes | Yes | Yes | Yes |
| Punjabi | `pa-IN` | Yes | Yes | Yes | Yes |
| Odia | `od-IN` (`or-IN` accepted) | Yes | Yes | Yes | Yes |
| Assamese | `as-IN` | Beta access required | Yes | Yes | Yes |

---

### Latest Sarvam Samvaad (Voice Agents) Endpoints Used

All Samvaad requests target **`https://apps.sarvam.ai`** and authenticate with **`X-API-Key`** (Bearer tokens and `api-subscription-key` are not used here):

- **Instant Outbound Call:** `POST /api/outbounds/v1/orgs/{org_id}/workspaces/{workspace_id}/outbounds` — sends `app_config.connection_config` (`connection_id`, `agent_phone_number`), `user_config.user_phone_number`, and `webhook_config` (mutually exclusive `webhook_id` or `url`, plus `metadata`); returns `{ attempt_id }`.
- **Fetch Call Transcript:** `GET /api/analytics/v1/{org_id}/{workspace_id}/{app_id}/transcripts/{interaction_id}` — returns `{ messages: [...] }`.
- **List Interactions:** `GET /api/analytics/v1/{org_id}/{workspace_id}/{app_id}/interactions?include_transcript=true`.
- **Verify Deployments:** `GET /api/app-authoring/v1/orgs/{org_id}/workspaces/{workspace_id}/deployments`.
- **Verify Webhook Configs:** `GET /api/scheduling/v1/orgs/{org_id}/workspaces/{workspace_id}/webhooks`.
- **Signed Webhook Verification:** Validates `Sarvam-Signature` (`sha256=<hex>`) and `Sarvam-Timestamp` (<= 5 min drift) via HMAC-SHA256 over `{timestamp}.{raw_body}` using your full `whsec_...` secret.

### Required APIs, Keys & Where to Get Them

| Secret / Env Variable | Required? | Where to Get It |
| --- | :---: | --- |
| `SARVAM_API_KEY` | Yes (Core AI) | **Sarvam API Dashboard** → **API Keys** (header: `api-subscription-key`). Used for **Bulbul v4 Flash TTS**, **Saaras v4 STT**, **Sarvam 105B**, **Prism Decisions**, **Vision**, and **Translate** on `api.sarvam.ai`. |
| `SARVAM_SAMVAAD_API_KEY` | Yes (Samvaad) | **Samvaad Dashboard** → select your workspace → **Settings → API Keys** → create key (header: `X-API-Key`). Dedicated to `apps.sarvam.ai` (outbound calls, transcripts, deployments, webhooks). Falls back to `SARVAM_API_KEY` only if unset. |
| `SARVAM_ORG_ID` | Yes (calls) | **UUID** copied from your Samvaad browser URL (`/orgs/<uuid>/workspaces/<uuid>`) or **Settings → Organisation**. |
| `SARVAM_WORKSPACE_ID` | Yes (calls) | **UUID** copied from your Samvaad browser URL (`/workspaces/<uuid>`) or **Settings → Organisation → Workspaces**. |
| `SARVAM_AGENT_APP_ID` | Yes (calls) | Open your published **YaadSe** agent in **Voice Agents (Samvaad)** → copy its `app_id`. |
| `SARVAM_AGENT_APP_VERSION` | Yes (calls) | The published version number shown on your agent (e.g. `6`). |
| `SARVAM_CONNECTION_ID` | Yes (calls) | **Telephony / Connections** in Samvaad (e.g. Exotel/Plivo connection ID like `Exotel-Sarv-...`). |
| `SARVAM_AGENT_PHONE_NUMBER` | Yes (calls) | Your provisioned caller ID phone number in E.164 format (`+91...`) linked to that connection. |
| `SARVAM_WEBHOOK_ID` | Recommended | Created in Samvaad **Webhooks** (or `POST /api/scheduling/v1/.../webhooks`). Enables automatic HMAC-SHA256 signed callbacks. |
| `SARVAM_WEBHOOK_SECRET` | If using `webhook_id` | Returned **once** (`whsec_...`) when creating a webhook config — copy it immediately into Secrets. |
| `SARVAM_WEBHOOK_URL` | Alternative | Your `https://...trycloudflare.com/api/webhooks/samvaad` URL (only when `SARVAM_WEBHOOK_ID` is empty). |
| `WEBHOOK_SECRET_TOKEN` | Recommended | Any random string you generate (`openssl rand -hex 24`) appended as `?token=...` on raw webhook URLs. |
| `ALLOWED_TEST_PHONE_NUMBER` | Yes (safety) | Your own Indian phone number in E.164 format (`+91...`). |

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `server/.env` (gitignored) or configure AI Studio Secrets:**
   ```bash
   cp server/.env.example server/.env
   ```
   Fill in your credentials from the table above (never prefix server keys with `VITE_`).
3. **Start frontend + backend + cron together:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000/dashboard`, or visit `http://localhost:3000/dashboard/schedule` and click **Test Sarvam & Samvaad** to verify `api.sarvam.ai`, deployments, and webhooks live.
4. **Expose webhook via `cloudflared` (separate terminal):**
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
   Copy the generated `https://...trycloudflare.com` URL and either register it in Samvaad Webhooks (preferred, gives you `SARVAM_WEBHOOK_ID` + `whsec_...` `SARVAM_WEBHOOK_SECRET`) or set `SARVAM_WEBHOOK_URL=https://<your-tunnel-url>/api/webhooks/samvaad`.
5. **Place one test call:**
   Go to `/dashboard/schedule`, save your elder profile (with your allowed test phone number and consent checked), add a medicine, then go to `/dashboard` and click **Place test call**.

## Scripts & Tests

```bash
npm run dev                         # Express + Vite + node-cron on http://localhost:3000
npm run lint                        # TypeScript check (tsc --noEmit)
npm run build                       # Build frontend (dist/) + server bundle (dist/server.mjs)
npm start                           # Run production server from dist/
npx tsx tests/callSummary.test.ts
npx tsx tests/endToEndLogic.test.ts
```

## Privacy & Safety

- **Consent first:** Calls are blocked unless recorded consent exists; `stop_requested` pauses future calls automatically.
- **Test-number lock:** Only `ALLOWED_TEST_PHONE_NUMBER` can be dialed until `ALLOW_ALL_PHONE_NUMBERS=true`.
- **No diagnosis or dosage advice:** Vision scan and STT only populate the medicine name after user confirmation.
- **Not an emergency service:** In a medical emergency, call **112** (India).
