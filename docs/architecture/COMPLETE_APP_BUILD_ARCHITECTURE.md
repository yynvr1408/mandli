# Mandli — Complete Mobile & Web App Build Architecture

> **Architecture/planning draft.** This document includes proposed integrations and implementation claims that have not all been verified. Use [the current product brief](../product/PRODUCT_BRIEF.md) and [implementation review](../quality/IMPLEMENTATION_REVIEW_AND_FIX_PLAN.md) as the source of truth for what works today.
### UI/UX Workflow, First-Launch Installation Flow, Permissions, Phone + OTP Onboarding & System Design

---

## 1. Core Design Philosophy (Built for Low-Literacy Indian Shopkeepers)

1. **Zero Technical Exposure:** End users **never** configure API keys, LLM providers, speech models, or servers. All cloud STT, LLM extraction, TTS synthesis, caching, and sync queues are managed silently in the background.
2. **Location-First Automatic Localization:** Even an illiterate shopkeeper who cannot navigate a 23-language list should hear Mandli welcome them in their **regional language on the very first second** after launch.
3. **Simultaneous Voice + Visual Guidance:** Every onboarding prompt, permission explanation, confirmation dialog, and ledger alert speaks aloud **while** displaying large color-coded icons, currency numbers, and crisp short text simultaneously.
4. **Desktop Website vs. Mobile App Separation:**
   - **Desktop (`>= 768px`):** Wide SaaS business website with horizontal top navigation and multi-column operational desks.
   - **Mobile (`< 768px`):** Native-style thumb-friendly app shell with compact header, opaque slide-over drawer, and a fixed bottom tab bar (`Home`, `Speak`, `Ledger`, `Udhaar`, `Stock`, `UPI`).

---

## 2. First-Launch Installation, Permission & Registration Flow

```mermaid
flowchart TD
    A["Install & Open Mandli App"] --> B["Silent Pre-Warm: Local SQLite + Audio Earcons + Device Locale Check"]
    B --> C["Voice + Visual Popup 1: Location Permission (Coarse GPS)"]
    C -->|"Allowed"| D["Auto-Map Indian State -> Set Regional Language (e.g., TS/AP -> Telugu, UP/DL -> Hindi)"]
    C -->|"Denied / Unavailable"| E["Fallback to Device Locale + Visual State/Language Tap Grid"]
    D --> F["Mandli Speaks Welcome in Detected Language: 'Are you using Telugu? Tap Green or Switch'"]
    E --> F
    F --> G["Voice + Visual Registration: Phone Number + Auto-Read OTP"]
    G --> H["Voice + Visual Popup 2: Microphone Permission (Just-in-Time Rationale)"]
    H --> I["Store Quick Setup: Shop Name (Spoken) + Store Type Icon + Optional UPI Soundbox Link"]
    I --> J["Voice + Visual Popup 3: Notifications (Optional for Daily Hisaab & UPI Alerts)"]
    J --> K["Practice 1 Spoken Entry -> Enter Zero-Reading Voice Counter Home"]
```

---

## 3. Exact OS Permission Sequence & Popups (Voice-Explained Before Asking)

To build trust with non-technical merchants and comply with Android/iOS store rules, Mandli **never** bombards the user with 5 raw OS dialogs back-to-back. Every OS prompt is preceded by a **1-sentence spoken + visual pre-prompt** explaining why:

| Order | Permission (Android / iOS) | Timing | Spoken + Visual Explanation Shown First | Fallback If Denied |
| :---: | :--- | :--- | :--- | :--- |
| **1** | **Approximate Location** (`ACCESS_COARSE_LOCATION` / `WhenInUse`) | Launch Screen 1 | *"Allow approximate location so Mandli automatically speaks in your state's language (like Telugu, Hindi, or Tamil). We never track your movements."* | Opens visual State / 23-Language grid (defaults to device locale) |
| **2** | **SMS Auto-Fill / OTP** (Android SMS Retriever API / iOS `oneTimeCode`) | Registration Step | Zero-permission token-based SMS Retriever reads ONLY Mandli's verification OTP automatically so non-readers don't type 6 digits | Large numeric dialpad + spoken OTP readback assist |
| **3** | **Microphone** (`RECORD_AUDIO` / `NSMicrophoneUsageDescription`) | Onboarding Practice / First Mic Tap | *"Allow microphone so you can record sales, purchases, and udhaar just by speaking."* | Text input, OS keyboard dictation, or Wispr Flow input remains fully active |
| **4** | **Notifications** (`POST_NOTIFICATIONS` / UNUserNotificationCenter) | After Setup / First UPI Soundbox Enable | *"Allow notifications so Mandli can announce PhonePe / Google Pay UPI payments aloud and remind you of low stock."* | In-app soundbox alerts still play while app is open |
| **5** | **Contacts** (`READ_CONTACTS`) | **Deferred (Just-in-Time)** when tapping `"Pick from Contacts"` in Udhaar | *"Allow contacts only to fill your customer's phone number for payment reminder drafts."* | Shopkeeper speaks or types phone number manually |
| **6** | **Storage / Share Sheet** | **Deferred (Just-in-Time)** when downloading Business Summary PDF or Audio Reminder | Uses OS Share Sheet / scoped storage without broad all-files access | View summary or copy text directly in-app |

---

## 4. Zero-Friction Phone Number + OTP Registration Architecture

Low-literacy shopkeepers rarely remember email addresses or complex passwords. Onboarding takes under 30 seconds:

### Step 1: Mobile Number Entry (Voice or Dialpad)
- Large 10-digit Indian mobile input (`+91`) with huge thumb-friendly number keypad **and** a mic button to speak digits aloud (*"9 8 4 8 0..."*).
- Spoken prompt: *"Enter your 10-digit mobile number to protect your shop ledger."*

### Step 2: Automated OTP Verification
- Backend generates short-lived, rate-limited 6-digit OTP (`POST /api/v1/auth/request-otp`) hashed via salted HMAC-SHA256 with 5-minute TTL and 5-attempt lockout (`POST /api/v1/auth/verify-otp`)—accessible cleanly inside Guided Setup while leaving the main dashboard unlocked on web startup.
- On Android, **SMS Retriever API** reads the OTP silently without requesting broad `READ_SMS` permissions; on iOS, `textContentType="oneTimeCode"` suggests the OTP with 1 tap.
- Issues opaque rotating session token stored in **Android Keystore** / **iOS Keychain** (hashed via SHA-256 in backend `ShopAuthSession`).

### Step 3: Store Setup (2 Taps + Simple UPI ID Sound Outbox Link)
- **Shop Name:** Speak or type shop name (e.g., *"Sri Lakshmi Kirana"*).
- **Business Category Card:** Visual tiles backed by YAML domain configs (`kirana.yaml`, `tailor.yaml`, etc.).
- **Simple UPI ID Sound Outbox Link:** Merchant enters **only their existing UPI ID** (`yourshop@ybl`, `@okicici`, `@paytm`, etc.) from any payment app (`PhonePe`, `Google Pay`, `Paytm`, `BHIM`)—never bank account numbers or IFSC codes. Mandli's **collaboration plan with payment apps** gives authorized access to payment-received notifications/webhooks so Mandli reads every incoming rupee aloud over the speaker ("Sound Outbox"), matches open *udhaar* customers automatically, and logs it straight into the immutable ledger (can be skipped during onboarding and linked later on the UPI Soundbox tab).

### Step 4: Guided First Entry
- Mandli asks the user to test one real spoken command (*"Say: Ramesh took 850 rupees on credit"*), walks through the spoken readback + `👍 Yes` / `👎 No` confirmation chime, and transitions smoothly to the **Zero-Reading Voice Counter**.

---

## 5. Complete UI/UX Screen & Navigation Workflow

```mermaid
flowchart LR
    subgraph Mobile["Mobile App (<768px): Bottom Tab Bar + Drawer"]
        M1["Home (Summary + Hear Hisaab)"]
        M2["Speak (Zero-Reading Counter)"]
        M3["Ledger (Immutable History + Revisions)"]
        M4["Udhaar (Ranked Debtors + Safe Reminders)"]
        M5["Stock (Movements + Low Alerts)"]
        M6["UPI Box (Simple UPI ID + Soundbox)"]
    end

    subgraph Desktop["Desktop Website (>=768px): Top Horizontal Navbar"]
        D1["Wide Multi-Column Operations Workspace"]
        D2["Voice Counter & Desk (2-Column)"]
        D3["Ledger, Stock, Udhaar, Customers, UPI, Group Buy, Reports, Settings"]
    end

    M2 -->|"Speak -> Extract -> Validate -> Read Back -> Auto-Listen Yes/No"| Commit["Deterministic Integer-Paise SQLite Commit + Outbox Sync"]
    M6 -->|"Partner UPI Webhook -> Speak Aloud + Match Udhaar"| Commit
```

### Key UX Rules Across Every Screen
1. **Focused Core Navigation & Native Flutter `mobile-app/`:** Desktop (`>=768px`) foregrounds 5 core workflow tabs (`Home`, `Voice Counter`, `Ledger`, `Udhaar`, `Stock`) plus a compact `More Modules` dropdown, paired with a **4-Step Live Core Pipeline Strip** (`1. Speak` → `2. Read Back` → `3. Confirm` → `4. Saved & Receipt`) on `/simple`. Native Mobile (`mobile-app/`, **Flutter 3.50 + Dart 3.14**, package `com.mandli.businessos`) provides a bottom `NavigationBar` on phones (`Home`, `Ledger`, `Voice Counter`, `Udhaar`, `Stock`) plus `NavigationRail` on tablets, syncing all 23 languages via `export_i18n_json.mjs` and storing offline entries in SQLite (`sqflite`).
2. **Hands-Free Counter + Voice `"Close"` + Single-Speaker Lock:** Microphone capture stops automatically on end-of-speech silence, pauses cleanly via localized spoken `"Close"` commands (`"Close"`, `"बंद करो"`, `"క్లోజ్ చెయ్యి"`, `"ఆపు"`) or one tap, strips grouping commas (`₹9,200` → `"9200 rupees"`) before TTS, and enforces single-speaker sequence locking so auto-briefings never speak over manual voice triggers.
2. **23-Language Complete UI + 3-Language Active Voice:** Launch auto-detects regional language via approximate location (fallback to browser/device locale) with full UI translations across all 22 Eighth Schedule languages + English (`ui_translation="implemented"`), while active voice recognition & readback operate in **Telugu (`te-IN`)**, **Hindi (`hi-IN`)**, and **English (`en-IN`)**.
3. **Sub-Second Counter Responsiveness, Audio Unlock & Offline Catalog Sync:**
   - Local deterministic parser resolves structured phrases in `<5ms`, and IndexedDB `offline_catalog` (v2) caches store customers, unit prices, and learned `ShopDialectAlias` mappings so offline entries compute totals without connectivity.
   - `0ms` Web Audio earcons (`chime` on commit, `beep` on prompt, `low tone` on cancel) provide instant certainty; first-gesture audio unlock (`unlockAudioContext` + `registerAudioUnlockListener`) and `180ms` route TTS debounce keep intention voice-outs smooth without autoplay blocks or quota spikes.
   - Server LRU + client MP3 caches eliminate repeated TTS wait times.
4. **Immutable Financial Integrity & Multi-Evaluator Isolation:**
   - No silent edits (`status = "reversed"` + linked `reversal` + replacement transaction + `TransactionRevision`).
   - All money stored in integer **paise** (`Decimal` arithmetic only) across **18** PostgreSQL/SQLite tables.
   - Every operation stamped with UUID `operation_id` + SHA-256 canonical `payload_hash` for offline-to-online sync without duplicates, and per-browser `sandbox-*` workspaces isolate concurrent live-link testers safely.

---

## 6. Backend-to-App Integration, Wispr Flow Collaboration & Hybrid Voice

- **Direct App-to-Backend Integration ([workflow map](../product/UI_UX_COMPLETE_WORKFLOW.md)):**
  - Every UI screen maps cleanly onto Mandli's FastAPI + SQLite backend without exposing keys or technical clutter to shopkeepers:
    - Voice Capture & Readback: `/api/v1/voice/transcribe`, `/api/v1/voice/interpret`, `/api/v1/voice/confirm`, `/api/v1/voice/cancel`, `/api/v1/voice/speak`
    - Dialect Teaching & Offline Sync: `/api/v1/dialect-aliases`, `/api/v1/sync/batch`
    - Simple UPI ID Sound Outbox & Notifications: `/api/v1/payments/account`, `/api/v1/payments/events`, `/api/v1/payments/simulate`
    - Operations & Ledger: `/api/v1/ledger`, `/api/v1/ledger/{id}/revise`, `/api/v1/udhaar`, `/api/v1/stock`
- **Wispr Flow Commercial Licensing & Mobile Local Package Plan:**
  - Because Wispr Flow currently operates as an end-user dictation product without a public developer API or embeddable mobile SDK, Mandli proposes an official **commercial licensing / subscription partnership with Wispr Flow**:
    1. **Online Mode (Wispr Flow Cloud API):** High-accuracy multilingual Indian dictation & code-mixed speech routed through Mandli's backend API gateway when the merchant has network connectivity.
    2. **Offline Mode (Wispr Flow Lightweight Mobile Package):** A small per-language quantized on-device Wispr model package bundled inside the Android/iOS app for rural low-network reliability, seamlessly falling back to on-device execution when offline.
    3. **Independent Production Continuity:** While negotiating licensing with Wispr Flow, Mandli remains zero-lock-in via a **single `ELEVENLABS_API_KEY`** powering ElevenLabs Scribe STT, `eleven_flash_v2_5` (Hindi/English TTS), and `eleven_v3` (Telugu TTS) automatically—paired with optional Sarvam `Saaras` / Groq `whisper-large-v3-turbo` STT, Gemini 3.5 Flash Lite / Groq Qwen 3.8 27B extraction only when the `<5ms` local parser hits messy speech, shared cloud `AudioRecorder` + offline IndexedDB fallback across both Voice Counter and Voice Desk, and compact open-weight regional offline packs (`sherpa-onnx`, `Vosk`, `whisper.cpp`) behind `SpeechRecognitionProvider`.
- **Day-1 Dialect Self-Learning:** Any item/customer edit or spoken teach phrase (*"Remember sanna biyyam means Sona Masoori Rice"*) persists immediately in `ShopDialectAlias` locally (and syncs via `/api/v1/dialect-aliases`), adapting to the merchant's village dialect from Day 1.
