# Mandli — Voice-First Business OS (Pitch Deck)

> **Archived draft — do not use for external pitching.** This draft includes unsupported metrics, unbuilt integrations, unverified partnerships, and feature claims that are not current. The updated deck is in `output/presentations/`; its evidence and prototype limits are documented in [the current pitch narrative](../pitch/PITCH_DECK_CONTENT.md).

---

## Slide 1 — Mandli: Voice-First Business OS for Indian Shopkeepers
- **Product:** AI-powered, voice-first ledger, *udhaar* credit tracker, stock manager, and UPI soundbox assistant for India's kirana stores, vegetable vendors, tailors, and micro-merchants.
- **Core Promise:** Speak naturally in Telugu, Hindi, or English (`23` Indian UI languages supported) — Mandli transcribes, extracts structure, reads back fluently, waits for voice/tap confirmation, and commits immutable **integer-paise** records.
- **Live Platforms:** Deployed Web SaaS (**Netlify** + **Render** + **Neon PostgreSQL**) paired with a pure **Flutter + Dart** native Android/iOS mobile app (`com.mandli.businessos`) featuring SQLite offline resilience.

---

## Slide 2 — The Problem: Paper Khatas & Form-Heavy Apps Fail Busy Counters
- **Hidden Credit Leakage:** Unrecorded and disputed *udhaar* drains working capital for micro-merchants serving 200+ daily counter transactions.
- **Literacy & Interface Friction:** Legacy apps require English navigation, multi-screen forms, and SKU searches impossible while weighing produce or handling cash.
- **Disconnected Hardware Cost:** Standalone UPI soundboxes cost ₹100–₹150/month yet leave zero structured record in inventory or customer credit ledgers.
- **AI Hallucination Risk:** Naive chatbots cannot safely perform money arithmetic or overwrite accounting history.

---

## Slide 3 — The Solution: Zero-Reading Voice Counter + Deterministic Ledger
- **Location-Aware Onboarding:** Requests approximate coordinates once with spoken rationale to auto-greet merchants in their regional language, followed by simple Phone + OTP verification and interactive voice setup.
- **Hands-Free Voice Counter + `"Close"` Loop:** Continuous VAD auto-stops on silence, speaks readback cleanly (expanding `₹9,200` → `"9200 rupees"`), re-arms hands-free listening for busy counters, and stops immediately via localized spoken `"Close"` commands or one tap.
- **Intelligent Grounded Shop Assistant:** Answers natural, context-light queries (*"What is the last transaction sale that we did?"*, *"How much did we sell yesterday?"*, *"Ramesh"*, *"Sugar price?"*) strictly from live database facts—zero fabricated numbers.
- **Zero LLM Arithmetic:** AI strictly extracts structured JSON and explains verified SQL snapshots; Python `Decimal` computes all money in integer paise with SHA-256 idempotency and immutable reversal trails.

---

## Slide 4 — Market Opportunity & Target Merchants
- **Primary Wedge:** Kirana/general stores, fruit & vegetable stalls, tailoring/service shops (`kirana.yaml`, `tailor.yaml`), and family retail outlets across Tier 1–3 India.
- **Addressable Scope (Verify final figures against Ministry of MSME / Retail reports before external submission):**
  - **TAM:** India's 63M+ unincorporated MSMEs & retail micro-enterprises.
  - **SAM:** Smartphone-enabled kirana stores & daily neighborhood merchants.
  - **SOM:** Initial Telugu + Hindi + English retail clusters in Telangana/AP and North/Central Indian *mandis*.

---

## Slide 5 — Hybrid Online/Offline Voice & Self-Learning Dialects
- **Fast Counter Priority:** Clean commands parse deterministically in `<5ms` on-device (offline SQLite catalog + learned aliases). Complex speech and open questions route cleanly across Groq (`whisper-large-v3-turbo` + Qwen 3.8 27B), Gemini (`gemini-3.5-flash-lite` 23-lang depth), and single-key ElevenLabs (`eleven_flash_v2_5` EN/HI + `eleven_v3` Telugu + `scribe_v1` STT).
- **Single-Speaker Audio Bus:** Monotonic request sequence locking and cancellation prevent overlapping voices across route briefings and button actions.
- **Day-1 Dialect Adaptation:** Edits or spoken teaching (*"Remember sanna biyyam means Sona Masoori Rice"*) persist per shop immediately inside `ShopDialectAlias`.
- **Wispr Flow Commercial Collaboration Plan:** Pursue commercial licensing/subscription access with **Wispr Flow** for cloud dictation & compact quantized mobile models, while staying independently runnable today.

---

## Slide 6 — Simple UPI ID Sound Outbox & Payment Collaborations
- **Zero Bank Forms, Zero Extra Box:** Merchants enter only their existing UPI ID (`yourshop@ybl`, etc.) usable across PhonePe, Google Pay, Paytm, and BHIM.
- **Payment-App Collaboration & Mobile Listener:** Combines partner payment webhook collaboration with an Android `NotificationListenerService` roadmap so incoming UPI credits speak aloud in Telugu/Hindi/English and link directly to pending *udhaar* balances.

---

## Slide 7 — Business Model & Monetization (Core Khata Free Forever)
1. **Cooperative Group Buying Commission (1–3% B2B Take Rate):** Pools 20+ merchant restock orders into bulk wholesale slabs; wholesalers pay a platform fee only when shops unlock real savings.
2. **Mandli Pro + Built-In Smart Soundbox (₹99–₹199/month):** Multi-device staff sync, CA/GST reports, regional voice payment alerts, and WhatsApp/PDF customer receipts—undercutting standalone soundbox rentals.
3. **Consent-Gated Credit & Working Capital Referrals:** Immutable audited cash-flow summaries (*"Not a credit score"*) connect eligible shops to NBFC partners with explicit owner consent.
4. **Aggregated Demand Signals:** Privacy-preserving neighborhood velocity insights for regional distributors.

---

## Slide 8 — Production Engineering & Go-To-Market Roadmap
- **Completed Today:** Web SaaS (Netlify + Render + Neon), Native Flutter Android/iOS codebase (`com.mandli.businessos`), 23-language single-source i18n sync, Grounded General Shop QA, Hands-Free VAD with `"Close"` control, and automated rolling GitHub Release APK pipeline ([`mobile-latest`](https://github.com/yynvr1408/mandli/releases/tag/mobile-latest)).
- **Next Production Milestones:** Android `NotificationListenerService` live capture, 58mm/80mm Bluetooth ESC/POS thermal counter printing, quantized per-language offline speech packs (`sherpa-onnx` / `whisper.cpp`), and pilot merchant onboarding across initial kirana clusters.
