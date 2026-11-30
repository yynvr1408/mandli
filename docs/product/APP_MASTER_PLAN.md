# Mandli — Complete App & Prototype Master Plan

> **Planning draft, not implementation status.** Several partnership, monetization, and feature statements below are ideas rather than current capabilities. Use [the current product brief](PRODUCT_BRIEF.md), [market and launch plan](../market/MARKET_GAP_AND_LAUNCH.md), and [implementation review](../quality/IMPLEMENTATION_REVIEW_AND_FIX_PLAN.md) for the verified prototype boundary and next gates.

This document captures Mandli's full product vision, mobile production architecture, and prototype scope—bridging our working hackathon web prototype to the finale mobile operating system for India's small businesses.

---

## 1. Core Product Philosophy: Background-Managed Simplicity

Small business owners, kirana shopkeepers, vegetable vendors, and low-literacy merchants **never want to see or configure API keys, speech models, or technical settings**.

- **In the Production Mobile App (Finale):**
  - All speech recognition, AI intent extraction, TTS synthesis, cloud synchronization, and payment webhook routing are **managed invisibly by Mandli's backend and bundled mobile runtime**.
  - There are zero API-key screens, zero model-selection jargon, and zero developer disclosures in the user interface.
- **Deployment references (planned):** See the current repository deployment files at [render.yaml](../../render.yaml) and [netlify.toml](../../netlify.toml). Their presence does not establish production readiness or multi-shop isolation; those remain launch gates in the implementation review.
- **Core Flow Spotlight & Cross-Platform Mobile (`mobile-app/`):** Spotlights `Demo Core Flow` -> `/simple` 4-step live pipeline (`1. Speak` → `2. Read Back` → `3. Confirm` → `4. Saved & Receipt`) + `More Modules` dropdown, syncs store customers/prices/dialect aliases to IndexedDB `offline_catalog` v2 (Web) and SQLite `sqflite` (`mobile-app/`), and ships a pure **Flutter + Dart** native Android/iOS mobile app (`com.mandli.businessos`) synchronized cleanly with frontend 23-language JSON packs (`export_i18n_json.mjs`).
- **Intelligent General Shop Q&A & Clean Spoken Numbers:** Answers arbitrary shopkeeper queries (*"What is the last transaction sale that we did?"*, *"Yesterday's sales?"*, *"Sugar price?"*, *"Ramesh"*) strictly from verified SQL ledger snapshots (`query_last_transaction` + `query_general`), and strips Indian currency formatting commas before TTS playback so `₹9,200` always speaks naturally as `"9200 rupees"`.
- **For evaluators running `docker compose up --build`**, the app boots out-of-the-box with **no `.env` file and zero secret keys**, using our built-in deterministic multilingual parser and browser speech fallback. Optional cloud credentials (`ELEVENLABS_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`) live strictly in backend environment variables (`.env.example`) for hosted demos.

---

## 2. Simultaneous Voice + Text Guided Onboarding (Low-Literacy First)

Because many target users are semi-literate or cannot read dense instructions fluently, **setup itself must speak aloud AND display simple visual choices simultaneously**, giving specific, warm guidance at every step:

1. **Step 1 — Pick Your Language (22 Scheduled Languages + English):**
   - *Voice Guidance (TE/HI/EN):* Welcomes the shopkeeper and asks them to tap their preferred language.
   - *Visual Display:* Shows native-script language cards across all 22 Eighth Schedule Indian languages + English (with RTL layout where needed), clearly distinguishing active voice languages (**Telugu, Hindi, English**) from UI-translated languages.
2. **Step 2 — Pick Your Store Type:**
   - *Voice Guidance:* Asks *"What kind of shop do you run? Tap Kirana Store or Tailoring Shop."*
   - *Visual Display:* Large icon cards backed by YAML business configurations (`kirana.yaml`, `tailor.yaml`).
3. **Step 3 — Simple UPI ID Sound Outbox:**
   - *Voice Guidance:* Explains *"Want Mandli to announce incoming PhonePe, Google Pay, or Paytm payments aloud automatically? Enter your UPI ID below, or skip for now."*
   - *Visual Display:* Single shop UPI ID input + Soundbox on/off toggle (zero bank account/IFSC fields; powered by payment-app notification collaboration in finale).
4. **Step 4 — Guided First Practice:**
   - *Voice Guidance:* Prompts *"You are ready! Tap Voice Counter and try saying: Ramesh took 850 rupees on credit."*
   - *Visual Display:* One-tap launch directly into the Zero-Reading Voice Counter, plus a **Replay Voice Guide** button on every setup step.

---

## 3. Prototype vs. Finale Output Across Languages

- **Prototype Scope (Equal Depth Across All 3 Active Languages — Telugu, Hindi, English):**
  - All three active languages (**Telugu `te-IN`**, **Hindi `hi-IN`**, **English `en-IN`**) receive equal, end-to-end depth across:
    1. Voice + Text Guided Setup
    2. Zero-Reading Voice Counter (`Speak → Read Back → Auto-Listen Yes/No → Commit`)
    3. Spoken Business Queries & Daily Hisaab Briefings
    4. Smart UPI Soundbox Announcements & Safe Udhaar Reminder Drafts
  - All **22 Eighth Schedule languages + English** are available immediately in the UI so non-English users can navigate comfortably without an English barrier.
- **Why Not Fake Voice Support for All 22 Languages Today?**
  - Rather than shipping broken or unverified speech models for the remaining 19 languages, Mandli displays translated interfaces today and unlocks voice models progressively in the finale only after native-speaker accuracy benchmarking passes.

---

## 4. Ultra-Fast Voice Processing Pipeline (Built for Busy Counters)

Shopkeepers and waiting customers cannot wait 3–5 seconds per entry:
- **<5ms Local Parsing First:** Clean transactions and queries resolve deterministically in local code before invoking any cloud LLM, supporting instant `output_language` translation switching across English, Hindi, and Telugu without external translation API keys.
- **0ms Fallback Routing:** Pre-checked TTS capabilities skip wasted cloud round-trips when cloud TTS isn't active.
- **Single-Key ElevenLabs & Dual Caching:** One `ELEVENLABS_API_KEY` with TTS & STT permissions enabled automatically powers `eleven_flash_v2_5` (`optimize_streaming_latency=4` for Hindi/English), `eleven_v3` (Telugu), and Scribe STT alongside server LRU + client MP3 caches.
- **0ms Acoustic Earcons:** Instant Web Audio chimes/beeps confirm mic open, ledger save, and cancellation before TTS finishes speaking.

---

## 5. Hybrid Online/Offline Voice & Wispr Flow Collaboration Plan

- **Wispr Flow Commercial Licensing & Mobile Local Model Plan:** Our plan is to collaborate with **Wispr Flow via a commercial API/model licensing or subscription partnership** to integrate their multilingual voice intelligence into Mandli's backend and lightweight single-language mobile packages—operating seamlessly online via API and locally on-device when offline. Meanwhile, Mandli remains fully independent using `SpeechRecognitionProvider`, accepting Wispr Flow / OS dictation as optional inputs today while bundling our own online (`ElevenLabs Scribe` / `Sarvam Saaras` / `Groq Whisper` + `Gemini`/`Groq`) and compact offline engines (`sherpa-onnx`, `Vosk`, `whisper.cpp`).

## 6. Simple UPI ID Sound Outbox, Payment App Collaboration & Monetization

- **Simple UPI ID + Payment App Notification Collaboration:** Instead of buying hardware soundboxes or entering bank details, shopkeepers simply enter their **existing UPI ID** from **any payment app they use** (PhonePe, Google Pay, Paytm, BHIM). Mandli seeks official partner collaboration with payment apps for authorized access to **payment-received notifications / webhooks**, allowing Mandli's backend to process incoming payments, **read them out aloud ("Sound Outbox")**, match pending *udhaar* customers, and log them straight into the deterministic ledger.
- **Income Generation Plan (Core Khata Free Forever):**
  1. **Cooperative Group Buying Commission (1–3% B2B Take Rate):** Pooled 20-shop orders unlock wholesale slabs; wholesalers pay a platform fee while shops still save money.
  2. **Mandli Pro + Built-In Smart Soundbox (₹99–₹199/month):** Multi-staff sync, CA/GST exports, regional voice reminders, and Smart UPI Soundbox alerts.
  3. **Consent-Gated Credit Enablement (NBFC/Bank Referral Fees):** Reconciled, immutable cash-flow summaries (*"Not a credit score"*) help eligible shops access working capital with explicit consent.
  4. **Anonymized Hyperlocal Demand Insights:** Aggregated neighborhood stock velocity signals for regional distributors and FMCG brands.
