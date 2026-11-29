# Mandli — Voice-First Business OS for Indian SMBs

**Mandli** is a multilingual, voice-first business operating system built for India's neighborhood kirana stores, vegetable vendors, tailors, and micro-merchants. Shopkeepers record daily sales, purchases, expenses, customer credit (*udhaar*), repayments, stock movements, and UPI payments—or ask natural questions about their business—simply by speaking in **English**, **Hindi**, or **Telugu** while navigating an interface localized across **all 22 Eighth Schedule Indian languages + English (23 languages)**.

> **Core Product Loop:**  
> `Speak → Understand → Validate → Read Back Aloud → Voice/Tap Confirm → Deterministic Integer-Paise Ledger → Fast Audio Response`

---

## 1. Vision, Mission & Founding Thesis

- **Vision:** Every neighborhood shop in India runs with institutional-grade financial clarity—credit tracking, inventory visibility, supplier bargaining power, and verifiable cash-flow history—through natural conversation in the owner's mother tongue.
- **Mission:** Eliminate literacy, typing, English-jargon, and form-navigation barriers from everyday micro-commerce without ever trusting unguarded AI arithmetic with shopkeeper money.
- **Zero-Exposure Principle:** Merchants should never see API keys, model names, server endpoints, or accounting boilerplate. Setup speaks aloud while showing large visual cards, auto-detects regional language via approximate location, and handles voice, caching, and offline queueing invisibly underneath.

---

## 2. Core Problem & Business Impact

1. **Lost *Udhaar* & Paper Fatigue:** Small retailers lose working capital to unrecorded or disputed credit entries in paper *khatas* while juggling weighed items and cash at busy counters.
2. **Reading & Language Barrier:** Conventional billing apps force owners through English menus, multi-field forms, and complex SKU lists.
3. **Expensive Hardware Lock-In:** Separate payment soundboxes cost ₹100–₹150/month per device while remaining completely disconnected from ledger bookkeeping and credit recovery.
4. **Enterprise Financial Accuracy Without Complexity:**
   - **Measured Operational Value:** Replaces multi-step manual entry with sub-10-second spoken logging (`15s` *Hisaab* daily audio briefings), preserves immutable reversal-linked audit records, prevents oversold/under-stocked staples, and builds consent-gated financial history (`"Not a credit score"`) usable for formal working capital.

---

## 3. Product Architecture & Tech Stack

Mandli operates as one unified monorepo powering a hosted Web SaaS (`Netlify`), a native cross-platform Mobile App (`Flutter`), and a deterministic FastAPI + PostgreSQL core (`Render` + `Neon`).

```text
+-------------------------------------------------------------------------+
| Client Surfaces (Web React SPA + Native Flutter Android/iOS/Tablet App) |
| - 23 Indian Language UI Packs (single-source TS -> Flutter JSON export) |
| - Single-Speaker Audio Output Bus (sequence lock + ElevenLabs / OS TTS) |
| - Hands-Free VAD Mic + Voice "Close" + Offline Queue (IndexedDB/SQLite) |
+------------------------------------+------------------------------------+
                                     | HTTPS JSON / REST (/api/v1/*)
+------------------------------------v------------------------------------+
| FastAPI Application Layer (backend/)                                    |
| - Rule Parser (<5ms deterministic) -> Fast LLM Extractor (Groq/Gemini)  |
| - Grounded Live Shop QA Engine (last sale, yesterday, customer/item QA) |
| - Spoken Speech Normalizer ("₹9,200" -> "9200 rupees", unit expansion)  |
| - Deterministic Decimal Integer-Paise Ledger + SHA-256 Idempotency      |
+------------------------------------+------------------------------------+
                                     | SQLAlchemy 2 (psycopg + SSL pooling)
+------------------------------------v------------------------------------+
| Database Layer (Neon Serverless PostgreSQL / Local SQLite WAL)          |
| - 18 normalized relational tables + per-session sandbox-* isolation     |
+-------------------------------------------------------------------------+
```

### Stack Breakdown

| Layer | Technology & Purpose | Location |
| :--- | :--- | :--- |
| **Web Frontend** | React 18, TypeScript, Vite, Tailwind CSS, IndexedDB v2 (`offlineSync.ts`), Stitch Fintech tokens | [`frontend/`](frontend/) |
| **Native Mobile** | **Flutter `3.50` + Dart `3.14`**, Riverpod 3, GoRouter, Dio, `sqflite`, `record` VAD, `just_audio`, `flutter_tts`, `printing`/`pdf` (`com.mandli.businessos`) | [`mobile-app/`](mobile-app/) |
| **Single-Source i18n** | 23 Indian language packs (`158` UI keys + domain tables + India GPS boxes) synced from TS to JSON via `export_i18n_json.mjs` | [`frontend/src/i18n/`](frontend/src/i18n/) → [`mobile-app/assets/i18n/`](mobile-app/assets/i18n/) |
| **Backend API** | Python 3.12, FastAPI, Pydantic v2, SQLAlchemy 2, Alembic-ready models across 18 entities | [`backend/`](backend/) |
| **Database** | Neon Serverless PostgreSQL (`postgresql+psycopg`, `sslmode=require`) in production; SQLite WAL locally | [`backend/app/core/database.py`](backend/app/core/database.py) |
| **Cloud Voice & AI** | 3 optional keys: `ELEVENLABS_API_KEY` (`eleven_flash_v2_5` EN/HI, `eleven_v3` Telugu, `scribe_v1` STT), `GROQ_API_KEY` (`whisper-large-v3-turbo` STT + `qwen/qwen3.8-27b` fast extraction/QA), `GEMINI_API_KEY` (23-lang translation + backup QA) | [`backend/app/services/`](backend/app/services/) |
| **Business Configs** | Pluggable shop verticals (`kirana.yaml`, `tailor.yaml`) driving catalog defaults and aliases | [`config/business_types/`](config/business_types/) |

---

## 4. Key Implemented Capabilities

1. **Spotlighted Core Voice Billing (`Home` → `Voice Counter` → `Confirm` → `Receipt`):**
   - Guided 4-step pipeline (`1. Speak` → `2. Read Back` → `3. Confirm` → `4. Saved & Receipt`) with hands-free VAD auto-silence detection, multilingual spoken `"Close"` commands (`"Close"`, `"बंद करो"`, `"క్లోజ్ చెయ్యి"`, `"ఆపు"`), and a dedicated **Close Voice** control.
   - Single-speaker sequence lock (`speechSeq` + `CancelToken`) prevents overlapping intention briefings and button readbacks.
   - Spoken currency & numeral sanitizer (`₹9,200` → `"9200 rupees"`, never `"9 200"`, plus unit expansion `kg` → `kilograms`, `l` → `litres`).
2. **Intelligent Grounded Shop Q&A (`query_last_transaction` + `query_general`):**
   - Handles both structured queries (*"Who owes me the most?"*, *"What is low on stock?"*) and open-ended / context-light questions (*"What is the last transaction sale that we did?"*, *"How much did we sell yesterday?"*, *"Sugar price?"*, *"Ramesh"*) strictly grounded in live PostgreSQL/SQLite records—never misclassifying questions into fake transactions and never hallucinating numbers.
3. **23-Language UI & Location-Aware Setup:**
   - Complete native translation across English + all 22 Eighth Schedule Indian languages (including RTL support for Urdu/Kashmiri/Sindhi) paired with privacy-preserving offline India GPS state-to-language detection.
4. **Deterministic Financial Safety:**
   - Strictly integer **paise** (`Decimal`) accounting; zero LLM financial math; immutable audit history with linked reversals (`TransactionRevision`); FIFO overdue debtor ranking; manual-approval-only reminder drafts (`never auto-sent`); SHA-256 idempotency (`409` on key conflicts).
5. **Simple UPI ID Sound Outbox (`/payments`) & Digital WhatsApp Receipts:**
   - Shopkeepers paste only their existing UPI ID (`@ybl`, `@okicici`, `@paytm`) and hear live payment alerts read aloud in their language, match payments against pending *udhaar*, and share/print 80mm thermal PDF receipts.

---

## 5. Strategic Plans & Collaborations

### Product & Ecosystem Collaborations
- **Wispr Flow Partnership Plan:** Pursuing an official commercial licensing / model subscription agreement to route high-accuracy multilingual Indian dictation online via Wispr Flow API and package compact quantized per-language mobile packages offline—while remaining 100% independent today via `SpeechRecognitionProvider` (ElevenLabs Scribe, Groq Whisper, Web Speech API, and OS/Wispr dictation input compatibility).
- **Payment App & UPI Ecosystem Collaboration:** Integrating authorized payment-received webhooks/notifications with UPI apps (PhonePe, Google Pay, Paytm, BHIM) paired with opt-in Android `NotificationListenerService` filtering—turning any smartphone speaker into a bookkeeping-connected Sound Outbox at ₹0 extra hardware cost.
- **Cooperative Wholesale Mandis & Consent-Gated Credit Partners:** Pooled 20+ merchant restock slabs + verified cash-flow activity exports (*"Not a credit score"*) with partner NBFCs.

### Monetization Plan (Core Voice Ledger Free Forever)
1. **Cooperative Group Buying Commission (1–3% B2B Take Rate):** Wholesalers pay a fulfillment fee on pooled shop orders only when participating merchants save below single-shop rates.
2. **Mandli Pro + Built-In Smart Soundbox (₹99–₹199/month):** Multi-staff sync, CA/tax exports, regional voice reminders, and Smart UPI Soundbox readbacks (replacing standalone soundbox rentals).
3. **Consent-Gated Credit Origination Fees:** Partner NBFC referral revenue on merchant-approved cash-flow trails.
4. **Anonymized Hyperlocal Velocity Analytics:** Aggregated neighborhood stock insights for distributors and FMCG suppliers.

### Planning Documents Index
- [docs/APP_MASTER_PLAN.md](docs/APP_MASTER_PLAN.md) — Product philosophy, guided onboarding, language depth strategy, collaborations, and monetization.
- [docs/COMPLETE_APP_BUILD_ARCHITECTURE.md](docs/COMPLETE_APP_BUILD_ARCHITECTURE.md) — First-launch flow, OS permission sequence, Phone + OTP auth, and system architecture.
- [docs/UI_UX_COMPLETE_WORKFLOW.md](docs/UI_UX_COMPLETE_WORKFLOW.md) — Screen-by-screen UI/UX flows mapped to backend REST APIs across Flutter Mobile and Desktop Web.
- [docs/DEPLOYMENT_NEON_RENDER_NETLIFY.md](docs/DEPLOYMENT_NEON_RENDER_NETLIFY.md) — Cloud setup for Neon PostgreSQL, Render, and Netlify.
- [docs/PITCH_DECK.md](docs/PITCH_DECK.md) — Full presentation & investor narrative.
- [mobile-app/FLUTTER_MIGRATION_PLAN.md](mobile-app/FLUTTER_MIGRATION_PLAN.md) — Flutter/Dart architecture blueprint and Phase 3 hardware roadmap (`NotificationListenerService`, ESC/POS Bluetooth printing, `sherpa-onnx` offline STT).

---

## 6. Automated Mobile Releases (`mobile-latest`)

Every update to [`mobile-app/`](mobile-app/) or [`frontend/src/i18n/`](frontend/src/i18n/) on `main` triggers [`.github/workflows/build-android-apk.yml`](.github/workflows/build-android-apk.yml):
1. Syncs single-source 23-language JSON assets (`export_i18n_json.mjs`).
2. Runs `flutter analyze` and `flutter test`.
3. Deletes stale local `*.apk` files and builds `mandli-mobile-latest.apk`.
4. Deletes prior GitHub Actions APK artifacts and replaces the single rolling GitHub Release ([`mobile-latest`](https://github.com/yynvr1408/mandli/releases/tag/mobile-latest)).

---

## 7. Quick Start & Automated Testing

### Docker (Zero-Key Quickstart)
```bash
docker compose up --build
```
Open **http://localhost:3000**. No `.env` or secret keys are required; deterministic rules and browser/device voices operate out of the box.

### Local Backend (`backend/`)
```bash
cd backend
python -m venv .venv
.venv/Scripts/activate   # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
.venv/Scripts/python -m pytest tests -v
```

### Local Web Frontend (`frontend/`)
```bash
cd frontend
npm install
npm run dev -- --port 3000
npm run build
```

### Local Flutter Mobile (`mobile-app/`)
```bash
node mobile-app/scripts/export_i18n_json.mjs
cd mobile-app
flutter pub get
flutter analyze
flutter test
# Clean local APK build (deletes prior local APKs first):
powershell -ExecutionPolicy Bypass -File scripts/build_apk_clean.ps1
```
