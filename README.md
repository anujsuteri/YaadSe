<div align="center">

<img src="./docs/banner.svg" alt="YaadSe — Timely calls. Peace of mind." width="100%" />

<h1>YaadSe</h1>

<p><strong>YaadSe tells you when your parents need to hear from you.</strong></p>

<p>
  <a href="https://yaadse.vercel.app"><img src="https://img.shields.io/badge/Live-yaadse.vercel.app-111111?style=flat-square&labelColor=EEEBE3" alt="Live site" /></a>
  <img src="https://img.shields.io/badge/Track-Call_Family_More-83BEF8?style=flat-square&labelColor=111111" alt="Track: Call Family More" />
  <img src="https://img.shields.io/badge/Sarvam_Hackathon-Dec_2026-FF7850?style=flat-square&labelColor=111111" alt="Sarvam Year-End Hackathon" />
</p>

<p>
  <a href="https://yaadse.vercel.app"><strong>Live</strong></a> ·
  <strong>Demo:</strong> <em>TODO</em> ·
  <a href="https://yaadse.vercel.app/dashboard"><strong>Dashboard</strong></a>
</p>

</div>

---

## What It Is

**YaadSe** is a voice medicine-reminder and family check-in app for adult children living away from elderly parents.

It does not replace family calls. Parents get a friendly phone call in their own language on any mobile or landline — no smartphone needed. YaadSe reminds them by medicine name, asks how they feel, and tells you when and why to pick up the phone yourself.

> This repository currently contains the interactive frontend prototype (built with sample data in the browser). Live outbound calling via **Sarvam Samvaad** and persistence via **Supabase** are planned next.

---

## How It Fits Together (Planned Backend)

```mermaid
flowchart LR
    F[Family] -->|Schedule & alerts| R[React App]
    R -->|CRUD + RLS| S[(Supabase)]
    S -->|Trigger| V[Sarvam Samvaad]
    V -->|Voice call| P[Parent]
    P -->|Spoken reply| V
    V -->|Webhook| S
    S -->|Call prompt| F
```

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

`.env.example`: `APP_URL` (e.g. `https://yaadse.vercel.app`). Never commit secrets.

---

## Safety & Privacy

- **Consent first:** Parents must know about and agree to reminder calls before live calls are enabled.
- **Not medical or emergency care:** YaadSe is a reminder and check-in aid. In an emergency, call **112** (India).
- **Legal drafts:** [`/privacy`](https://yaadse.vercel.app/privacy) · [`/terms`](https://yaadse.vercel.app/terms)

---

## Team

**Anuj Suteri** — [GitHub](https://github.com/anujsuteri) · [X](https://x.com/anujsuteri)

