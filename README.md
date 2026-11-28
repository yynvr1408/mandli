# Mandli — AI-Powered Voice-First Business OS for Indian SMBs

Mandli is a voice-first, hybrid online/offline business management prototype built for Indian kirana stores, vegetable vendors, tailors, small retailers, and local traders. Shopkeepers manage daily sales, purchases, expenses, customer credit (*udhaar*), repayments, movement-based inventory, and business queries simply by speaking naturally in **Telugu**, **Hindi**, **English**, or code-switched phrases.

**Core Product Loop:**  
`Speak → Understand → Validate → Read Back → Confirm → Record → Update Ledger → Respond`

---

## Key Capabilities by Implementation Status

### Implemented (Working End-to-End)
- **Zero-Key Out-of-the-Box Startup:** Starts cleanly with `docker compose up --build` (or local dev commands) with **no `.env` file and no secret API keys required**. When no LLM key is configured, Mandli displays a clear `"API key not set"` status badge and runs its built-in deterministic multilingual parser.
- **Zero-Reading Simple Counter Mode (`/simple`) & PWA:** Designed for low-literacy shopkeepers with a giant central microphone, 4-second auto-listen Yes/No confirmation loop, visual icon/color Story Tiles (`👍` / `👎`), Web Audio chime/cancel earcons, tap-to-hear KPIs, and **"Hear Today's Hisaab"** spoken daily briefing. Installable as a mobile PWA.
- **Smart UPI Soundbox & Bank Link Sandbox (`/payments`):** Demonstrates partner UPI webhook notifications (`PhonePe`, `Google Pay`, `Paytm`, `BHIM`) announcing incoming payments aloud in the shopkeeper's language and matching payers automatically to pending *udhaar* balances—saving shops from separate hardware soundboxes.
- **Responsive Dual Experience:** Clean multi-column web navbar layout on desktop screens and thumb-friendly mobile app shell with bottom navigation bar on phones.
- **Self-Learning Shop Dialect Memory (`ShopDialectAlias`):** Automatically learns local slang and dialect mappings from user edits or spoken teaching (e.g., *"Remember sanna biyyam means Sona Masoori Rice"*, *"Set rice price to 65 rupees"*).
- **Optional ElevenLabs & Free AI Voice Gateway:** Supports optional `ELEVENLABS_API_KEY` (natural Hindi/English TTS via `eleven_flash_v2_5` + Scribe STT), `GROQ_API_KEY` (`whisper-large-v3-turbo` STT + Llama LLM), or `GEMINI_API_KEY` with per-IP rate limiting and seamless fallback to zero-key mode.
- **Voice Ledger (`P0-1`):** Voice and text input for cash/UPI sales, stock purchases, credit sales (*udhaar*), repayments, expenses, cancellations (`"No."`), and immutable corrections (`"Actually it was four bags."`).
- **Deterministic Financial Ledger:** All monetary storage and calculations use **integer paise** and Python `Decimal` arithmetic (`₹850 = 85000 paise`). Committed transactions are never overwritten; corrections create reversal entries, linked replacement transactions, and `TransactionRevision` audit trails.
- **Idempotent Sync Operations:** Every mutating operation carries a UUID `operation_id` and SHA-256 canonical payload hash. Identical replays return the original result; reused `operation_id` with modified payloads returns HTTP `409 OPERATION_ID_REUSED`.
- **Movement-Based Inventory (`P0-2`):** Every purchase, sale, adjustment, and reversal creates an `InventoryMovement` record; item quantities reconcile with movement sums.
- **Udhaar & Safe Reminders (`P0-3`):** Customers ranked by highest outstanding balance with FIFO oldest-unpaid tie-breaking. Payment reminder drafts require manual approval (`draft → approved`) and **never send WhatsApp/SMS/email automatically**.
- **Spoken Business Queries (`P0-4`):** Real SQLite-backed answers for `"Who owes me the most?"`, `"How much did I sell today?"`, `"What is low on stock?"`, `"Which item sold most this week?"`, `"How much did I spend today?"`, `"How much did I collect today?"`, and `"How much does Ramesh owe?"`.
- **Daily Summary (`P1-1`) & Consent-Gated Business Summary Export (`P2-1`):** Deterministic financial summary with an explicit `"Not a credit score"` disclaimer.
- **Voice-Only Mode (`P2-2`):** Full-screen counter mode with large microphone control, language selector, spoken readback, and confirm/cancel buttons.
- **Configuration-Driven Domain Engine:** YAML definitions under [`config/business_types/`](config/business_types/) (`kirana.yaml` and `tailor.yaml`).
- **Offline Queue (IndexedDB) & Honest Capability Disclosure:** Browser IndexedDB queues confirmed offline entries (`Pending Sync`) and syncs idempotently via `/api/v1/sync/batch` when connectivity resumes.

### Partially Implemented
- **Multilingual Coverage:** **English (`en-IN`), Hindi (`hi-IN`), and Telugu (`te-IN`)** (including Hinglish/Tenglish code-switching) are active and validated. All 22 Eighth Schedule Indian languages + English are tracked in the Language Capability Registry (`/api/v1/languages`), with the remaining 20 honestly marked as planned/unverified.
- **Browser Voice Input/Output:** Uses Web Speech API (`SpeechRecognition`) and `speechSynthesis` with graceful fallback to manual entry, clickable sample voice utterances, and external dictation (e.g., Wispr Flow / OS keyboard dictation).

### Simulated (Clearly Labelled)
- **30-Day Kirana Demo History:** 15 customers, 40 products, 2 suppliers, and 30 days of reconciled historical records generated on initial startup (`Simulated` badges throughout the UI + `Reset Demo Data` button in Settings).
- **Cooperative Group Buying (`P1-2`):** 20 simulated nearby shops, 2 simulated wholesalers, wholesale slab quotes, pooled demand vs. individual cost comparison, and mock individual participation approvals. Never places a real order.

### Planned (Future Mobile / Finale Roadmap)
- Native Android & iOS apps (React Native + SQLite local store + PostgreSQL central sync).
- On-device offline speech recognition behind the existing `SpeechRecognitionProvider` interface (`whisper.cpp`, `Vosk`, or `sherpa-onnx`).
- Validated voice datasets and TTS support across all 22 Eighth Schedule Indian languages.

---

## Architecture Overview

- **Frontend (`frontend/`):** React 18, TypeScript, Vite, Tailwind CSS, React Router, Lucide Icons, IndexedDB offline operation queue, `SpeechRecognitionProvider` abstraction, and `speechSynthesis` TTS wrapper.
- **Backend (`backend/`):** Python, FastAPI, Pydantic v2, SQLAlchemy 2, SQLite (WAL mode + foreign keys enforced).
- **Separation of Concerns:**
  - `app/models/` — SQLAlchemy 2 relational entities with `ExactDecimal` and integer paise constraints.
  - `app/services/` — Deterministic financial calculations, idempotency guard, ledger reconciliation, spoken query engine, safe reminders, group-buying simulation, and demo seeder.
  - `app/voice/` — 23-language registry, deterministic multilingual rule parser, provider-independent `extract(utterance, business_config, context)` AI gateway, and confirmation-bound state machine.
  - `app/api/v1/` — Modular FastAPI routers.

---

## Quick Start with Docker (One Command)

Mandli starts out-of-the-box **without creating a `.env` file and without any secret API keys**:

```bash
docker compose up --build
```

Then open **http://localhost:3000** in your browser.

> Optional: Copy `.env.example` to `.env` only if you want to test an optional OpenAI or Gemini extraction key (`LLM_PROVIDER=openai` or `gemini`). Without a key, Mandli automatically uses its built-in deterministic multilingual parser.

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
npm run dev
```

Open **http://localhost:3000** (Vite proxies `/api/*` requests to `http://127.0.0.1:8000`).

---

## Running Automated Tests

### Backend Acceptance & Financial Integrity Tests
```bash
cd backend
.venv/Scripts/python -m pytest tests -v   # or: pytest tests -v
```
Tests cover all 18 prototype acceptance criteria (credit sales, purchases, voice corrections, sales, Hindi & Telugu commands, repayments, FIFO tie-broken debtor ranking, cancellations, missing-field clarifications, SHA-256 idempotency, `409 OPERATION_ID_REUSED` conflicts, fractional rupee precision, revision history, simulated group-buying labeling, reminder safety, capability disclosure, reconciliation, and YAML config validation).

### Frontend Typecheck & Production Build
```bash
cd frontend
npm run build
```

---

## Three-Minute Demo Script

1. **Open Mandli (`http://localhost:3000`):** Show the pre-seeded *Sri Lakshmi Kirana* dashboard, today's KPIs, low-stock alerts, and the `"No AI Key Set · Local Parser"` badge confirming zero-key startup.
2. **Navigate to Voice Assistant:** Select **English**, **हिन्दी**, or **తెలుగు** (or toggle **Voice-Only Mode**).
3. **Record a Credit Sale:** Speak (or click) `"Ramesh took 850 rupees of groceries on credit."` Review the **What I Understood** card and click **Confirm & Save**.
4. **Multilingual Entry:** Switch to Telugu (`"రమేష్ కి 850 రూపాయల సరుకులు అప్పు ఇచ్చాను."`) or Hindi (`"रमेश ने 850 रुपये का सामान उधार लिया।"`), show readback, and confirm.
5. **Purchase + Voice Correction:** Say `"Add 3 bags of rice at 900 each."` (₹2,700 computed deterministically), confirm, then say `"Actually it was four bags."` and confirm (₹3,600).
6. **Inspect Revision History:** Open **Transactions** and show the original ₹2,700 transaction preserved as `reversed` alongside its audit trail and replacement ₹3,600 record.
7. **Demonstrate Rejection Safety:** In **Voice Assistant**, enter `"Ramesh took 400 rupees on credit."`, then say or click **No / Cancel** — confirm `"Nothing was saved."`
8. **Spoken Business Queries:** Ask `"Who owes me the most?"` and `"What is low on stock?"` to show database-backed answers.
9. **Udhaar & Safe Reminders:** Open **Udhaar**, view ranked overdue balances, create a payment reminder draft, and click **Approve** — highlight that Mandli never sends messages automatically.
10. **Group Buying Simulation:** Open **Group Buying**, inspect the 20 simulated nearby shops, 2 simulated wholesalers, pooled vs. individual prices, estimated savings, and explicit `Simulated` disclosures.
11. **Offline & Fallback Resilience:** Show **Settings** (23-language capability matrix, `kirana.yaml` / `tailor.yaml` switcher, `Reset Demo Data` button) and demonstrate offline queuing + manual / external dictation fallback.

---

## Known Limitations

- **Browser Speech Recognition:** `window.SpeechRecognition` is primarily supported in Chromium-based browsers (Chrome, Edge) with active internet connectivity; Firefox and headless environments fall back cleanly to manual text, external dictation (Wispr Flow / OS keyboard), and demo command chips.
- **Offline Voice Recognition:** True on-device offline STT (`whisper.cpp` / `Vosk` / `sherpa-onnx`) is abstracted behind `SpeechRecognitionProvider` for native mobile builds and is **not available inside a standard web browser**. Mandli discloses this honestly and queues offline manual/dictated entries in IndexedDB.
- **Language Verification:** Only `en-IN`, `hi-IN`, and `te-IN` are validated in this prototype; the remaining 20 Eighth Schedule languages are registered with explicit planned/unverified status.
- **TTS Availability:** Browser `speechSynthesis` voices depend on the host OS/browser; when a regional voice is absent, Mandli displays the text response without claiming audio playback succeeded.
- **Simulated Data:** The 30-day shop history and 20-shop cooperative group-buying figures are simulated for demonstration and tagged as `Simulated`.
