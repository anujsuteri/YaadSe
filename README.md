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
- **Unified Sarvam gateway (`server/sarvam/config.ts` + `server/sarvam/client.ts`)**: Single `SARVAM_API_KEY` across all 7 Sarvam APIs (`api-subscription-key` for `api.sarvam.ai`, `X-API-Key` for `apps.sarvam.ai`), strict UUID validation on `SARVAM_ORG_ID` / `SARVAM_WORKSPACE_ID`, and live diagnostics via `POST /api/sarvam/verify`.
- **Local JSON datastore (`server/data/yaadse-db.json`)**: Gitignored, atomic temp-file writes (`server/store.ts`). No external database or login required for local use.
- **Every-minute IST scheduler (`server/cron.ts`)**: `node-cron` (`Asia/Kolkata`) drains queued calls, runs the single +15 min retry after `no_answer`/`busy`, and triggers due `call_times` with duplicate-slot protection.
- **Cloudflared webhook (`POST /api/webhooks/samvaad`)**: Verifies `WEBHOOK_SECRET_TOKEN` (via `?token=`, `X-Webhook-Token`, or `Authorization: Bearer`) and/or optional Sarvam HMAC-SHA256 (`Sarvam-Signature` + `Sarvam-Timestamp`) on the raw request body.
- **Safety guard**: Outbound calls are locked to `ALLOWED_TEST_PHONE_NUMBER` until `ALLOW_ALL_PHONE_NUMBERS=true`, and require recorded consent and `calls_paused = false`.

## Sarvam AI Integrations (All Server-Side in `/server/sarvam/`)

| Product | Purpose | Endpoint & Model | Files |
| --- | --- | --- | --- |
| **Sarvam 105B** | Strict JSON call summaries, retry, `needs_review` fallback, Hindi/Hinglish/English urgent & `stop_requested` keyword backups | `POST /v2/chat/completions` (`sarvam-105b`) | `server/sarvam/sarvam105b.ts` |
| **Prism Decisions** | Calibrated call triage into `normal`, `follow-up`, or `urgent` with confidence & probabilities; always overridden by mandatory emergency keyword check | `POST /v2/systemone` (`sarvam-prism`) | `server/sarvam/prism.ts`, `server/sarvam/languages.ts`, `src/components/dashboard/TriageBadge.tsx` |
| **Bulbul TTS** | Reminder voice preview (`POST /api/sarvam/tts-preview`) generating `audio/wav` in all 9 Indian languages before saving or calling | `POST /text-to-speech` (`bulbul:v3`, default speaker `shubh`) | `server/sarvam/tts.ts`, `src/components/dashboard/VoicePreviewButton.tsx` |
| **Saaras STT** | Spoken medicine name transcription (`POST /api/sarvam/stt-medicine`) with 5 MB upload cap & user confirm/edit gate before saving | `POST /speech-to-text` (`saaras:v4`, `mode: "transcribe"`) | `server/sarvam/stt.ts`, `src/components/dashboard/MedicineVoiceBox.tsx` |
| **Sarvam Vision** | Medicine pack photo name extraction + job polling; requires confirm/edit before saving | `POST /doc-ai/v1/job/extract` | `server/sarvam/vision.ts`, `src/components/dashboard/MedicineScanBox.tsx` |
| **Sarvam Samvaad** | Outbound calls reusing your published `"YaadSe"` agent + Analytics transcript fallback & live workspace check | `POST /api/outbounds/v1/orgs/:org_id/workspaces/:workspace_id/outbounds` | `server/sarvam/samvaad.ts`, `server/sarvam/samvaadPayload.ts`, `server/dispatch.ts` |
| **Sarvam Translate** | Translate call summaries into the family member's chosen language | `POST /translate` (`sarvam-translate:v1`) | `server/sarvam/translate.ts`, `src/components/dashboard/SummaryTranslateBar.tsx` |

### Prism Decisions, Bulbul TTS & Saaras STT Details

- **Prism Decisions (`server/sarvam/prism.ts`)**: Runs after `summarizeTranscriptWithSarvam105B` on connected webhook calls (`server/webhookHandler.ts`) and manual summaries (`POST /api/calls/summarize`). Sends `state` (summary, `medicine_taken`, reported problem, and truncated transcript) to `POST https://api.sarvam.ai/v2/systemone` (`model: "sarvam-prism"`, `type: "choice"`) and extracts `top_option` (`normal` | `follow-up` | `urgent`), `confidence`, and `probabilities`. `combineTriageWithKeywordBackup` in `server/sarvam/languages.ts` guarantees any Hindi/Hinglish/English urgent keyword hit escalates triage to `urgent` (`triage_source: "hybrid"` or `"keyword_backup"`), rendered via `TriageBadge.tsx`.
- **Bulbul TTS (`server/sarvam/tts.ts`)**: Exposed via `POST /api/sarvam/tts-preview` and triggered in the Schedule UI by `VoicePreviewButton.tsx`. Accepts up to 500 characters and one of the 9 supported languages (mapped to `en-IN`…`pa-IN`), calls `POST https://api.sarvam.ai/text-to-speech` with `SARVAM_TTS_MODEL` (defaults to `bulbul:v3`) and `SARVAM_TTS_SPEAKER` (defaults to `shubh`), and returns base64 `audio/wav` for instant browser playback.
- **Saaras STT (`server/sarvam/stt.ts`)**: Exposed via `POST /api/sarvam/stt-medicine` (5 MB `multer` memory upload) and triggered in the Add/Edit Medicine form by `MedicineVoiceBox.tsx` (records up to 15 seconds via `MediaRecorder` in `webm`/`m4a`/`ogg`). Validates MIME type/extension (`webm`, `ogg`, `opus`, `wav`, `mp3`, `m4a`, `mp4`, `aac`, `flac`), forwards `file`, `model: "saaras:v4"`, `mode: "transcribe"`, and optional `language_code` to `POST https://api.sarvam.ai/speech-to-text`, and requires family confirmation or edit in `SchedulePage.tsx` before saving.

## Supported Languages (9)

English (`en-IN`), Hindi (`hi-IN`), Bengali (`bn-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Marathi (`mr-IN`), Gujarati (`gu-IN`), Kannada (`kn-IN`), Punjabi (`pa-IN`).

---

## Local Setup

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Create `server/.env` (gitignored) or configure AI Studio Secrets:**
   ```bash
   cp server/.env.example server/.env
   ```
   Fill in your single `SARVAM_API_KEY`, Samvaad IDs (`SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_AGENT_APP_ID`, `SARVAM_CONNECTION_ID`, `SARVAM_AGENT_PHONE_NUMBER`), optional overrides (`SARVAM_TTS_MODEL=bulbul:v3`, `SARVAM_TTS_SPEAKER=shubh`), a random `WEBHOOK_SECRET_TOKEN`, and your `ALLOWED_TEST_PHONE_NUMBER` (`+91...`). Never prefix server keys with `VITE_`.
3. **Start frontend + backend + cron together:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000/dashboard`, or visit `http://localhost:3000/dashboard/schedule` and click **Test Sarvam & Samvaad** to verify both `api.sarvam.ai` and your Samvaad workspace scope live.
4. **Expose webhook via `cloudflared` (separate terminal):**
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
   Copy the generated `https://...trycloudflare.com` URL and set:
   - `SARVAM_WEBHOOK_URL=https://<your-tunnel-url>/api/webhooks/samvaad` in `server/.env` (the server automatically appends `?token=<WEBHOOK_SECRET_TOKEN>` when `SARVAM_WEBHOOK_ID` is empty), **or**
   - Register `https://<your-tunnel-url>/api/webhooks/samvaad?token=<WEBHOOK_SECRET_TOKEN>` in your Sarvam Samvaad webhook config.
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
