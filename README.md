<div align="center">

<img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />

<h1>YaadSe</h1>

<p><strong>Timely calls. Peace of mind.</strong></p>

<p>
  Automated medicine reminder calls for elderly parents in their own language — confirming doses, checking how they feel, and alerting family when to call back.
</p>

<p>
  <strong>Live app:</strong> <a href="https://yaadse.vercel.app/">https://yaadse.vercel.app/</a>
</p>

</div>

---

## Overview

Many older adults miss doses because app notifications are easy to ignore. **YaadSe** calls a parent's phone at scheduled times (`Asia/Kolkata`) across **12 Indian languages**, checks whether the medicine was taken, asks how they feel, and updates the family dashboard. When a dose is missed or a parent mentions discomfort, YaadSe sends a Web Push alert so family knows to call right away.

> **Safety note:** YaadSe is a reminder and check-in helper — it does not diagnose medical conditions or replace emergency care. In an emergency in India, dial **112**.

---

## Key Features

- **Real outbound reminder calls** — Places scheduled & test phone calls via **Sarvam Samvaad**, verifies webhooks, retries unanswered calls once after 15 minutes, and reconciles active calls automatically.
- **Structured summaries & triage** — Extracts dose outcome, mood, food, and reported issues (`sarvam-105b`), and classifies urgency (`sarvam-prism` + safety rules).
- **Open issue memory & bilingual search** — Tracks unresolved health complaints for follow-up on the next call and supports Hindi/English semantic search (`embeddinggemma-2`).
- **Voice & label scanning** — Add medicines by speaking (`saaras:v4`), scanning a medicine strip photo (Sarvam Vision), or previewing voices (`bulbul:v4-flash`, default `ritu_hi_customer`).
- **Family workspace & Web Push alerts** — Multi-parent schedules, consent/pause controls, translation across 12 languages (`sarvam-translate:v1`), and installable PWA notifications (Web Push only; SMS/WhatsApp not implemented).

---

## Sarvam AI Stack

All Sarvam calls run server-side in `server/sarvam/`.

| Product / Model | Purpose |
| :--- | :--- |
| **Sarvam Samvaad** | Outbound PSTN calls, transcripts, interactions, and webhooks |
| **Sarvam 105B** (`sarvam-105b`) | Structured call summary extraction |
| **Sarvam Prism** (`sarvam-prism`) | Call urgency triage (`normal`, `follow-up`, `urgent`) |
| **Saaras v4** (`saaras:v4`) | Speech-to-text for spoken medicine entry |
| **Bulbul v4 Flash** (`bulbul:v4-flash`) | Regional voice previews across 10 speakers (default `ritu_hi_customer`) |
| **Sarvam Translate** (`sarvam-translate:v1`) | Call summary translation across 12 languages |
| **Sarvam Vision (Document AI)** | Medicine name extraction from strip photos |
| **EmbeddingGemma 2** (`embeddinggemma-2`) | Cross-lingual history search and recurring issue detection |

**Supported languages (12):** English (`en-IN`), Hindi (`hi-IN`), Bengali (`bn-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Marathi (`mr-IN`), Gujarati (`gu-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`), Punjabi (`pa-IN`), Odia (`od-IN`), Assamese (`as-IN`).

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS 4, React Router 7, Motion, Recharts, `vite-plugin-pwa`
- **Backend:** Express 4, TypeScript (`tsx` / `esbuild`), `node-cron`, VAPID Web Push
- **Database & Auth:** Supabase Auth + PostgreSQL with Row Level Security (`Supabase.sql`)
- **Hosting:** Vercel static frontend + serverless API (`/api/*`)

---

## Run Locally

**Prerequisites:** Node.js 20+, a Supabase project, a `SARVAM_API_KEY`, and (for real calls) a published Sarvam Samvaad agent + HTTPS webhook URL.

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (see .env.example for all keys)
cp .env.example server/.env

# 3. Run Supabase.sql in your Supabase SQL Editor, then start the app
npm run dev
```

Other commands: `npm run lint` (`tsc --noEmit`), `npm run build` (production + serverless bundle), `npm start`.

---

## Track & Solo Builder

- **Track:** Open Initiative *(as suggested by [@VinayakGavariya](https://x.com/VinayakGavariya))*
- **Solo builder:** Anuj Suteri — [X (@anujsuteri)](https://x.com/anujsuteri) · [GitHub (@anujsuteri)](https://github.com/anujsuteri)
