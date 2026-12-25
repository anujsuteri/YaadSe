<div align="center">

<picture>
  <img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />
</picture>

<br />

<h1>YaadSe</h1>

<p><strong>YaadSe tells you when your parents need to hear from you.</strong></p>

<p>
  YaadSe does not replace family calls. It reminds parents about medicines, checks how they feel,<br />
  and tells their children when and why to pick up the phone themselves. No smartphone required.
</p>

<p>
  <a href="https://yaadse.vercel.app">
    <img src="https://img.shields.io/badge/Live_Site-yaadse.vercel.app-111111?style=flat-square&labelColor=EEEBE3&logoColor=111111" alt="Live site" />
  </a>
  <img src="https://img.shields.io/badge/Event-Sarvam_Year--End_Hackathon-FF7850?style=flat-square&labelColor=111111" alt="Sarvam Year-End Hackathon" />
  <img src="https://img.shields.io/badge/Track-Call_Family_More-83BEF8?style=flat-square&labelColor=111111" alt="Track: Call Family More" />
  <img src="https://img.shields.io/badge/Stage-Interactive_Frontend_Prototype-FFAA55?style=flat-square&labelColor=111111" alt="Stage: Interactive Frontend Prototype" />
</p>

<p>
  <a href="https://yaadse.vercel.app"><strong>Live Site</strong></a>
  &nbsp;·&nbsp;
  <strong>Demo Video:</strong> <em>TODO — add demo link</em>
  &nbsp;·&nbsp;
  <a href="https://yaadse.vercel.app/features"><strong>Features</strong></a>
  &nbsp;·&nbsp;
  <a href="https://yaadse.vercel.app/dashboard"><strong>Dashboard Preview</strong></a>
  &nbsp;·&nbsp;
  <a href="https://yaadse.vercel.app/how-it-works"><strong>How It Works</strong></a>
</p>

</div>

---

## Problem & Solution

**The problem.** Adult children living in another city often hesitate or miss the moment when their parents need a real call. Smartphone reminder apps rarely stick for older adults who are more comfortable answering a familiar phone call — and no automated bot should replace a family conversation.

**The solution.** **YaadSe tells you when your parents need to hear from you.** It does not replace family calls. The family sets a medicine schedule once, YaadSe calls the parent on any mobile or landline in their preferred language to remind them by medicine name and check how they feel, remembers past reported problems across calls *(planned)*, and surfaces a clear **"Call Amma"** prompt with the exact reason from the summary — or a friendly check-in detail when all is well — so the child knows when and why to pick up the phone.

> Built for the **Sarvam Year-End Hackathon (Dec 25–30, 2026)** — **Track: Call Family More** (using voice reminders to spark real, timely family phone calls).

---

## Screenshots

> **TODO:** Replace the placeholders below with real screenshots captured from `https://yaadse.vercel.app` (save them under `docs/screenshots/`).

| Landing Page & Call Demo | Family Dashboard (`/dashboard`) |
| --- | --- |
| `TODO: docs/screenshots/landing.png` | `TODO: docs/screenshots/dashboard.png` |
| Hero showcase, interactive call script playback flipping dose status to `Taken`, and interactive EvilCharts weekly view. | Status card, problem & missed-call alerts, `tel:` link, today's doses, call summary, and weekly chart. |

| Schedule Builder (`/dashboard/schedule`) | History & Family (`/dashboard/history`, `/dashboard/family`) |
| --- | --- |
| `TODO: docs/screenshots/schedule.png` | `TODO: docs/screenshots/history-family.png` |
| Elder details with `+91` validation, multi-time medicine editor, in-page delete confirmation, and daily call count summary. | Calls grouped by date with filters and detail sheet, plus per-member alert toggles and device notification states. |

---

## Features

Only features implemented in this repository are marked **Working**. Backend calling, memory, and notification delivery are marked **Planned**.

| Feature | Status | Details & Location |
| --- | --- | --- |
| Landing page with interactive call transcript demo | **Working** | Plays a sample call and flips status to `Taken` (`src/components/CallDemoCard.tsx`, `src/data/content.ts`) |
| Multi-language greeting preview (10 languages) | **Working** | English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Punjabi, Spanish (`src/components/LanguagesSection.tsx`) |
| Interactive EvilCharts bar chart (landing) | **Working** | Stacked/Grouped switch, clickable legend & bars, hover tooltips, day selector (`src/components/DashboardPreview.tsx`) |
| Call Family More section (landing) | **Working** | Explains that YaadSe never replaces family calls and shows sample check-in prompts (`src/components/CallFamilySection.tsx`) |
| Today dashboard (`/dashboard`) | **Working** | Uses **sample data**; status card, `"Call [Elder]"` card grounded in the latest summary (plus friendly call note when all is well), alerts prompting direct `tel:` calls to the parent, call summary, EvilCharts chart, and Loading / Empty / All-good / Error states (`src/pages/DashboardPage.tsx`) |
| Schedule builder (`/dashboard/schedule`) | **Working** | Uses **local React state**; `+91` phone validation, multi-time medicines, add/edit/delete with in-page confirmation, save feedback (`src/pages/SchedulePage.tsx`, `src/data/schedule.ts`) |
| Call history (`/dashboard/history`) | **Working** | Uses **sample data**; grouped by date, `All` / `Missed` / `Problems` filters, mobile bottom sheet / desktop side panel, Load more (`src/pages/HistoryPage.tsx`, `src/data/history.ts`) |
| Family & alert preferences (`/dashboard/family`) | **Working** | Uses **local React state**; add/edit/remove members, problem & no-answer toggles, notification permission UI states (`src/pages/FamilyPage.tsx`, `src/data/family.ts`) |
| Features, How it works, Privacy & Terms pages | **Working** | `/features`, `/how-it-works`, `/privacy`, `/terms` (`/tos` redirects to `/terms`) with honest preview status and pre-launch placeholders (`src/pages/FeaturesPage.tsx`, `src/pages/HowItWorksPage.tsx`, `src/pages/PrivacyPage.tsx`, `src/pages/TermsPage.tsx`) |
| Scroll & micro animations | **Working** | `motion/react` reveals, `layoutId` pills, parallax accents, and `MotionConfig reducedMotion="user"` across public & dashboard pages (`src/components/Reveal.tsx`, `src/App.tsx`) |
| Outbound voice calls via Sarvam Samvaad | **Planned** | Not yet wired in this repository; requires backend scheduler, telephony, and webhook endpoint |
| Past health-problem memory across calls | **Planned** | Mentioning previous call issues (e.g., dizziness or knee stiffness) during follow-up calls |
| Supabase Postgres persistence & Auth | **Planned** | Current mock data in `src/data/*.ts` already uses `snake_case` row types shaped for Supabase tables |
| Live push / WhatsApp / SMS family alerts | **Planned** | Current notification card on `/dashboard/family` is UI-only |

---

## Sarvam Products

| Product | Role in YaadSe | Current Status | Related Files in Repo |
| --- | --- | --- | --- |
| **Sarvam Samvaad** | Places outbound multilingual voice calls to any mobile or landline, names medicines, checks dose intake & wellness, and posts call outcomes back via webhook. | **Planned** (not yet integrated) | Data shapes ready in `src/data/schedule.ts`, `src/data/dashboard.ts`, `src/data/history.ts`; language greetings previewed in `src/data/content.ts` |
| **Sarvam Brand Attribution** | Displays the official "Supported by sarvam" wordmark lockup on the landing page. | **Working** | `src/App.tsx` (`SupportedBySarvam`), `public/assets/sarvam-wordmark-dark.png` |

> *No backend webhook or Sarvam SDK calls exist in this repo yet.*

---

## Architecture (Target Flow)

The diagram below shows how the React frontend connects to Supabase and Sarvam Samvaad once the backend services are wired up.

```mermaid
flowchart LR
    F[Family Member] -->|Sets schedule & alerts| R[React + Vite Web App]
    R -->|Auth & CRUD with RLS| S[(Supabase Postgres)]
    S -->|Scheduled dose trigger| V[Sarvam Samvaad Voice Agent]
    V -->|Outbound phone call<br/>No smartphone needed| P[Elderly Parent]
    P -->|Spoken reply<br/>Taken / Feeling / Issue| V
    V -->|Call summary webhook| W[Webhook Handler]
    W -->|Stores dose log &<br/>past health context| S
    S -->|Live status & chart| D[Family Dashboard]
    S -->|Problem / no-answer| A[Family Alerts]
    D --> F
    A --> F
```

---

## Tech Stack

| Layer | Technology | Status in Repo |
| --- | --- | --- |
| Build & Dev | Vite `8.3`, TypeScript `7.0` | **Working** |
| UI Framework | React `19.0`, React Router `7.18` | **Working** |
| Styling | Tailwind CSS `4.3` (`@tailwindcss/vite`), Cabinet Grotesk + Inter | **Working** |
| Charts | Recharts `3.11` + EvilCharts (`src/components/evilcharts/`) | **Working** |
| Icons | Hugeicons (`@hugeicons/react`, `@hugeicons/core-free-icons`) | **Working** |
| Motion | Motion `15.0` (`motion/react`) | **Working** |
| Database & Auth | Supabase (Postgres + Row Level Security) | **Planned** (mock `snake_case` types in `src/data/`) |
| Voice Calling | Sarvam Samvaad | **Planned** |

---

## Local Setup

### Prerequisites

- **Node.js** 18+ (20+ recommended)
- **npm** (or Bun — `bun.lock` is also present)

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Copy environment template (optional for frontend preview)
cp .env.example .env

# 3. Start local dev server (runs on http://localhost:3000)
npm run dev

# 4. Type-check
npm run lint

# 5. Build for production
npm run build

# 6. Preview production build
npm run preview
```

### Environment Variables (`.env.example`)

These are the exact variables currently defined in [`.env.example`](./.env.example):

| Variable | Description |
| --- | --- |
| `APP_URL` | Hosted URL of the app (e.g., `https://yaadse.vercel.app`) for self-referential links and future callbacks. |

> **Note:** Never commit `.env` or real API keys. Production variables for **Supabase** and **Sarvam Samvaad** will be added to `.env.example` once those backend integrations are implemented.

---

## Privacy & Safety

- **Recipient consent:** Before live automated calls are enabled for any phone number, the family member setting up the schedule must confirm the elder knows about and consents to receiving reminder calls and sharing brief summaries with selected family contacts.
- **Row Level Security (planned):** Future Supabase tables (`elders`, `medicines`, `dose_logs`, `call_summaries`, `family_members`) are designed around `elder_id` ownership so Supabase RLS policies restrict access strictly to authorised family members.
- **Honest preview status:** The current app displays sample data in the browser and does not place real phone calls or store personal health records on a backend server.
- **Legal pages:** Drafts with clear pre-launch placeholders live at [`/privacy`](https://yaadse.vercel.app/privacy) and [`/terms`](https://yaadse.vercel.app/terms).
- **Not a medical device or emergency service:** YaadSe is a reminder and family check-in aid. It does not prescribe medicine, diagnose symptoms, or replace professional care. In an urgent medical situation, call local emergency services directly (for example, **112** in India).

---

## Roadmap

### Hackathon Sprint (Dec 25–30, 2026)

- [x] Mobile-first landing page with interactive call script demo & language preview
- [x] Family dashboard prototype (`/dashboard`, `/dashboard/schedule`, `/dashboard/history`, `/dashboard/family`)
- [x] Interactive EvilCharts weekly charts on landing and dashboard
- [x] Dedicated `/features`, `/how-it-works`, `/privacy`, and `/terms` pages
- [ ] Connect Supabase Auth, Postgres schema, and Row Level Security policies
- [ ] Wire Sarvam Samvaad outbound voice calls + call summary webhook handler
- [ ] Add past health-problem context retrieval before placing follow-up calls
- [ ] Record end-to-end demo video and capture real screenshots for this README

### Post-Hackathon

- [ ] Browser Web Push / WhatsApp / SMS alerts per family member preference
- [ ] Configurable retry windows, quiet hours, and travel-pause mode
- [ ] Caregiver notes and printable doctor-visit weekly summaries
- [ ] Replace pre-launch placeholders in Privacy Policy & Terms after legal review

---

## Team

| Name | Role | Links |
| --- | --- | --- |
| `TODO: Name` | `TODO: Role` | `TODO: GitHub / X / LinkedIn` |

---

<div align="center">
  <p><sub>YaadSe — Timely calls. Peace of mind. · <a href="https://yaadse.vercel.app">yaadse.vercel.app</a></sub></p>
</div>
