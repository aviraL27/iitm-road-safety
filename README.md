<p align="center">
  <img src="public/logo.svg" alt="Rah-Saathi Logo" width="380" />
</p>

# Rah-Saathi — Voice-First Road Crash Rescue & PM-RAHAT Helper

Built for the **IIT Madras Road Safety Innovation Challenge & Hackathon 2027**  
**Theme:** *Emergency Care that Saves Crash Victims*

**Rah-Saathi** helps panicked, low-literacy bystanders act correctly during the first **60 minutes (the Golden Hour)** after a road crash — with **zero login, zero typing, Hindi/English/Odia/Tamil support, and built-in offline resilience**.

---

## Why This Matters
- Road crash severity in India rose from **21.6 (2005) to 36.3 deaths per 100 accidents (2024)**, with **70.8% of deaths on rural roads** (MoRTH 2024).
- Bylaws and schemes already exist — **PM-RAHAT** (up to ₹1,50,000 cashless treatment for 7 days, mandatory 24–48 hr stabilization), **Rah-Veer** (Good Samaritan legal immunity + ₹25,000 Golden Hour reward), and **NHAI 1033** (10-min / 10-km ambulance mandate) — yet bystanders freeze, rush victims to clinics lacking trauma care, and don't know their rights.

---

## App Flow & Screenshots (Mobile-First)

| 1. Voice & Picture Intake (`/`) | 2. Out-Loud First Aid (`/aid`) | 3. Trauma Hospitals (`/hospitals`) | 4. PM-RAHAT Desk Pass (`/rights`) | 5. Authority Log (`/log`) |
| :---: | :---: | :---: | :---: | :---: |
| ![Home Intake](docs/screenshots/01-home.png) | ![First Aid](docs/screenshots/02-aid.png) | ![Hospitals](docs/screenshots/03-hospitals.png) | ![Desk Pass](docs/screenshots/04-rights.png) | ![Incident Log](docs/screenshots/05-log.png) |
| One-tap mic (Hindi/Hinglish/English), 4 zero-typing injury buttons, Odia/Tamil toggle & Online/Offline switch | Live 60-min Golden Hour timer, calm step-by-step Red Cross rules & read-aloud audio | Live OSM + OSRM trauma-ranked hospitals, specialty clinic filter, Navigate link & NHAI 1033 10-min SLA timer | ₹1.5L cashless desk notice, ₹25k Rah-Veer receipt, spoken refusal script, WhatsApp share & printable pass | Live Neon Postgres incident ledger for Road Safety Councils & NHAI |

---

## System Architecture

```mermaid
flowchart TD
    U["Bystander (Phone / PWA)"] -->|"Voice (Web Speech API) or 4 Injury Buttons"| UI["Next.js 15 App Router UI (/, /aid, /hospitals, /rights, /log)"]
    UI -->|"Connectivity Check"| SW{"Online or Offline?"}

    SW -->|"Online"| API["Next.js API Routes (/api/triage, /api/hospitals, /api/policies, /api/incidents)"]
    API --> A1["Agent 1: Intake & Triage (Groq openai/gpt-oss-120b + Zod)"]
    API --> A2["Agent 2: Road & Hospital Context (Nominatim + Overpass + OSRM)"]
    API --> A3["Agent 3: Rights & Handover (PM-RAHAT + Rah-Veer Generator)"]

    A1 -.->|"Fallback if API fails"| RB["Deterministic Rule-Based Triage"]
    A2 --> DB[("Neon Postgres + Prisma ORM")]
    A3 --> DB
    API --> UI

    SW -->|"Offline (0 Internet)"| OF["Cached PWA Pack: 8 Red Cross Rules + 17 Corridor Trauma Hospitals + Satellite GPS + tel:/sms:"]
    OF --> UI
```

---

## Online AI vs. Offline Resilience Flow

```mermaid
sequenceDiagram
    participant B as Bystander
    participant App as Rah-Saathi PWA
    participant AI as Groq Agent + OSM/OSRM
    participant DB as Neon Postgres

    B->>App: Tap mic & speak (or tap picture icon)
    App->>App: Read satellite GPS (works offline)
    alt Internet Available
        App->>AI: POST /api/triage (speech + GPS)
        AI-->>App: Structured injury JSON + NH/1033 check
        AI-->>App: Trauma-ranked hospitals + driving ETA
        AI->>DB: Save incident + Rah-Veer receipt (#RV-...)
        App-->>B: Read aloud steps + live map + PM-RAHAT desk pass
    else Zero Internet
        App->>App: Load 8 verified Lego-block first-aid rules
        App->>App: Compute Haversine distance to cached trauma list
        App-->>B: Spoken/icon steps + 1-tap tel:1033/108/112 + GPS SMS
    end
```

---

## Live 10-City Hospital Routing Benchmark

Tested live against `/api/hospitals` across 10 diverse Indian cities (with non-trauma specialty clinic filtering enabled):

| City | Source | #1 Returned Hospital | Distance | ETA (OSRM*) | Avg (Top 5) |
| :--- | :---: | :--- | ---: | ---: | ---: |
| Lucknow (UP) | `OSM_LIVE` | Metro Hospital and Trauma Centre | 6.4 km | 9 min | 4.36 km |
| Bhubaneswar (OD) | `OSM_LIVE` | SWARNA HOSPITAL | 0.6 km | 1 min | 2.24 km |
| Coimbatore (TN) | `OSM_LIVE` | Onecare Ortho Hospital | 1.8 km | 2 min | 2.94 km |
| Indore (MP) | `OSM_LIVE` | Dr. Waghmare Nursing Home | 0.9 km | 2 min | 2.00 km |
| Patna (BR) | `OSM_LIVE` | mediglobe multispecialty hospital | 3.3 km | 4 min | 2.80 km |
| Guwahati (AS) | `OSM_LIVE` | Critical Care Hospital | 1.0 km | 2 min | 3.70 km |
| Nagpur (MH) | `OSM_LIVE` | Mulik Hospital | 2.0 km | 3 min | 2.04 km |
| Surat (GJ) | `OSM_LIVE` | Ruhi General Hospital | 7.0 km | 9 min | 5.54 km |
| Kochi (KL) | `OSM_LIVE` | General Hospital Ernakulam | 7.0 km | 11 min | 5.58 km |
| Dehradun (UK) | `OSM_LIVE` | Astha Hospital | 4.6 km | 6 min | 2.66 km |

- **Live OSM hit rate:** **10 / 10 (100%)**
- **Average #1 hospital distance:** **3.46 km** (avg across top returned: **3.39 km**)
- *\*OSRM estimates do not include real-time traffic congestion.*

---

## Tech Stack
- **Frontend & Backend:** Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 + Framer Motion
- **Design System:** Civic Swiss hairline layout (`Instrument Sans`, `IBM Plex Mono`, `Noto Sans Devanagari`, `tabular-nums`, WCAG AA contrast)
- **Database:** Neon Postgres + Prisma ORM (`hospitals`, `first_aid_rules`, `policy_docs`, `incidents`, `rah_veer_receipts`)
- **AI Agent:** Groq API (`openai/gpt-oss-120b` free tier, native `fetch`) + Zod validation + rule-based fallback
- **Maps & Routing:** Leaflet + OpenStreetMap (Nominatim structured search + Overpass fallback) + OSRM driving ETA + free Google Maps `dir` deep-link
- **Voice & Offline:** Browser Web Speech API (STT/TTS) + PWA Service Worker + native `tel:` / `sms:` / `wa.me` links

---

## Setup & Run Locally

```bash
npm install
cp .env.example .env
# Add your Neon DATABASE_URL and Groq GROQ_API_KEY in .env
npx prisma db push
npm run db:seed
npm run dev
```

Open `http://localhost:3000`.  
*(The app also runs cleanly in **Offline / Rule-Based Fallback** mode if `.env` keys are omitted.)*

### API Endpoints
- `GET /api/health` — DB & Groq readiness check
- `POST /api/triage` — 3-agent intake, first-aid selection, hospital ranking & Neon DB logging
- `GET /api/hospitals?lat=<lat>&lng=<lng>` — Live trauma hospital lookup (returns `400` on missing/invalid coordinates)
- `GET /api/policies` — PM-RAHAT, Rah-Veer & NHAI 1033 grounded policy docs
- `GET /api/incidents` — Live Neon Postgres incident ledger & summary counts

---

## Honest Limitations & Deployment Plan
- **First-load offline limit:** A brand-new user cannot download a web app for the very first time in a zero-signal zone. Real-world rollout places **QR codes where signal exists** (toll plazas, petrol pumps, highway dhabas, RTOs) and embeds inside fleet/delivery apps so the ~3 MB PWA pack is pre-cached.
- **Uneven rural OSM tags:** Some rural facilities lack `emergency=yes` or phone numbers on OpenStreetMap; the UI labels confidence honestly and prompts callers to confirm ER availability.
- **No live traffic in OSRM:** Turn-by-turn navigation opens Google Maps via free `dir` deep-link for live traffic.
- **Not medical advice:** Provides universal Red Cross bystander stabilization reminders only — never diagnoses or prescribes medication.

## Credits & Public Data
- MoRTH *Road Accidents in India 2024* & PIB releases for **PM-RAHAT**, **Rah-Veer (Good Samaritan)**, and **NHAI 1033**.
- OpenStreetMap (Nominatim, Overpass API) and OSRM public routing.
- Indian Red Cross / First Aid Manual baseline stabilization rules.
