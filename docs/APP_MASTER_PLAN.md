# Mandli — Complete App & Prototype Master Plan

This document captures Mandli's full product vision, mobile production architecture, and prototype scope—bridging our working hackathon web prototype to the finale mobile operating system for India's small businesses.

---

## 1. Core Product Philosophy: Background-Managed Simplicity

Small business owners, kirana shopkeepers, vegetable vendors, and low-literacy merchants **never want to see or configure API keys, speech models, or technical settings**.

- **In the Production Mobile App (Finale):**
  - All speech recognition, AI intent extraction, TTS synthesis, cloud synchronization, and payment webhook routing are **managed invisibly by Mandli's backend and bundled mobile runtime**.
  - There are zero API-key screens, zero model-selection jargon, and zero developer disclosures in the user interface.
- **In This Open-Source Prototype:**
  - The UI stays 100% shopkeeper-focused (no API-key banners or setup diagnostics on screen).
  - For evaluators running `docker compose up --build`, the app boots out-of-the-box with **no `.env` file and zero secret keys**, using our built-in deterministic multilingual parser and browser speech fallback. Optional cloud credentials (`ELEVENLABS_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`) live strictly in backend environment variables (`.env.example`) for hosted demos.

---

## 2. Simultaneous Voice + Text Guided Onboarding (Low-Literacy First)

Because many target users are semi-literate or cannot read dense instructions fluently, **setup itself must speak aloud AND display simple visual choices simultaneously**, giving specific, warm guidance at every step:

1. **Step 1 — Pick Your Language (22 Scheduled Languages + English):**
   - *Voice Guidance (TE/HI/EN):* Welcomes the shopkeeper and asks them to tap their preferred language.
   - *Visual Display:* Shows native-script language cards across all 22 Eighth Schedule Indian languages + English (with RTL layout where needed), clearly distinguishing active voice languages (**Telugu, Hindi, English**) from UI-translated languages.
2. **Step 2 — Pick Your Store Type:**
   - *Voice Guidance:* Asks *"What kind of shop do you run? Tap Kirana Store or Tailoring Shop."*
   - *Visual Display:* Large icon cards backed by YAML business configurations (`kirana.yaml`, `tailor.yaml`).
3. **Step 3 — Optional UPI Soundbox & Bank Link:**
   - *Voice Guidance:* Explains *"Want Mandli to announce incoming PhonePe, Google Pay, or Paytm payments aloud automatically? Enter your UPI ID below, or skip for now."*
   - *Visual Display:* Single UPI handle input + Soundbox on/off toggle (sandboxed in prototype; official merchant webhooks + RBI-licensed Account Aggregator consent in finale).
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
- **<5ms Local Parsing First:** Clean transactions and queries resolve deterministically in local code before invoking any cloud LLM.
- **0ms Fallback Routing:** Pre-checked TTS capabilities skip wasted cloud round-trips when cloud TTS isn't active.
- **Low-Latency Cloud Voice + Dual Caching:** Uses `eleven_flash_v2_5` (`optimize_streaming_latency=4`), server LRU caching, and client-side MP3 caching so repeated readbacks play instantaneously.
- **0ms Acoustic Earcons:** Instant Web Audio chimes/beeps confirm mic open, ledger save, and cancellation before TTS finishes speaking.

---

## 5. Hybrid Online/Offline Voice & Dialect Self-Learning

- **Wispr Flow Partnership Strategy:** Pursuing an official commercial API/model licensing arrangement with Wispr Flow as a future optional provider, while keeping Mandli independent today (accepting Wispr Flow / OS keyboard dictation as an external text source).
- **Mandli's Native Mobile Engine (Finale):**
  - **Online:** Cloud multilingual STT (`ElevenLabs Scribe` / `Sarvam Saaras` / `Groq Whisper`) + optional LLM fallback (`Gemini Flash` / `Groq Llama`) strictly validated by Pydantic and deterministic Python math.
  - **Offline:** Compact, single-language quantized on-device speech packages (`sherpa-onnx`, `Vosk`, `whisper.cpp`) downloaded only for the user's chosen language behind `SpeechRecognitionProvider`, paired with local SQLite and SHA-256 idempotent sync.
- **Dialect Self-Learning:** Corrections and voice teaching (*"Remember sanna biyyam means Sona Masoori Rice"*) immediately save per-shop dialect aliases (`ShopDialectAlias`) for Day-1 personalization, with opt-in anonymized dialect pairs improving regional models over time.

---

## 6. Smart UPI Soundbox, Bank Linking & Monetization

- **UPI Soundbox Replacement:** Partner webhooks (`PhonePe Business`, `Paytm for Business`, `Google Pay`, `Razorpay`) + RBI-licensed **Account Aggregator** bank linking announce incoming payments aloud and match them against pending customer *udhaar*—saving shops ₹100–₹150/month on separate physical hardware soundboxes.
- **Income Generation Plan (Core Khata Free Forever):**
  1. **Cooperative Group Buying Commission (1–3% B2B Take Rate):** Pooled 20-shop orders unlock wholesale slabs; wholesalers pay a platform fee while shops still save money.
  2. **Mandli Pro + Built-In Smart Soundbox (₹99–₹199/month):** Multi-staff sync, CA/GST exports, regional voice reminders, and Smart UPI Soundbox alerts.
  3. **Consent-Gated Credit Enablement (NBFC/Bank Referral Fees):** Reconciled, immutable cash-flow summaries (*"Not a credit score"*) help eligible shops access working capital with explicit consent.
  4. **Anonymized Hyperlocal Demand Insights:** Aggregated neighborhood stock velocity signals for regional distributors and FMCG brands.
