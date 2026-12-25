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
  <img src="https://img.shields.io/badge/Stage-Prototype_%2B_Edge_Functions-FFAA55?style=flat-square&labelColor=111111" alt="Stage: Prototype and Edge Functions" />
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

## Problem & Solution

**Problem.** Adult children living away often miss the right moment to call their parents. App notifications rarely stick for older adults, and automated bots should never replace real family phone calls.

**Solution.** YaadSe reminds parents by medicine name on any mobile or landline in their language, checks how they feel, and surfaces a clear **"Call Amma"** prompt with the exact reason — or a small friendly detail when all is well — so family knows when and why to pick up the phone.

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

## Features

| Feature | Status | Details & Location |
| --- | --- | --- |
| Landing page & interactive call transcript demo | **Complete** | Sample call playback flipping dose status to `Taken` (`src/App.tsx`, `src/components/CallDemoCard.tsx`, `src/data/content.ts`) |
| 10-language greeting preview | **Complete** | English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Punjabi, Spanish (`src/components/LanguagesSection.tsx`) |
| Interactive EvilCharts weekly bar chart | **Complete** | Stacked bars, clickable metrics & day selector, tooltips (`src/components/DashboardPreview.tsx`, `src/components/evilcharts/`) |
| Today dashboard (`/dashboard`) | **Complete** | Uses sample data when Supabase is unset; status card, `"Call Amma"` card with `tel:` link, alerts, Urgent / Needs review / Test data badges, EvilCharts (`src/pages/DashboardPage.tsx`) |
| Schedule builder (`/dashboard/schedule`) | **Complete** | Local React state; `+91` validation, multi-time medicines, add/edit/delete with in-page confirm, daily call count (`src/pages/SchedulePage.tsx`, `src/data/schedule.ts`) |
| Call history (`/dashboard/history`) | **Complete** | Uses sample data when Supabase is unset; grouped by date, `All` / `Missed` / `Problems` filters, mobile bottom sheet / desktop side panel, transcript display, Load more (`src/pages/HistoryPage.tsx`, `src/data/history.ts`) |
| Family & alert preferences (`/dashboard/family`) | **Complete** | Local React state; member CRUD, per-member alert toggles, notification permission UI states (`src/pages/FamilyPage.tsx`, `src/data/family.ts`) |
| Public info & legal pages | **Complete** | `/features`, `/how-it-works`, `/privacy`, `/terms` (`/tos` redirects to `/terms`) (`src/pages/`) |
| Call summary validation & urgent keyword check | **Complete** | Strict JSON validator, Hindi/Hinglish/English urgent backup (chest pain, breathing difficulty, fainting, fall), 5 Hindi test transcripts (`src/lib/callSummaryLogic.ts`, `tests/callSummary.test.ts` — 10/10 passing) |
| Medicine-pack scan (**Sarvam Vision**) | **In progress** | Edge Function & Schedule UI written; needs live Supabase deployment, `SARVAM_API_KEY`, and end-to-end API testing (`supabase/functions/scan-medicine/index.ts`, `src/lib/scanMedicine.ts`, `src/components/dashboard/MedicineScanBox.tsx`) |
| Call summaries (**Sarvam 105B**) & `calls` table | **In progress** | Edge Function, SQL migration, and Today/History reader written; needs DB migration, secrets, deployment, and live API testing (`supabase/functions/summarize-call/index.ts`, `supabase/migrations/20261225_create_calls_table.sql`, `src/lib/callsApi.ts`) |
| Outbound reminder calls (**Sarvam Samvaad**) | **In progress** | Target call flow designed in UI & copy; telephony webhook and call scheduler not yet connected in this repo |
| Supabase Auth & owner-scoped RLS | **Planned** | Current `calls` migration enables RLS with a temporary `authenticated` read policy pending full family ownership schema |
| Past health-problem memory across calls | **Planned** | Carrying prior call issues into follow-up reminder calls |
| Live Web Push / WhatsApp / SMS alerts | **Planned** | Notification toggle card on `/dashboard/family` is UI-only |

---

## Sarvam Products Used

| Product | Purpose | Status | Real File Paths |
| --- | --- | --- | --- |
| **Sarvam 105B** | Summarizes call transcripts via `POST /v2/chat/completions` (`model: "sarvam-105b"`) into `{ medicine_taken, summary, mood, food, problem, urgent }` JSON with retry, `needs_review` fallback, and keyword backup | **In progress** | `supabase/functions/summarize-call/index.ts`, `src/lib/callSummaryLogic.ts`, `src/lib/callsApi.ts`, `supabase/migrations/20261225_create_calls_table.sql`, `tests/callSummary.test.ts` |
| **Sarvam Vision** | Reads only the printed medicine name from a JPG/PNG pack photo via `POST /doc-ai/v1/job/extract` (no dosage or medical advice); requires user confirmation or edit before saving | **In progress** | `supabase/functions/scan-medicine/index.ts`, `src/lib/scanMedicine.ts`, `src/components/dashboard/MedicineScanBox.tsx`, `src/pages/SchedulePage.tsx` |
| **Sarvam Samvaad** | Places outbound voice reminder calls to parents' mobile or landline in their preferred language | **In progress** | Script & language previews in `src/components/CallDemoCard.tsx`, `src/components/LanguagesSection.tsx`, `src/data/content.ts` (live integration not yet in repo) |

*Brand attribution:* Official "Supported by sarvam" wordmark rendered on the landing page (`src/App.tsx`, `public/assets/sarvam-wordmark-dark.png`).

---

## Architecture

```mermaid
flowchart LR
    F[Family] -->|Schedule & pack photo| R[React + Vite App]
    R -->|JPG/PNG| VFN[Edge Fn: scan-medicine]
    VFN -->|POST /doc-ai/v1/job/extract| SV[Sarvam Vision]
    SV -->|Printed name| R

    R -.->|Planned CRUD| DB[(Supabase Postgres)]
    DB -.->|Planned trigger| SA[Sarvam Samvaad]
    SA -.->|Reminder call| P[Elderly Parent]
    P -.->|Spoken reply| SA
    SA -.->|Transcript webhook| SFN[Edge Fn: summarize-call]
    SFN -->|POST /v2/chat/completions| S105[Sarvam 105B]
    S105 -->|Validated JSON / urgent flag| SFN
    SFN -->|Insert row| DB
    DB -->|Read calls| D[Today & History UI]
    D --> F
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite 8, TypeScript 7, React Router 7 |
| Styling & Motion | Tailwind CSS v4, Cabinet Grotesk / Inter, Motion (`motion/react`) |
| Charts & Icons | Recharts 3 + EvilCharts (`src/components/evilcharts/`), Hugeicons |
| Edge Functions & DB | Supabase Postgres (SQL migration ready) & Deno Edge Functions |
| AI / Voice | Sarvam 105B, Sarvam Vision, Sarvam Samvaad *(all In progress)* |

---

## Setup

### 1. Run the frontend locally

```bash
npm install
cp .env.example .env
npm run dev                 # http://localhost:3000
npm run lint                # TypeScript check (tsc --noEmit)
npm run build               # Production build
npx tsx tests/callSummary.test.ts   # Local Hindi transcript & validation tests
```

### 2. Environment variables (`.env.example`)

| Variable | Where set | Purpose |
| --- | --- | --- |
| `APP_URL` | `.env` | Public app base URL (e.g. `https://yaadse.vercel.app`) |
| `VITE_SUPABASE_URL` | `.env` | Public Supabase project URL (client calls Edge Functions & reads `calls`) |
| `VITE_SUPABASE_ANON_KEY` | `.env` | Public Supabase anon key |
| `SARVAM_API_KEY` | Supabase secret | Server-only key for Sarvam 105B & Sarvam Vision (never `VITE_`) |
| `SUPABASE_URL` | Supabase secret | Used by `summarize-call` to insert into `public.calls` |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret | Server-only key for writing `public.calls` from `summarize-call` |
| `ALLOWED_ORIGINS` | Supabase secret *(optional)* | Comma-separated CORS allowlist (defaults to `yaadse.vercel.app` & localhost) |

### 3. Deploy Supabase schema & Edge Functions

```bash
supabase db push
supabase secrets set SARVAM_API_KEY=... SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=...
supabase secrets set ALLOWED_ORIGINS=https://yaadse.vercel.app,http://localhost:3000
supabase functions deploy scan-medicine
supabase functions deploy summarize-call
```

---

## What Is Still Missing for Sarvam 105B & Vision

- **Live Supabase project & migration:** Apply `supabase/migrations/20261225_create_calls_table.sql` and configure `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
- **Secrets & deployment:** Set `SARVAM_API_KEY`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY` in Supabase secrets and deploy both `scan-medicine` and `summarize-call`.
- **Live API verification:** Run real smoke tests against `api.sarvam.ai` — test **Sarvam Vision** on real Indian medicine strips (blister glare, multilingual labels, blurry photos) and test **Sarvam 105B** on the 5 Hindi transcripts to confirm `json_schema` adherence, `max_tokens` headroom, latency, and `needs_review` fallback.
- **Auth & caller ownership:** Add Supabase Auth so `scan-medicine`, `summarize-call`, and `calls` RLS policies restrict access to signed-in family members owning each `elder_id` (plus rate limiting on `scan-medicine`).
- **In-app manual test runner (optional):** A webhook from Sarvam Samvaad is not wired yet, so real calls do not trigger `summarize-call` automatically yet.
- **Edge Function CI check:** Run `deno check` on `supabase/functions/*/index.ts` (root `tsconfig.json` excludes `supabase/`).
- **Camera photo formats:** Convert or accept mobile HEIC/WebP photos client-side before upload if needed (Sarvam Vision accepts JPG/PNG).

---

## Privacy & Safety

- **Consent first:** Parents must know about and agree to automated reminder calls before live calling is enabled.
- **No diagnosis or dosage advice:** Medicine scan extracts only the printed product name and requires user review; call summaries only reflect what the elder said.
- **Not a medical or emergency service:** In an emergency, call **112** (India). Legal drafts: [`/privacy`](https://yaadse.vercel.app/privacy) · [`/terms`](https://yaadse.vercel.app/terms).
- **Honest data labelling:** Dashboard screens display sample data when Supabase is not configured; Hindi test transcripts are tagged `Test data` (`is_test_data: true`).

---

## Team

**Anuj Suteri** — [GitHub](https://github.com/anujsuteri) · [X](https://x.com/anujsuteri)
