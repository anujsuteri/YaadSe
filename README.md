<div align="center">

<img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />

<br />
<br />

<h1>YaadSe</h1>

<p><strong>Timely calls. Peace of mind.</strong></p>

<p>
  Automated phone reminders for elderly parents in their own language — checking medicine intake, meals, and comfort, then telling adult children <em>when and why</em> to call back.
</p>

<p>
  <img src="https://img.shields.io/badge/Sarvam_AI-10_Products-FF7850?style=flat-square&labelColor=141413" alt="Sarvam AI 10 Products" />
  <img src="https://img.shields.io/badge/Languages-12_Indian_%2B_EN-83BEF8?style=flat-square&labelColor=141413" alt="12 Languages" />
  <img src="https://img.shields.io/badge/React_19_%2B_Express-TypeScript-F3F1EB?style=flat-square&labelColor=141413" alt="React 19 and Express TypeScript" />
  <img src="https://img.shields.io/badge/PWA-Offline_%2B_Web_Push-CFBD3D?style=flat-square&labelColor=141413" alt="Installable PWA + Web Push" />
  <img src="https://img.shields.io/badge/Haptics-web--haptics-FFAA55?style=flat-square&labelColor=141413" alt="web-haptics" />
</p>

<p>
  <a href="#overview">Overview</a> •
  <a href="#demo-video">Demo</a> •
  <a href="#how-it-works">How It Works</a> •
  <a href="#sarvam-ai-stack">Sarvam Stack</a> •
  <a href="#semantic-history--problem-recurrence">Semantic History</a> •
  <a href="#supported-languages">Languages</a> •
  <a href="#pwa--tactile-haptics">PWA &amp; Haptics</a> •
  <a href="#local-setup">Local Setup</a> •
  <a href="#privacy--safety">Safety</a>
</p>

</div>

---

## Overview

> **The problem:** Adult children living away from aging parents often miss the right moment to call. App notifications and chatbots rarely stick for older adults — and an automated voice should **never** replace real family phone calls.
>
> **The solution:** **YaadSe** calls any mobile or landline at medicine time in your parent's preferred language, confirms the dose, asks gently how they feel, summarizes the conversation, and gives family a clear **"Call Amma"** prompt with the exact reason.

| Highlight | What It Does |
| :--- | :--- |
| **Voice-first reminders** | Places real phone calls via **Sarvam Samvaad** at scheduled IST times (`node-cron`), with a single +15 min retry on unanswered calls. |
| **Actionable call triage** | Combines **Sarvam 105B**, **Prism Decisions**, and Hindi/Hinglish/English safety keywords into `normal`, `follow-up`, or `urgent` status. |
| **Semantic call history** | **EmbeddingGemma 2** lets families search past calls across **Hindi &amp; English** and highlights *"This problem came up N times"* — strictly factual, zero diagnosis. |
| **1-tap schedule &amp; voice setup** | Compact **12-language** &amp; **9-voice** (`bulbul:v4-flash`) pickers synced with your live Samvaad agent, plus photo scan (`Vision`) &amp; voice input (`Saaras v4`). |
| **Installable PWA + Web Push** | Offline-ready shell and read-only caching (`src/sw.ts`) paired with ES256 **VAPID Web Push** notifications for mobile &amp; desktop. |
| **Tactile feedback** | Calibrated multi-beat haptics via `web-haptics` across key actions, with a clean on-device toggle. |

---

## Demo Video

Watch the **59-second walkthrough** inside the interactive [`/demo`](src/pages/DemoPage.tsx) page (`http://localhost:3000/demo`) or directly below from [`public/assets/yaadse-demo.mp4`](./public/assets/yaadse-demo.mp4):

<video src="./public/assets/yaadse-demo.mp4" controls playsinline width="100%">
  <p>Your Markdown viewer does not render inline HTML5 video — <a href="./public/assets/yaadse-demo.mp4">watch or download the 59s MP4 demo here</a>.</p>
</video>

> **Made with Sarvam Cowork &amp; Sarvam Content Studio:** Both **Sarvam Cowork** and **Sarvam Content Studio** were used in creating, voicing, and producing this demo video.

| Timestamp | Moment | What Happens |
| :---: | :--- | :--- |
| **0:00** | **8:00 AM reminder** | Amma's tablet is due while you're in a meeting — YaadSe calls her instead. |
| **0:08** | **01 · Set the time** | Add the medicine, meal note, call time, and language in under a minute. |
| **0:21** | **02 · We call** | Calm voice check-in confirms Amlodipine 5 mg and logs how she feels (`Rested`). |
| **0:42** | **03 · Know when to call** | Logs every dose and surfaces **"Call Amma"** when something needs your call. |

---

## How It Works

```mermaid
flowchart LR
    A[IST Scheduler<br/>node-cron / Test Call] -->|Consent & Guard Checks| B[Sarvam Samvaad<br/>Outbound Phone Call]
    B -->|Webhook + Analytics| C[Sarvam 105B<br/>Structured Summary]
    C --> D[Prism Decisions<br/>normal / follow-up / urgent]
    D -->|Keyword Safety Net| E[EmbeddingGemma 2<br/>Local Vector Store]
    E --> F[Today Dashboard +<br/>History + Web Push]
```

1. **Schedule once in `/dashboard/schedule`** — Add your parent's phone number, consent, preferred language (from 12 supported options), medicines (typed, scanned via **Sarvam Vision**, or spoken via **Saaras v4**), and call times.
2. **YaadSe places the call** — Runs every minute in `Asia/Kolkata` (`server/cron.ts`), respects `calls_paused`, `consent_given`, and `ALLOWED_TEST_PHONE_NUMBER` locks, and schedules one +15 minute retry if unanswered.
3. **Structured digest &amp; family nudge** — Connected calls are summarized (`Sarvam 105B`), triaged (`Prism Decisions` + emergency keyword escalation), indexed locally (`EmbeddingGemma 2`), saved atomically to `server/data/yaadse-db.json`, and pushed to family browsers via **Web Push**.

---

## Sarvam AI Stack

All Sarvam credentials stay strictly on the server (`/server/sarvam/`). Zero keys ever reach the client bundle.

| Product | Role in YaadSe | Endpoint &amp; Model | Source |
| :--- | :--- | :--- | :--- |
| **Sarvam Samvaad** | Outbound phone calls, transcripts, deployments &amp; webhooks | `POST /api/outbounds/.../outbounds` (`X-API-Key`) | [`samvaad.ts`](server/sarvam/samvaad.ts) |
| **Sarvam 105B** | Strict JSON extraction (taken/mood/food/problem) + urgent/stop guards | `POST /v2/chat/completions` (`sarvam-105b`) | [`sarvam105b.ts`](server/sarvam/sarvam105b.ts) |
| **Prism Decisions** | Calibrated triage (`normal` / `follow-up` / `urgent`) with probabilities | `POST /v2/systemone` (`sarvam-prism`) | [`prism.ts`](server/sarvam/prism.ts) |
| **Sarvam Token Factory (EmbeddingGemma 2)** | Cross-lingual Hindi/English History search &amp; recurring problem detection | `POST https://api.sarvam.ai/v2/embeddings` (`embeddinggemma-2`) | [`embeddings.ts`](server/sarvam/embeddings.ts), [`vectorStore.ts`](server/sarvam/vectorStore.ts), [`HistoryPage.tsx`](src/pages/HistoryPage.tsx) |
| **Bulbul TTS** | Live voice previews synced to deployed Samvaad speaker (`audio/wav`) | `POST /text-to-speech` (`bulbul:v4-flash`) | [`tts.ts`](server/sarvam/tts.ts) |
| **Saaras STT** | Spoken medicine name transcription with confirm/edit gate | `POST /speech-to-text` (`saaras:v4`) | [`stt.ts`](server/sarvam/stt.ts) |
| **Sarvam Vision** | Medicine label photo extraction via async job polling | `POST /doc-ai/v1/job/extract` | [`vision.ts`](server/sarvam/vision.ts) |
| **Sarvam Translate** | On-demand translation of English call summaries for family | `POST /translate` (`sarvam-translate:v1`) | [`translate.ts`](server/sarvam/translate.ts) |
| **Sarvam Cowork** | Collaborative scripting, workflow drafting &amp; demo production | Workspace app | [`public/assets/yaadse-demo.mp4`](public/assets/yaadse-demo.mp4) |
| **Sarvam Content Studio** | Narration, voiceover &amp; visual production for the demo video | Studio app | [`public/assets/yaadse-demo.mp4`](public/assets/yaadse-demo.mp4) |

---

## Semantic History &amp; Problem Recurrence

In `/dashboard/history`, **EmbeddingGemma 2** powers two privacy-friendly features stored **100% locally** beside your JSON database in `server/data/yaadse-db.vectors.json` (768-dimension L2-normalized vectors, deduplicated by SHA-256 hash — no external vector DB required):

- **Bilingual Semantic Search (`POST /api/calls/search`)** — Search in Hindi or English across calls in either language (e.g. searching `"knee pain walking"` surfaces a Hindi call noting `"बाएं घुटने में हल्का दर्द"`). Only genuine semantic matches above `SEARCH_MIN_SIMILARITY = 0.72` are returned; unrelated queries honestly return empty results.
- **Recurring Problem Notices (`GET /api/calls/recurrence`)** — Compares reported problem notes symmetrically (`PROBLEM_RECURRENCE_THRESHOLD = 0.87`) and shows a factual **"This problem came up N times"** notice with clickable past call dates — **without diagnosing or prescribing**.

<details>
<summary><strong>Under the hood: Official EmbeddingGemma 2 task prefixes &amp; indexing</strong></summary>

<br />

| Purpose | Formatted Input Sent to `POST /v2/embeddings` |
| :--- | :--- |
| **Search query** | `task: search result \| query: <query>` |
| **Call document** | `title: none \| text: <summary + problem + medicine name>` |
| **Problem similarity** | `task: sentence similarity \| query: <problem text>` |

- Documents use `title: none` so English medicine brand names do not dilute cross-lingual symptom matching, while keeping the medicine name inside the body text.
- Deleted calls are automatically pruned from `yaadse-db.vectors.json`, keeping local vector cache size tight.

</details>

---

## Supported Languages

YaadSe supports **12 languages** (11 Indian languages + English) with a compact dropdown selector on `/dashboard/schedule` (`LanguagePickerCard.tsx`), paired with **9 live-verified `bulbul:v4-flash` personas** (`GET /api/sarvam/agent-voice`).

<details>
<summary><strong>View all 12 supported languages &amp; service coverage</strong></summary>

<br />

| Language | BCP-47 | Bulbul v4 Flash TTS | Saaras v4 STT | Translate | Samvaad |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **English** | `en-IN` | Yes | Yes | Yes | Yes |
| **Hindi** | `hi-IN` | Yes | Yes | Yes | Yes |
| **Bengali** | `bn-IN` | Yes | Yes | Yes | Yes |
| **Tamil** | `ta-IN` | Yes | Yes | Yes | Yes |
| **Telugu** | `te-IN` | Yes | Yes | Yes | Yes |
| **Marathi** | `mr-IN` | Yes | Yes | Yes | Yes |
| **Gujarati** | `gu-IN` | Yes | Yes | Yes | Yes |
| **Kannada** | `kn-IN` | Yes | Yes | Yes | Yes |
| **Malayalam** | `ml-IN` | Yes | Yes | Yes | Yes |
| **Punjabi** | `pa-IN` | Yes | Yes | Yes | Yes |
| **Odia** | `od-IN` (`or-IN`) | Yes | Yes | Yes | Yes |
| **Assamese** | `as-IN` | Beta access required | Yes | Yes | Yes |

> **Note on call voices:** Sarvam's outbound call API does not accept a per-call voice override, so live phone call voices follow **Sarvam Indus → Settings → Speakers &amp; voice**. Set `SARVAM_TTS_SPEAKER` in `server/.env` to match your deployed agent if you customize it.

</details>

---

## PWA &amp; Tactile Haptics

- **Installable PWA (`vite-plugin-pwa` + `src/sw.ts`)** — Standalone mobile/desktop app with custom square (`192`, `512`), padded maskable (`512`), and opaque iOS (`180`) icons, 4 home-screen shortcuts (`Today`, `Schedule`, `History`, `Family`), Workbox offline shell &amp; safe `NetworkFirst` dashboard caching, an install prompt (`PWAInstallButton.tsx` with iPad/iPhone Safari instructions), floating connectivity toast (`OfflineIndicator.tsx`), and shared **VAPID Web Push** notifications.
- **Premium Web Haptics (`src/lib/haptics.ts` + `HapticsProvider.tsx`)** — Subtle cooldown-throttled (`28ms`) tactile feedback via `web-haptics`, with custom multi-beat patterns (`callConnected`, `doseConfirmed`, `deleteConfirmed`) and a **Touch haptics on this device** toggle persisted in `localStorage`.

---

## Local Setup

### 1. Install dependencies &amp; configure environment

```bash
npm install
cp server/.env.example server/.env
```

Fill in your credentials inside `server/.env` (or your hosting environment secrets — never prefix secret keys with `VITE_`).

<details>
<summary><strong>Required &amp; optional environment variables</strong></summary>

<br />

| Variable | Required | Purpose &amp; Where to Find It |
| :--- | :---: | :--- |
| `SARVAM_API_KEY` | **Yes** | Sarvam API Dashboard (`api-subscription-key`) for 105B, Prism, Embeddings, Bulbul TTS, Saaras STT, Vision &amp; Translate |
| `SARVAM_SAMVAAD_API_KEY` | **Yes (calls)** | Samvaad Workspace → Settings → API Keys (`X-API-Key`; falls back to `SARVAM_API_KEY` if empty) |
| `SARVAM_ORG_ID` / `SARVAM_WORKSPACE_ID` | **Yes (calls)** | UUIDs from your Samvaad dashboard URL |
| `SARVAM_AGENT_APP_ID` / `SARVAM_AGENT_APP_VERSION` | **Yes (calls)** | Published YaadSe agent ID &amp; version in Samvaad |
| `SARVAM_CONNECTION_ID` / `SARVAM_AGENT_PHONE_NUMBER` | **Yes (calls)** | Telephony connection ID &amp; provisioned `+91...` caller number |
| `SARVAM_WEBHOOK_ID` + `SARVAM_WEBHOOK_SECRET` | Recommended | Samvaad webhook config ID &amp; HMAC-SHA256 `whsec_...` signing secret |
| `SARVAM_WEBHOOK_URL` + `WEBHOOK_SECRET_TOKEN` | Alternative | `https://...trycloudflare.com/api/webhooks/samvaad?token=...` if not using `SARVAM_WEBHOOK_ID` |
| `ALLOWED_TEST_PHONE_NUMBER` | **Yes (safety)** | Your Indian phone (`+91...`) locked for safe local testing until `ALLOW_ALL_PHONE_NUMBERS=true` |
| `SARVAM_TTS_MODEL` / `SARVAM_TTS_SPEAKER` | Optional | Defaults to `bulbul:v4-flash` / `shubh_enhi_ads` (or synced from deployed Samvaad agent) |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Optional | ES256 Web Push keypair for background family push notifications |

</details>

### 2. Start the full-stack server (`http://localhost:3000`)

```bash
npm run dev
```

Open `/dashboard/schedule` and click **Test Sarvam &amp; Samvaad** to verify API keys, workspace deployments, and webhook configs live.

### 3. Expose webhooks locally (separate terminal)

```bash
cloudflared tunnel --url http://localhost:3000
```

Register the generated `https://...trycloudflare.com/api/webhooks/samvaad` URL in Samvaad Webhooks (or set `SARVAM_WEBHOOK_URL`).

<details>
<summary><strong>Scripts, verification tests &amp; backend API routes</strong></summary>

<br />

```bash
npm run dev                         # Express + Vite + IST node-cron on :3000
npm run lint                        # Strict TypeScript check (tsc --noEmit)
npm run build                       # Vite production client + esbuild server bundle
npm start                           # Serve production build from dist/
npx tsx tests/callSummary.test.ts   # Summarization, urgent & stop keyword tests
npx tsx tests/endToEndLogic.test.ts # Samvaad, HMAC, Prism, VAPID & EmbeddingGemma 2 tests
```

- **System:** `GET /api/health`, `GET /api/status`, `POST /api/sarvam/verify`, `PUT|DELETE /api/sarvam/scope`
- **Schedule &amp; Family:** `GET|PUT /api/elder`, `POST /api/elder/resume`, `GET|POST|PUT|DELETE /api/medicines`, `DELETE /api/schedule`, `GET|POST /api/health-issues`, `GET|POST|PUT|PATCH|DELETE /api/family`, `POST /api/push/subscribe|unsubscribe|test`
- **Calls &amp; Search:** `GET /api/calls`, `POST /api/calls/search`, `GET /api/calls/recurrence`, `POST /api/calls/start`, `POST /api/calls/summarize`, `POST /api/webhooks/samvaad`
- **Sarvam Utilities:** `GET /api/sarvam/agent-voice`, `POST /api/sarvam/scan-medicine`, `POST /api/sarvam/tts-preview`, `POST /api/sarvam/stt-medicine`, `POST /api/sarvam/translate-summary`

</details>

---

## Privacy &amp; Safety

- **Consent &amp; pause-by-voice:** Calls are blocked unless elder consent is recorded; saying *"stop calling"* (`stop_requested`) pauses future reminders automatically.
- **Test-number lock:** Outbound calls are locked to `ALLOWED_TEST_PHONE_NUMBER` until `ALLOW_ALL_PHONE_NUMBERS=true` is explicitly enabled.
- **Zero medical diagnosis:** Medicine scan (`Vision`), voice input (`Saaras`), triage (`Prism`), and recurring problem notices (`EmbeddingGemma 2`) only surface factual summaries and family check-in cues — never diagnoses or prescriptions.
- **Not an emergency service:** In any medical emergency in India, always call **112**.
