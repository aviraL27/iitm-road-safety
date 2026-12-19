# Rah-Saathi — Voice-First Road Crash Rescue & PM-RAHAT Helper

Built for the **IIT Madras Road Safety Innovation Challenge & Hackathon 2027**  
**Theme:** Emergency Care that Saves Crash Victims

## The Problem
- Road crash severity in India rose from **21.6 to 36.3 deaths per 100 accidents** (MoRTH 2024), with **70.8% of deaths on rural roads**.
- In the **Golden Hour** (first 60 minutes), bystanders freeze due to fear of police/hospital bills, rush victims to clinics lacking trauma care, and are unaware of **PM-RAHAT** (₹1.5L cashless treatment) and **Rah-Veer** (₹25,000 Good Samaritan reward & legal immunity).

## What Rah-Saathi Does
1. **One-Tap Voice Intake (Online AI):** Giant mic button for Hindi, Hinglish, or English speech (Web Speech API) — no login, no typing.
2. **4-Button Picture Fallback (Offline / Noisy Highways):** Zero-literacy icons (*Bleeding*, *Unconscious*, *Helmet On*, *Trapped/Car*) backed by **8 universal Red Cross first-aid rules** that never hallucinate.
3. **3-Agent AI Pipeline (Groq Free Tier):**
   - **Intake & Triage Agent** (`src/lib/agents/triageAgent.ts`): Converts messy speech into validated structured injury JSON (with deterministic fallback when API key is missing/offline).
   - **First-Aid Voice Agent**: Orders verified rules and speaks one calm step at a time.
   - **Hospital & Rights Agent** (`src/lib/geo.ts`, `src/lib/agents/rightsAgent.ts`): Detects National Highways (NH → highlights **1033**), pulls live trauma hospitals from **OpenStreetMap Overpass API**, computes driving ETA via **OSRM**, and generates the **PM-RAHAT / Rah-Veer desk card** & ER brief.
4. **Zero-Cost Maps & Navigation:** Leaflet + OpenStreetMap + free Google Maps turn-by-turn deep-link (`maps/dir/?api=1`).
5. **No-Internet Resilience:** PWA Service Worker caches the app shell, 8 first-aid rules, PM-RAHAT/Rah-Veer cards, and corridor hospital coordinates. Uses satellite GPS + native `tel:1033 / 108 / 112` and pre-filled `sms:` links.

## Tech Stack
- **Framework:** Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 + Framer Motion
- **Database:** Neon Postgres + Prisma ORM (`hospitals`, `first_aid_rules`, `policy_docs`, `incidents`, `rah_veer_receipts`)
- **AI:** Groq SDK (`llama-3.3-70b-versatile` free tier) + Zod validation
- **Geo:** Leaflet, OpenStreetMap Overpass API, OSRM, Nominatim
- **Voice & Offline:** Browser Web Speech API + PWA Service Worker

## Setup & Run Locally
```bash
npm install
cp .env.example .env
# Add your Neon DATABASE_URL and GROQ_API_KEY in .env
npx prisma db push
npm run db:seed
npm run dev
```

Open `http://localhost:3000`. The app also runs cleanly in **Offline / Rule-Based Fallback** mode if `.env` keys are omitted.

## Honest Limitations
- A brand-new user cannot load a web app for the very first time in a zero-signal zone; real-world rollout places QR codes at toll plazas, petrol pumps, and dhabas where signal exists so the ~3 MB PWA pack is cached beforehand.
- OpenStreetMap hospital `emergency=yes` / trauma tags are uneven in rural India; the UI explicitly labels confidence and advises calling ahead.
- Not a medical diagnostic tool — provides universal bystander stabilization reminders only.

## Credits & Public Data
- MoRTH *Road Accidents in India 2024* & PIB releases for **PM-RAHAT**, **Rah-Veer**, and **NHAI 1033** rules.
- OpenStreetMap Overpass API, Nominatim, and OSRM public routing.
- Indian Red Cross / First Aid Manual baseline stabilization rules.
