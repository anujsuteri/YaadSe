<div align="center">

<img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />

<h1>YaadSe</h1>

<p><strong>YaadSe tells you when your parents need to hear from you.</strong></p>

<p>
  Medicine reminder calls for elderly parents — no smartphone needed.<br />
  Never replaces family calls; tells you when and why to pick up the phone.
</p>

<p>
  <a href="https://yaadse.vercel.app"><img src="https://img.shields.io/badge/Live-yaadse.vercel.app-111111?style=flat-square&labelColor=EEEBE3" alt="Live site" /></a>
  <img src="https://img.shields.io/badge/Track-Call_Family_More-83BEF8?style=flat-square&labelColor=111111" alt="Track: Call Family More" />
  <img src="https://img.shields.io/badge/Sarvam_Hackathon-Dec_2026-FF7850?style=flat-square&labelColor=111111" alt="Sarvam Year-End Hackathon" />
</p>

<p>
  <a href="https://yaadse.vercel.app"><strong>Live</strong></a> ·
  <strong>Demo:</strong> <em>TODO</em> ·
  <a href="https://yaadse.vercel.app/features"><strong>Features</strong></a> ·
  <a href="https://yaadse.vercel.app/dashboard"><strong>Dashboard</strong></a>
</p>

</div>

---

## Why YaadSe

Adult children living away often miss the right moment to call their parents — and reminder apps rarely stick for older adults.

**YaadSe bridges that gap.** It calls parents in their language to remind them by medicine name and check how they feel, then prompts you to **"Call Amma"** with the exact reason (or a small check-in detail when all is well).

---

## Screenshots

| Landing & Call Demo | Today Dashboard (`/dashboard`) |
| --- | --- |
| `TODO: docs/screenshots/landing.png` | `TODO: docs/screenshots/dashboard.png` |

| Schedule (`/dashboard/schedule`) | History & Family |
| --- | --- |
| `TODO: docs/screenshots/schedule.png` | `TODO: docs/screenshots/history-family.png` |

---

## Features

| Feature | Status | Files |
| --- | --- | --- |
| Landing page & interactive call demo | **Working** | `src/App.tsx`, `src/components/CallDemoCard.tsx` |
| Call Family More section (landing) | **Working** | `src/components/CallFamilySection.tsx` |
| 10-language greeting preview | **Working** | `src/components/LanguagesSection.tsx` |
| Interactive EvilCharts weekly charts | **Working** | `src/components/DashboardPreview.tsx`, `src/components/evilcharts/` |
| Today dashboard (`Call [Elder]` card + `tel:` alerts) | **Working** (sample data) | `src/pages/DashboardPage.tsx`, `src/data/dashboard.ts` |
| Schedule builder (`+91` validation, CRUD) | **Working** (local state) | `src/pages/SchedulePage.tsx`, `src/data/schedule.ts` |
| Call history (filters + detail sheet) | **Working** (sample data) | `src/pages/HistoryPage.tsx`, `src/data/history.ts` |
| Family & alert preferences UI | **Working** (local state) | `src/pages/FamilyPage.tsx`, `src/data/family.ts` |
| Features, How it works, Privacy & Terms | **Working** | `src/pages/FeaturesPage.tsx`, `HowItWorksPage.tsx`, `PrivacyPage.tsx`, `TermsPage.tsx` |
| Outbound calls via Sarvam Samvaad | **Planned** | Data shapes ready in `src/data/*.ts` |
| Past health-problem memory across calls | **Planned** | — |
| Supabase Auth, Postgres & live alerts | **Planned** | — |

---

## Target Architecture

```mermaid
flowchart LR
    F[Family] -->|Schedule & alerts| R[React App]
    R -->|CRUD + RLS| S[(Supabase)]
    S -->|Trigger| V[Sarvam Samvaad]
    V -->|Voice call| P[Parent]
    P -->|Spoken reply| V
    V -->|Webhook| S
    S -->|Status & call prompt| F
```

> **Sarvam in this repo:** `SupportedBySarvam` attribution (`src/App.tsx`, `public/assets/sarvam-wordmark-dark.png`) is **Working**. Outbound **Sarvam Samvaad** calls and webhooks are **Planned**.

---

## Stack

**React · Vite · TypeScript · Tailwind CSS v4 · React Router · EvilCharts · Hugeicons · Motion**  
Planned backend: **Supabase (Postgres + RLS) · Sarvam Samvaad**

---

## Run Locally

```bash
npm install
cp .env.example .env
npm run dev       # http://localhost:3000
npm run lint      # Type-check
npm run build     # Production build
```

`.env.example` contains: `APP_URL` (e.g. `https://yaadse.vercel.app`). Never commit secrets.

---

## Privacy & Safety

- **Consent first:** Family members must confirm parent consent before enabling live calls.
- **Row Level Security (planned):** Tables in `src/data/*.ts` are shaped around `elder_id` ownership.
- **Not medical or emergency care:** This prototype uses sample data in the browser. For emergencies, call **112** (India). Legal drafts: [`/privacy`](https://yaadse.vercel.app/privacy) · [`/terms`](https://yaadse.vercel.app/terms).

---

## Roadmap

- [x] Landing page, interactive call demo, and 10-language preview
- [x] Dashboard prototype (`Today`, `Schedule`, `History`, `Family`) + EvilCharts
- [ ] Supabase Auth, Postgres schema & RLS
- [ ] Sarvam Samvaad outbound calls + webhook handler
- [ ] Past-issue memory across calls & live family alerts
- [ ] Real screenshots & demo video

## Team

`TODO: Add name, role, and GitHub / X link`
