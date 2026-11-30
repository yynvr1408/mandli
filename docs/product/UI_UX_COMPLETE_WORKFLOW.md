# Mandli — Complete UI/UX App & Backend Integration Workflow

> **Workflow planning draft.** Some screens, endpoint names, device integrations, and language behavior may have changed. Confirm implementation in the source code and [current product brief](PRODUCT_BRIEF.md); unresolved production work is listed in [the implementation review](../quality/IMPLEMENTATION_REVIEW_AND_FIX_PLAN.md).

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
| **4. Home Dashboard (`/`)** | 2x2 KPI grid + 7-Day Cashflow bar chart + `"Hear Hisaab"` forest-green hero + UPI & Low-Stock cards | 4-column KPI strip + 7-Day Cash & Udhaar bar chart + Live UPI Feed & Recent Ledger Stream | Tap `🔊` on any KPI to hear it; `"Hear Hisaab"` speaks full 15s day summary | `GET /api/v1/reports/daily-summary`, `GET /api/v1/reports/spoken-briefing`, `GET /api/v1/transactions` |
| **5. Zero-Reading Voice Counter (`/simple`)** | Deep-green ambient voice console (`#173C30`), raised mic button, language pills, Story Tiles, instant Customer Receipt trigger | Wide 2-column ambient desk: Left = Mic + Shortcuts; Right = Live Story Tile + 3 Tap-to-Hear KPIs | Shared cloud `AudioRecorder` + offline IndexedDB fallback + instant `output_language` switch + `0ms` earcons | `POST /api/v1/voice/transcribe`, `POST /api/v1/voice/interpret` (`output_language`), `POST /api/v1/voice/confirm`, `POST /api/v1/voice/tts` |
| **6. Voice Desk (`/voice`)** | Voice/text input + recent turns + editable `"What I Understood"` card + fullscreen `VoiceOnlyOverlay` | 2-column workspace: Left = Input, Recent Turns & sample chips; Right = Editable card & query tables | Shared cloud `AudioRecorder` + syncs automatically with global language switch + reads query answers aloud | Same `/voice/*` pipeline + `VoiceContextSession` state machine + `ShopDialectAlias` |
| **7. UPI Sound Outbox (`/payments`)** | Simple UPI ID card (works with PhonePe, GPay, Paytm, BHIM) + stats strip + incoming payment cards with 1-tap apply | 2-column layout: Left = Simple UPI ID & speaker voice toggle; Right = Live payment alerts, filter chips & voice alert check | Switching Speaker Voice Language updates live alerts immediately and speaks in TE/HI/EN | `GET /api/v1/payments/overview?language=...`, `PUT /api/v1/payments/account`, `POST /api/v1/payments/upi-webhook`, `POST /api/v1/payments/{id}/apply` |
| **8. Immutable Ledger (`/transactions`)** | Type & status filter chips + clean journal cards + sticky Digital Receipt / Revise bar | Left = Filtered journal rows with `ItemCategoryBadge` & revision banners; Right = Sticky Audit Panel + `CustomerReceiptModal` | Voice corrections (`"Actually it was four bags"`) link automatically here; receipts speak totals aloud | `GET /api/v1/transactions`, `POST /api/v1/transactions/{id}/revise`, `GET /api/v1/revisions` |
| **9. Udhaar & Safe Reminders (`/udhaar`)** | Ranked debtor cards + `Record Payment` modal + `Draft Reminder` + WhatsApp share & Digital Statement | 2-column layout: Left = FIFO-ranked overdue customers & reminder drafts; Right = Selected customer ledger panel | Plays approved reminder voice note via ElevenLabs / browser TTS (`never auto-sent`); instant cash/UPI payment logging | `GET /api/v1/ledger/debtors`, `POST /api/v1/transactions` (`repayment`), `POST /api/v1/reminders`, `POST /api/v1/reminders/{id}/approve` |
| **10. Stock (`/inventory`) & Customers (`/customers`)** | Search + `Low Stock` toggle + `+1`/`-1` adjusters + `Add Item` modal; tap customer to inspect history & digital statement | KPI strips + Desktop Stock Register table & Movements log; Customer list + side Khata history + Digital Receipt modal | Spoken stock queries (`"What is low on stock?"`) pull directly from movements | `GET /api/v1/items`, `POST /api/v1/items`, `POST /api/v1/inventory/{id}/adjust`, `GET /api/v1/customers` |
| **11. Group Buying (`/group-buying`) & Reports (`/reports`)** | Pooled wholesale cards with progress bars + Consent-gated formatted summary export | 2-column pool cards + Wholesale Bulk Slab table + Ledger Reconciliation verifier & Printable Business Summary | — | `GET /api/v1/group-buying`, `GET /api/v1/ledger/reconcile`, `POST /api/v1/reports/export-summary` |
| **12. Shop Settings (`/settings`)** | **Store Profile** (`shopName` displayed here), shop category, 23-language picker, `"My Learned Shop Words"`, `Reset Sample Data` | Clean shopkeeper-focused grid (zero API-key or developer jargon exposed to users; store name kept out of top header) | Voice teaching (`"Remember sanna biyyam means Rice"`) saves straight into Learned Words | `GET/POST/DELETE /api/v1/dialect-aliases`, `POST /api/v1/shops/reset-demo` |

---

## 3. Navigation Structure, Intention Voice Guide & Language Architecture

- **User-Intention-Based Intuitive Voice Guide (`IntentionContext` + `intentionBuilders.ts`):**
  - Every route transition or tab switch automatically surfaces an **Intention Voice Guide** strip above the workspace showing the localized user goal (`displayText` in all 23 UI languages) and speaking live shop insights aloud in the merchant's active voice language (`te-IN`, `hi-IN`, or `en-IN`), e.g., pending UPI credit count on `/payments`, low-stock product alerts on `/inventory`, top overdue debtor on `/udhaar`, or today's Hisaab on `/`. Includes 1-tap `Replay`, header `Auto-Voice` On/Off toggle, first-gesture audio unlock (`unlockAudioContext` + `registerAudioUnlockListener`), and `180ms` route TTS debounce.
- **23-Language Complete Native UI + Priority API Routing:**
  - All 11 screens & modals, category chips, chart weekdays, receipt modal, and 40+ Kirana/Tailor items render in genuine native phrasing across 23 Indian languages (`ui_translation="implemented"` in `/api/v1/languages`), with optional Gemini-first dynamic translation (`POST /api/v1/i18n/translate`, `translation_llm_chain = [gemini, groq]`), while live counter voice extraction prioritizes Groq (`fast_llm_chain = [groq, gemini]`) and a single `ELEVENLABS_API_KEY` handles TTS (`eleven_flash_v2_5` + `eleven_v3`) and Telugu STT (`scribe_v1`).
- **Desktop Website (`>= 768px`):**
  - Clean sticky top bar with `M Mandli` logo **only** (store name kept strictly in Settings so navigation pills have full horizontal room) + `"Guided Setup"` + `"🌐 Language"` + `"Online"` + `"Speak Now"`.
  - Streamlined **5-tab core workflow bar** (`Home`, `Voice Counter`, `Ledger`, `Udhaar`, `Stock`) plus a compact **`More Modules ▾`** dropdown housing secondary destinations (`Voice Desk`, `UPI Soundbox`, `Customers`, `Group Buy`, `Reports`, `Settings`), keeping Home Hero (`Demo Core Flow`) and the **4-Step Live Pipeline Indicator** on `/simple` (`1. Speak` → `2. Read Back` → `3. Confirm` → `4. Saved & Receipt`) front and center.
  - **Mobile bottom bar is strictly hidden (`md:hidden`)** on desktop.
- **Cross-Platform Flutter Mobile App (`mobile-app/`):**
  - The current Flutter code lives in [mobile-app/](../../mobile-app/). This workflow is a design draft; verify supported platforms, translations, and shipped behavior in the current product brief and implementation review.
  - Compact mobile `NavigationBar` (`Home`, `Ledger`, `Voice Counter`, `Udhaar`, `Stock`) on `<680dp` plus drawer for secondary modules (`Voice Desk`, `UPI Alerts`, `Customers`, `Group Buy`, `Reports`, `Settings`), shifting to `NavigationRail` on wider tablets.
  - Automated rolling GitHub Release CI replaces older `.apk` files cleanly with [`mandli-mobile-latest.apk`](https://github.com/yynvr1408/mandli/releases/tag/mobile-latest) on every push to `main`.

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
