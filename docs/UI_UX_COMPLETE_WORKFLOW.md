# Mandli — Complete UI/UX App & Backend Integration Workflow

This document defines the end-to-end **UI/UX screen flow**, **voice + visual interactions**, and **backend API / database integrations** for Mandli across both **Mobile App (`Android / iOS`)** and **Desktop Website**.

---

## 1. End-to-End User Journey Map

```mermaid
flowchart TD
    S0["1. Install & Launch App"] -->|"Coarse Location Popup (Voice + Text)"| S1["2. Auto-Detect State -> Native Language Greeting"]
    S1 -->|"Voice + Visual Dialpad"| S2["3. Phone Number + Auto-Read OTP Registration"]
    S2 -->|"Mic Permission Popup (Voice Explained)"| S3["4. Guided Voice+Text Setup (Shop Type + Simple UPI ID)"]
    S3 --> S4["5. Zero-Reading Voice Counter Home"]
    S4 -->|"Tap Mic / Speak"| B1["Backend /voice/transcribe -> /voice/interpret"]
    B1 -->|"Read Back Aloud + Story Tile"| S5["6. Auto-Listen Yes/No or Thumbs-Up/Down Confirm"]
    S5 -->|"Confirm"| B2["Backend /voice/confirm -> Integer-Paise SQLite + Sync"]
    S5 -->|"Correction / Edit"| B3["Backend /dialect-aliases + /transactions/:id/revise"]
    S6["Incoming Payment on Shop UPI ID"] -->|"Partner Notification / Webhook -> /payments/upi-webhook"| B4["Smart Sound Outbox: Speaks Amount Aloud + Matches Udhaar"]
    B4 -->|"1-Tap Apply (/payments/:id/apply)"| B2
```

---

## 2. Screen-by-Screen UI/UX & Backend Integration Matrix

| Step / Screen | Mobile App UX (`< 768px`) | Desktop Website UX (`>= 768px`) | Voice & Audio UX | Backend Integration (`FastAPI + SQLite`) |
| :--- | :--- | :--- | :--- | :--- |
| **1. Launch & Language Auto-Setup** | Coarse location rationale popup + instant welcome in state language (e.g., TS/AP → Telugu, DL/UP → Hindi) | Language bar at top + `"Auto-Detect Location"` button & 23-language picker modal | Speaks welcome aloud in detected regional language; 1-tap override | `GET /api/v1/languages`, `PATCH /api/v1/shops/{id}/config` (`default_language`) |
| **2. Phone + OTP Registration** | 10-digit numeric dialpad + spoken digits; SMS Retriever auto-fills OTP; zero passwords | Optional quick Phone + OTP verification card inside `GuidedSetupModal` (web prototype opens straight to demo store) | Speaks *"Enter your 10-digit mobile number"* + reads confirmation tone | `POST /api/v1/auth/request-otp`, `POST /api/v1/auth/verify-otp` (salted HMAC-SHA256 OTP + 5-attempt lockout) |
| **3. Guided Voice + Text Setup** | Full-screen 4-step swipe/tap cards (Language → Store + Phone OTP → Simple UPI ID → First Practice) | Clean modal (`GuidedSetupModal`) accessible from top header | Speaks every step simultaneously with large text + `"Hear Again"` button | `PATCH /api/v1/shops/{id}/config`, `PUT /api/v1/payments/account` |
| **4. Home Dashboard (`/`)** | Stacked KPI cards (`Today Sales`, `Cash In`, `Udhaar`, `Expenses`) + `"Hear Hisaab"` hero CTA | 4-column KPI grid + 2-column Low Stock & Recent Transactions panels | Tap `🔊` on any KPI to hear it; `"Hear Hisaab"` speaks full 15s day summary | `GET /api/v1/reports/daily-summary`, `GET /api/v1/reports/spoken-briefing` |
| **5. Zero-Reading Voice Counter (`/simple`)** | Full-bleed dark mic card, language pills (`తెలుగు`, `हिन्दी`, `English`), visual Story Tiles, giant `👍`/`👎` | Wide 2-column desk: Left = Mic + Shortcuts; Right = Live Story Tile + 3 Tap-to-Hear KPIs | Shared cloud `AudioRecorder` + offline IndexedDB fallback + instant `output_language` switch + `0ms` earcons | `POST /api/v1/voice/transcribe`, `POST /api/v1/voice/interpret` (`output_language`), `POST /api/v1/voice/confirm`, `POST /api/v1/voice/tts` |
| **6. Voice Desk (`/voice`)** | Voice/text input + editable `"What I Understood"` card + keyboard voice typing toggle | 2-column workspace: Left = Input & sample chips; Right = Editable card & query tables | Shared cloud `AudioRecorder` + syncs automatically with global language switch + reads query answers aloud | Same `/voice/*` pipeline + `VoiceContextSession` state machine + `ShopDialectAlias` |
| **7. UPI Sound Outbox (`/payments`)** | Simple UPI ID card (works with PhonePe, GPay, Paytm, BHIM) + incoming payment cards with 1-tap apply | 2-column layout: Left = Simple UPI ID & speaker voice toggle; Right = Live payment feed & voice alert check | Switching Speaker Voice Language updates live alerts immediately and speaks in TE/HI/EN | `GET /api/v1/payments/overview?language=...`, `PUT /api/v1/payments/account`, `POST /api/v1/payments/upi-webhook`, `POST /api/v1/payments/{id}/apply` |
| **8. Immutable Ledger (`/transactions`)** | Clean transaction cards with status badges (`committed`, `reversed`) and `Revise` action | Full ledger list with status filter + inline revision creator + audit history box | Voice corrections (`"Actually it was four bags"`) link automatically here | `GET /api/v1/transactions`, `POST /api/v1/transactions/{id}/revise`, `GET /api/v1/revisions` |
| **9. Udhaar & Safe Reminders (`/udhaar`)** | Ranked debtor cards + 1-tap `Draft Reminder` → `Approve` → `Play Voice Note` / `Copy` | 2-column layout: Left = FIFO-ranked overdue customers; Right = Draft reminder queue | Plays approved reminder voice note via ElevenLabs / browser TTS (`never auto-sent`) | `GET /api/v1/ledger/debtors`, `POST /api/v1/reminders`, `POST /api/v1/reminders/{id}/approve` |
| **10. Stock (`/inventory`) & Customers (`/customers`)** | Search + `Low Stock` toggle + `+1`/`-1` quick adjustments; tap customer for ledger | 3-column product grid + Stock Movement audit table; 2-column customer cards + side ledger | Spoken stock queries (`"What is low on stock?"`) pull directly from movements | `GET /api/v1/items`, `POST /api/v1/inventory/{id}/adjust`, `GET /api/v1/customers` |
| **11. Group Buying (`/group-buying`) & Reports (`/reports`)** | Pooled wholesale savings cards (`Simulated`) + Consent-gated 1-page summary export | Multi-card savings comparison + 20-shop approval list + Ledger Reconciliation verifier | — | `GET /api/v1/group-buying`, `GET /api/v1/ledger/reconcile`, `POST /api/v1/reports/export-summary` |
| **12. Shop Settings (`/settings`)** | Store type, 23-language picker, `"My Learned Shop Words"`, `Reset Sample Data` | Clean shopkeeper-focused grid (zero API-key or developer jargon exposed to users) | Voice teaching (`"Remember sanna biyyam means Rice"`) saves straight into Learned Words | `GET/POST/DELETE /api/v1/dialect-aliases`, `POST /api/v1/shops/reset-demo` |

---

## 3. Navigation Structure: Desktop Website vs. Mobile App

- **Desktop Website (`>= 768px`):**
  - Clean sticky top bar with `Mandli` logo (store name moves cleanly into Settings so navigation and action pills have generous room) + `"Guided Setup"` + `"🌐 Language"` + `"Online"` + `"Speak Now"`.
  - Horizontal 11-item navigation strip (`Home`, `Voice Counter`, `Voice Desk`, `UPI Soundbox`, `Ledger`, `Stock`, `Udhaar`, `Customers`, `Group Buy`, `Reports`, `Settings`).
  - **Mobile bottom bar is strictly hidden (`md:hidden`)** on desktop.
- **Mobile App (`< 768px`):**
  - Compact 56px top app bar with Brand, Sparkle Guided Setup icon, Language pill, Online pill, and Opaque Menu button.
  - Fixed 64px 6-tab bottom bar (`Home`, `Speak Now`, `Ledger`, `Udhaar`, `Stock`, `UPI Soundbox`) so every daily shop counter action is reachable with one thumb.
  - Slide-over opaque drawer (`bg-slate-900`) cleanly bounded between `top-14` and `bottom-16` containing all 11 destinations (`Customers`, `Group Buy`, `Reports`, `Settings`, `Voice Desk`, etc.).

---

## 4. Partner Collaborations & Backend Integration Plans

### A. Wispr Flow Collaboration & Hybrid On-Device Voice Plan
- **Goal:** Approach Wispr Flow for an official **commercial licensing / subscription model partnership** to embed lightweight, high-accuracy multilingual speech models or API endpoints directly inside Mandli's backend & mobile runtime.
- **Seamless Backend & Mobile Integration:**
  - **Online:** Backend Voice Gateway routes compressed audio to licensed Wispr Flow / ElevenLabs Scribe / Groq Whisper / Sarvam `Saaras`, paired with optional LLM extraction (`Gemini` / `Groq`) for messy dialect speech, strictly validated by Pydantic and deterministic `Decimal` integer-paise arithmetic.
  - **Offline:** When shop connectivity drops, `SpeechRecognitionProvider` switches locally to a compact single-language quantized model (`sherpa-onnx` / `Vosk` / `whisper.cpp`, or licensed Wispr mobile package if approved) + local SQLite, queueing confirmed operations with UUID `operation_id` + SHA-256 `payload_hash` for `/api/v1/sync/batch`.

### B. Payment App Collaboration & Simple UPI ID Sound Outbox
- **Simple User Experience:** The shopkeeper enters **only their existing UPI ID** (from PhonePe, Google Pay, Paytm, BHIM, or any UPI app)—**never** complex bank account numbers, IFSC codes, or hardware soundbox rentals.
- **Partner Collaboration Architecture:**
  - Collaborate directly with payment apps (PhonePe, Google Pay, Paytm, BHIM / NPCI) for **authorized access to payment-received notifications / webhooks** whenever money lands on that UPI ID (with explicit opt-in Android notification-listener fallback filtered strictly to verified payment apps when direct partner webhooks are pending).
  - **Backend Flow:** Notification arrives -> `/api/v1/payments/upi-webhook` verifies UTR idempotency -> looks up customer by payer name -> returns localized spoken announcement (`"Received ₹500 from Ramesh on PhonePe"`) -> plays Sound Outbox voice aloud -> logs deterministically into the shop ledger as a `repayment` (reducing *udhaar*) or `sale`!
