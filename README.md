# Mandli — AI-Powered Voice-First Business OS for Indian SMBs

Mandli is a voice-first, hybrid online/offline business management prototype built for Indian kirana stores, vegetable vendors, tailors, small retailers, and low-literacy merchants. Shopkeepers manage daily sales, purchases, expenses, customer credit (*udhaar*), repayments, movement-based inventory, incoming UPI payments, and business queries simply by speaking naturally in **Telugu**, **Hindi**, **English**, or code-switched phrases—while switching the interface across all **22 Eighth Schedule Indian languages + English (23 languages)**.

**Core Product Loop:**  
`Speak → Understand → Validate → Read Back Aloud → Voice/Tap Confirm → Deterministic Ledger → Fast Audio Response`

---

## Key Capabilities by Implementation Status

### Implemented (Working End-to-End)
- **Spotlighted Core End-to-End Flow (`Home` -> `/simple` -> `Confirm` -> `Receipt`):** Landing Hero leads directly into **Demo Core Flow (Speak → Save)** with a **4-step live pipeline indicator** (`1. Speak` → `2. Read Back` → `3. Confirm` → `4. Saved & Receipt`) inside Zero-Reading Counter Mode (`/simple`), while the desktop top navigation highlights 5 core tabs (`Home`, `Voice Counter`, `Ledger`, `Udhaar`, `Stock`) and tucks supporting screens cleanly under a **More Modules** dropdown (`Voice Desk`, `UPI Soundbox`, `Customers`, `Group Buy`, `Reports`, `Settings`).
- **Zero-Reading Simple Counter Mode (`/simple`) & Guided Voice+Text Setup:** First-time setup speaks aloud while showing large visual choices simultaneously (Language → Store Type → UPI Soundbox → Live Practice) so non-reading users never get lost. All 3 active prototype languages (**Telugu, Hindi, English**) have equal end-to-end voice & readback parity, with **no user-facing API key or technical setup clutter** (all infrastructure is managed invisibly in the background in the production app).
- **100% Native 23-Language UI, Domain Items & Instant Output Switch:** Every user can pick from all 22 Eighth Schedule Indian languages plus English right from the top bar, Home quick-strip, Guided Setup, or Settings (`frontend/src/i18n/` + `domainTranslations.ts`), genuinely translating all 11 screens & modals, 7-day chart weekdays, categories, receipts, and stocked catalog items in native phrasing (including RTL support for `ur-IN`, `ks-IN`, `sd-IN`) plus optional dynamic Gemini translation (`POST /api/v1/i18n/translate`), aligned with `/api/v1/languages` (`ui_translation="implemented"`). Active voice input and spoken/text output switch instantaneously across **Telugu (`te-IN`)**, **Hindi (`hi-IN`)**, and **English (`en-IN`)**.
- **User-Intention-Based Intuitive Voice Guide, Gesture Unlock & Debounce (`IntentionContext` + `TtsService`):** Switching screens surfaces an Intention Strip in the active UI language and speaks live shop insights aloud. First-load speech safely waits for the first user gesture (`unlockAudioContext` + `registerAudioUnlockListener`) to satisfy browser autoplay rules, and rapid tab hops are `180ms`-debounced so cloud TTS quota is never wasted.
- **Isolated Per-Session Demo Workspaces (`sandbox-*`):** Each browser gets an automatically provisioned isolated `sandbox-<id>` shop workspace backed by thread-safe lazy cloning (`_SANDBOX_SEED_LOCK`), so concurrent evaluators testing a shared Render + Neon live link never overwrite one another's balances or transactions.
- **Low-Latency Fast Voice Processing:**
  - Deterministic local multilingual rule parser runs first in `<5ms` (zero cloud wait for standard transactions).
  - Pre-checked TTS capabilities eliminate wasted network round-trips when cloud keys aren't set (`0ms` fallback to browser `speechSynthesis` at brisk `1.08x` counter rate).
  - Optional ElevenLabs TTS uses `eleven_flash_v2_5` (`optimize_streaming_latency=4` for EN/HI) and `eleven_v3` (Telugu) plus dual server-side LRU & client-side MP3 audio caching so repeated counter confirmations respond instantaneously.
- **Self-Learning Shop Dialect Memory (`ShopDialectAlias`):** Automatically learns local slang and dialect mappings from user edits or spoken teaching (e.g., *"Remember sanna biyyam means Sona Masoori Rice"*, *"Set rice price to 65 rupees"*).
- **Simple UPI ID Sound Outbox & Payment-App Collaboration (`/payments`):** Shopkeepers simply enter their existing UPI ID (`yourshop@ybl`, etc.) from **any payment app they already use** (`PhonePe`, `Google Pay`, `Paytm`, `BHIM`). Demonstrates partner payment-received notifications / webhook alerts announcing incoming credits aloud in the shopkeeper's language and matching payers automatically to pending *udhaar* balances—saving shops from separate hardware soundboxes.
- **Responsive Dual Experience & Stitch Kirana Parchment UI (`mandli_system`):** Built around high-contrast Forest Green (`#04432f`), Kirana Parchment (`#f2fcf2` / `#ffffff`), and Terracotta Udhaar (`#BD704E`) design tokens with `Manrope` + `Noto Sans` typography. Features a clean horizontal website navbar on desktop (with 7-day Cash & Udhaar flow chart, side audit inspection panels, customer statement viewer, and wholesale slab comparisons), transforming seamlessly into a one-thumb mobile app shell with a fixed 6-tab bottom bar (`Home`, raised circular `Speak Now` FAB, `Ledger`, `Udhaar`, `Stock`, `UPI`) and deep-green (`#173C30`) menu drawer on phones. Header shows only the `Mandli` wordmark across both web and mobile so navigation stays spacious, keeping Shop Profile inside Settings.
- **Customer Digital WhatsApp Receipts, Quick Udhaar Collection & Stock Onboarding:** Shopkeepers can open a branded Digital Bill Receipt for any sale, repayment, or customer *udhaar* balance (`CustomerReceiptModal`) to share over WhatsApp, copy text, hear aloud in their voice language, or print/save as PDF; collect full/partial *udhaar* via Cash or UPI right from `/udhaar`; and add new stock items directly via `POST /api/v1/items` in `/inventory`.
- **Zero-Key Out-of-the-Box Startup:** Starts cleanly with `docker compose up --build` (or local dev commands) with **no `.env` file and no secret API keys required**. The UI stays clean and shopkeeper-focused while technical architecture and setup details remain documented here and in `.env.example`.
- **Priority-Aligned Multi-API & Single ElevenLabs Key Architecture (`.env.example` keeps only 3 clean optional keys):**
  - **`ELEVENLABS_API_KEY` (1 Unified Voice Key):** Enables EN/HI TTS (`eleven_flash_v2_5`), Telugu TTS (`eleven_v3`), and Telugu-first Indic STT (`scribe_v1`, with Groq Whisper backup).
  - **`GROQ_API_KEY` (Speed-First Counter Priority):** Prioritized for real-time English/Hindi STT (`whisper-large-v3-turbo`) and fast messy-speech intent extraction (`llama-3.3-70b-versatile` via `fast_llm_chain`), falling back to Gemini.
  - **`GEMINI_API_KEY` (23-Language Reasoning & Translation Priority):** Prioritized for contextual 23-language dynamic translation (`gemini-2.5-flash` via `translation_llm_chain` on `POST /api/v1/i18n/translate`) and backup structured extraction. Root `.env` and `backend/.env` both load automatically, and `docker-compose.yml` forwards all optional keys cleanly.
- **Voice Ledger (`P0-1`), Inventory (`P0-2`), Udhaar (`P0-3`), Spoken Queries (`P0-4`), Daily Summary & Export (`P1-1`, `P2-1`):**
  - Integer **paise** & `Decimal` financial arithmetic (`₹850 = 85000 paise`).
  - Immutable transactions with reversal-linked revisions (`TransactionRevision`).
  - SHA-256 canonical payload idempotency (`409 OPERATION_ID_REUSED` on conflict).
  - FIFO oldest-unpaid debtor tie-breaking and manual-approval-only payment reminders (`never auto-sent`).
  - Consent-gated business summary export (`"Not a credit score."`).
  - Offline IndexedDB v2 operation queue (`/api/v1/sync/batch`) + cached `offline_catalog` (synced customer names, item unit prices, and `ShopDialectAlias` mappings so offline entries compute quantities & dialect names deterministically) active on both **Voice Counter** and **Voice Desk**, plus salted HMAC-SHA256 Phone + OTP challenge/verification endpoints (`/api/v1/auth/request-otp`, `/api/v1/auth/verify-otp`).
- **Cross-Platform Mobile & PWA Package ([mobile-app/](mobile-app/)):** Capacitor 8 + Vite PWA project synced automatically from `frontend/src` and Stitch `mandli_system` tokens (`npm run cap:sync`), providing generated native Android (`mobile-app/android/` with audio, coarse location, notification, vibrate permissions), iOS (`mobile-app/ios/`), and offline Service Worker PWA targets alongside responsive web deployment.

### Simulated (Clearly Labelled)
- **30-Day Kirana Demo History:** 15 customers, 40 products, 2 suppliers, and 30 days of reconciled historical records generated on initial startup (`Simulated` badges + `Reset Sample Data` button in Settings).
- **Cooperative Group Buying (`P1-2`):** 20 simulated nearby shops, 2 simulated wholesalers, wholesale slab quotes, pooled demand vs. individual cost comparison, and mock individual participation approvals. Never places a real order.
- **User-Focused Prototype UI:** All prototype simulation labels, technical feature explanations, bank-detail inputs, and API-key diagnostics are kept out of shopkeeper screens and documented strictly here and in `docs/` so the app feels clean and ready for real store owners.
- **UPI Sound Outbox Demo Alerts:** Uses a simple UPI ID input (no bank account/IFSC forms) with incoming alert previews; production deployment uses authorized partner payment-received notifications/webhooks from UPI apps.

### Planned (Finale & Production Roadmap)
- Native Android & iOS apps (React Native + local SQLite + PostgreSQL central sync).
- Compact, single-language quantized on-device offline speech packages (`sherpa-onnx`, `Vosk`, `whisper.cpp`) behind `SpeechRecognitionProvider`.
- Pursuing an official commercial licensing/subscription partnership with **Wispr Flow** for online API dictation and compact per-language mobile local packages (online API when connected, local package when offline).
- Validated voice recognition & regional TTS expansion across all 22 Eighth Schedule Indian languages plus opt-in regional dialect fine-tuning.

---

## Architecture & Master Plan

- [docs/APP_MASTER_PLAN.md](docs/APP_MASTER_PLAN.md) — Background-managed zero-key mobile strategy, Wispr Flow commercial model collaboration plan, simple UPI ID + payment-app notification collaboration, dialect self-learning, and monetization model.
- [docs/COMPLETE_APP_BUILD_ARCHITECTURE.md](docs/COMPLETE_APP_BUILD_ARCHITECTURE.md) — First-launch installation flow, voice-explained OS permission popups, Phone + auto-read OTP onboarding, and system diagrams.
- [docs/UI_UX_COMPLETE_WORKFLOW.md](docs/UI_UX_COMPLETE_WORKFLOW.md) — Complete screen-by-screen UI/UX workflow mapped to exact backend APIs across Desktop Website and Mobile App views.
- [docs/DEPLOYMENT_NEON_RENDER_NETLIFY.md](docs/DEPLOYMENT_NEON_RENDER_NETLIFY.md) — Step-by-step cloud deployment guide using **Neon PostgreSQL**, **Render** ([render.yaml](render.yaml)), and **Netlify** ([netlify.toml](netlify.toml)).

- **Frontend (`frontend/`):** React 18, TypeScript, Vite, Tailwind CSS (`Manrope` + `Noto Sans`, Stitch `mandli_system` Forest Green / Parchment / Terracotta tokens), React Router, Lucide Icons, 23-language localization (`src/i18n/translations.ts`), `CustomerReceiptModal`, `GuidedSetupModal`, IndexedDB offline queue, Web Audio earcons, `SpeechRecognitionProvider`, and cached `TtsService`.
- **Cross-Platform App (`mobile-app/`):** Capacitor 8 wrapper synced cleanly from `frontend/src` via `npm run sync:source`, outputting Android Gradle (`mobile-app/android/`), iOS (`mobile-app/ios/`), and Service Worker PWA (`mobile-app/dist/`).
- **Backend (`backend/`):** Python, FastAPI, Pydantic v2, SQLAlchemy 2, SQLite (local/tests, WAL mode + foreign keys enforced) and **Neon Serverless PostgreSQL** (`psycopg[binary]`, `sslmode=require`, `pool_pre_ping=True`, `pool_recycle=280`).
- **Separation of Concerns:**
  - `app/models/` — **18** SQLAlchemy 2 entities (`ExactDecimal`, integer paise constraints, `ShopDialectAlias`, `PaymentAccount`, `IncomingPaymentEvent`, `OtpChallenge`, `ShopAuthSession`).
  - `app/services/` — Deterministic financial calculations, idempotency guard, ledger reconciliation, spoken query & briefing engine, safe reminders, group-buying simulation, dialect learning, payment webhooks, and low-latency voice gateway.
  - `app/voice/` — 23-language registry, deterministic multilingual rule parser, provider-independent `extract(utterance, business_config, context)` AI gateway (Groq / Gemini / OpenAI optional), and confirmation-bound state machine.
  - `app/api/v1/` — Modular FastAPI routers.

---

## Quick Start with Docker (One Command)

Mandli starts out-of-the-box **without creating a `.env` file and without any secret API keys**:

```bash
docker compose up --build
```

Then open **http://localhost:3000** in your browser.

> Optional: Copy `.env.example` to `.env` only if you want to enable optional ElevenLabs voice (`ELEVENLABS_API_KEY`), Groq fast counter extraction/STT (`GROQ_API_KEY`), Gemini 23-language translation/reasoning (`GEMINI_API_KEY`), or cloud **Neon PostgreSQL** (`DATABASE_URL`).

---

## Cloud Deployment (Neon PostgreSQL + Render + Netlify)

Ready-to-deploy production configs are included in the repository root:
- **Neon PostgreSQL:** Automatic `postgresql+psycopg://` normalization, TLS `sslmode=require`, and serverless pooling (`pool_pre_ping=True`, `pool_recycle=280`) via `DATABASE_URL` (falls back cleanly to SQLite locally).
- **Render (Backend):** [render.yaml](render.yaml) configures Python `3.12.8`, `pip install -r requirements.txt`, `uvicorn app.main:app`, health check `/api/v1/health`, and `CORS_ORIGIN_REGEX` for `*.netlify.app`.
- **Netlify (Frontend):** [netlify.toml](netlify.toml) + `VITE_API_BASE_URL` ([frontend/.env.example](frontend/.env.example)) configures `frontend` Vite builds and SPA fallback routing.
- See [docs/DEPLOYMENT_NEON_RENDER_NETLIFY.md](docs/DEPLOYMENT_NEON_RENDER_NETLIFY.md) for the full 3-step deployment walkthrough.

---

## Local Development (Without Docker)

### 1. Backend (FastAPI + SQLite)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev -- --port 3000
```

Open **http://localhost:3000** (Vite proxies `/api/*` requests to `http://127.0.0.1:8000`).

---

## Running Automated Tests

### Backend Acceptance & Financial Integrity Tests (26 Tests)
```bash
cd backend
.venv/Scripts/python -m pytest tests -v   # or: pytest tests -v
```

### Frontend Typecheck, Production Build & Browser E2E Core Flow
```bash
cd frontend
npm run build
npm run test:e2e   # runs headless Playwright core flow against http://localhost:3000
```

---

## Three-Minute Demo Script

1. **Open Mandli (`http://localhost:3000`):** Show the Desktop Website layout, the **23-Language quick switcher** (switch temporarily to Tamil/Hindi/Urdu to prove 22 scheduled languages + English UI translation works immediately), then switch to English/Telugu/Hindi for voice.
2. **Hear Today's Hisaab:** Click **Hear Hisaab** on Home to play the spoken daily briefing in under 15 seconds.
3. **Zero-Reading Voice Counter (`/simple`):** Switch to **Voice Counter**, speak (or tap) `"Ramesh took 850 rupees of groceries on credit."`, review the color-coded Story Tile confirmation, and confirm (`👍 Yes · Save`).
4. **Multilingual & Fast Dialect Learning:** Speak or enter `"రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను."` (Telugu) or `"रमेश ने 850 रुपये का सामान उधार लिया।"` (Hindi), then teach Mandli a local dialect word (`"Remember sanna biyyam means Sona Masoori Rice."`) and use `"sanna biyyam"` right away.
5. **Purchase + Voice Correction + Revision Trail:** In **Voice Desk**, enter `"Add 3 bags of rice at 900 each."` (₹2,700), confirm, then enter `"Actually it was four bags."` (₹3,600) and open **Ledger** to show original history preserved alongside its revision audit record.
6. **Smart UPI Soundbox (`/payments`):** Click `+ Simulate PhonePe: ₹500 (Ramesh)` — show the instant spoken Soundbox alert and click **Apply to Ramesh's Udhaar**.
7. **Udhaar & Safe Reminders (`/udhaar`):** Show ranked overdue balances, approve a draft reminder, and preview `"Play Voice Note"` (never auto-sent).
8. **Group Buying (`/group-buying`) & Mobile App View:** Inspect the 20 simulated nearby shops + wholesale savings comparison, then resize to mobile (`390px`) to show the responsive bottom-bar mobile app experience.

---

## Known Limitations

- **Voice Recognition Language Scope:** Live voice recognition and spoken extraction are validated in **English (`en-IN`), Hindi (`hi-IN`), and Telugu (`te-IN`)**. The other 20 scheduled Indian languages translate the app UI cleanly and clearly indicate that voice recognition is planned.
- **Browser Speech & Offline STT:** Browser `SpeechRecognition` works best in Chromium browsers online; true on-device offline STT (`whisper.cpp` / `Vosk` / `sherpa-onnx`) is designed for native mobile finale builds behind `SpeechRecognitionProvider` and is unavailable in a standard browser. Offline browser entries queue safely in IndexedDB.
- **TTS Availability:** When `ELEVENLABS_API_KEY` is unset, browser `speechSynthesis` is used and falls back cleanly to visible text if an OS voice is absent. Setting one `ELEVENLABS_API_KEY` enables cloud TTS across English, Hindi (`eleven_flash_v2_5`), and Telugu (`eleven_v3`).
- **Simulated Data & Sandbox Integrations:** The 30-day shop history, 20-shop cooperative buying pool, and UPI Soundbox webhooks are simulated prototype sandboxes.
